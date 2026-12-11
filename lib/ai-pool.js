/* Multi-key cooldown rotation & cross-provider failover for OpenAI-compatible endpoints. */

const DEFAULT_GROQ_URL = "https://api.groq.com/openai/v1";
const DEFAULT_GEMINI_OAI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";

function parseKeyList(...inputs) {
  const seen = new Set();
  const out = [];
  for (const raw of inputs) {
    if (typeof raw !== "string") continue;
    for (const part of raw.split(/[\s,]+/)) {
      const k = part.trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
  }
  return out;
}

function cleanBaseUrl(url, fallback) {
  const s = String(url || fallback || "").trim();
  return s || fallback;
}

function isGeminiUrl(url) {
  const u = String(url || "").toLowerCase();
  return u.includes("generativelanguage.googleapis.com") || u.includes("aiplatform.googleapis.com");
}

function defaultSttModel(baseUrl) {
  const u = String(baseUrl || "").toLowerCase();
  if (u.includes("groq.com")) return "whisper-large-v3-turbo";
  if (u.includes("api.openai.com")) return "whisper-1";
  return null;
}

function defaultVisionModel(baseUrl) {
  const u = String(baseUrl || "").toLowerCase();
  if (u.includes("groq.com")) return "qwen/qwen3.8-27b";
  if (u.includes("api.openai.com")) return "gpt-4o-mini";
  return null;
}

export function buildProviderTargets(env = {}) {
  const primaryBase = cleanBaseUrl(env.AI_BASE_URL, DEFAULT_GROQ_URL);
  const primaryModel = String(env.AI_MODEL || "llama-3.3-70b-versatile").trim();
  const primaryKeys = parseKeyList(env.AI_API_KEYS, env.AI_API_KEY);
  const fallbackModel = String(env.AI_MODEL_FALLBACK || "").trim();
  const primarySttModel = String(env.AI_STT_MODEL || "").trim() || defaultSttModel(primaryBase);
  const primaryKind = isGeminiUrl(primaryBase) ? "gemini-native" : "openai";
  const primaryVisionModel =
    primaryKind === "gemini-native"
      ? primaryModel
      : String(env.AI_VISION_MODEL || "").trim() || defaultVisionModel(primaryBase);

  const targets = [];

  // Tier 1: primary model across configured primary key(s)
  for (const apiKey of primaryKeys) {
    targets.push({
      tier: 1,
      kind: primaryKind,
      baseURL: primaryBase,
      apiKey,
      model: primaryModel,
      sttModel: primarySttModel,
      visionModel: primaryVisionModel,
    });
  }

  // Tier 2: fallback model on primary endpoint
  if (fallbackModel && fallbackModel !== primaryModel) {
    for (const apiKey of primaryKeys) {
      targets.push({
        tier: 2,
        kind: primaryKind,
        baseURL: primaryBase,
        apiKey,
        model: fallbackModel,
        sttModel: null,
        visionModel: null,
      });
    }
  }

  // Tier 3: secondary/cross-provider keys (e.g. Google Gemini native REST or OpenRouter)
  const backupKeys = parseKeyList(env.AI_FALLBACK_API_KEYS, env.AI_FALLBACK_API_KEY);
  if (backupKeys.length) {
    const backupBase = cleanBaseUrl(env.AI_FALLBACK_BASE_URL, DEFAULT_GEMINI_OAI_URL);
    const defaultBackupModel = isGeminiUrl(backupBase)
      ? "gemini-2.5-flash"
      : primaryModel;
    const backupModel = String(env.AI_FALLBACK_MODEL || defaultBackupModel).trim();
    const backupSttModel =
      String(env.AI_FALLBACK_STT_MODEL || "").trim() || defaultSttModel(backupBase);
    const backupKind = isGeminiUrl(backupBase) ? "gemini-native" : "openai";
    const backupVisionModel =
      backupKind === "gemini-native"
        ? backupModel
        : String(env.AI_FALLBACK_VISION_MODEL || "").trim() || defaultVisionModel(backupBase);

    for (const apiKey of backupKeys) {
      targets.push({
        tier: 3,
        kind: backupKind,
        baseURL: backupBase,
        apiKey,
        model: backupModel,
        sttModel: backupSttModel,
        visionModel: backupVisionModel,
      });
    }
  }

  return targets;
}

function getStatus(err) {
  return err?.status ?? err?.statusCode ?? err?.response?.status ?? null;
}

function isClientRequestError(err) {
  const s = getStatus(err);
  return s === 400 || s === 422;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "provider";
  }
}

export function createFailoverPool({
  targets = [],
  cooldownMs = 60000,
  maxAttempts = 4,
  now = () => Date.now(),
  createClient,
  logger = null,
} = {}) {
  const pool = targets.map((t, idx) => ({
    ...t,
    idx,
    host: hostOf(t.baseURL),
    cooldownUntil: 0,
    client: null,
  }));
  let cursor = 0;

  function clientFor(entry) {
    if (!entry.client) entry.client = createClient(entry);
    return entry.client;
  }

  function orderEntries(filterFn, { preferNativeGemini = false } = {}) {
    const tNow = now();
    const eligible = pool.filter(filterFn);
    if (!eligible.length) return [];

    // Rotate within Tier 1 so load distributes across healthy primary keys.
    const tier1 = eligible.filter((e) => e.tier === 1);
    const rotatedTier1 = tier1.length
      ? tier1.map((_, i) => tier1[(cursor + i) % tier1.length])
      : [];
    if (tier1.length) cursor = (cursor + 1) % tier1.length;

    const rest = eligible.filter((e) => e.tier !== 1);
    let ordered = [...rotatedTier1, ...rest];
    if (preferNativeGemini) {
      ordered = [
        ...ordered.filter((e) => e.kind === "gemini-native"),
        ...ordered.filter((e) => e.kind !== "gemini-native"),
      ];
    }
    const healthy = ordered.filter((e) => e.cooldownUntil <= tNow);
    if (healthy.length) return healthy.slice(0, maxAttempts);

    // If every target is cooling down, try the one that expires soonest as last resort.
    const soonest = [...ordered].sort((a, b) => a.cooldownUntil - b.cooldownUntil);
    return soonest.slice(0, 1);
  }

  function markFailure(entry, err) {
    const status = getStatus(err);
    const penalty =
      status === 401 || status === 403 ? Math.max(cooldownMs, 300000) : cooldownMs;
    entry.cooldownUntil = now() + penalty;
    if (typeof logger === "function") {
      const detail = String(err?.message || "")
        .replace(/AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z._-]{8,}|gsk_[0-9A-Za-z]{8,}/g, "[redacted]")
        .slice(0, 140);
      logger({
        operation: "ai_failover",
        targetIndex: entry.idx,
        host: entry.host,
        tier: entry.tier,
        model: entry.model,
        status: status || "network_or_timeout",
        ...(detail ? { detail } : {}),
      });
    }
  }

  async function execute(filterFn, runner, signal, opts = {}) {
    const candidates = orderEntries(filterFn, opts);
    if (!candidates.length) throw new Error("No AI provider configured.");
    let lastErr;
    for (let i = 0; i < candidates.length; i++) {
      if (signal?.aborted) throw lastErr || new Error("Aborted");
      const entry = candidates[i];
      try {
        return await runner(clientFor(entry), entry);
      } catch (err) {
        lastErr = err;
        if (signal?.aborted || (!opts.failoverOn400 && isClientRequestError(err))) throw err;
        markFailure(entry, err);
      }
    }
    throw lastErr;
  }

  return {
    size: pool.length,
    sttSize: pool.filter((e) => !!e.sttModel).length,
    visionSize: pool.filter((e) => !!e.visionModel).length,
    runChat: (runner, signal) => execute(() => true, runner, signal),
    runTranscribe: (runner, signal) => execute((e) => !!e.sttModel, runner, signal),
    runVision: (runner, signal) =>
      execute((e) => !!e.visionModel, runner, signal, {
        preferNativeGemini: true,
        failoverOn400: true,
      }),
  };
}
