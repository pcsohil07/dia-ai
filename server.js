// DIA 2.0 — same Express stack and compatible /chat contract.
import fs from "node:fs";
import OpenAI, { toFile } from "openai";
import { createApp } from "./lib/app.js";
import { buildProviderTargets, createFailoverPool } from "./lib/ai-pool.js";
import { createGeminiNativeClient } from "./lib/gemini-native.js";
try {
  if (fs.existsSync(".env") && process.env.NODE_ENV !== "test") process.loadEnvFile?.();
} catch {}
const positive = (v, d) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
const port = positive(process.env.PORT, 3000);
const renderOrigin = (process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
const rawOrigins =
  process.env.ALLOWED_ORIGINS || `http://localhost:${port},http://127.0.0.1:${port}`;
const allowedOrigins = [
  ...new Set(
    rawOrigins
      .split(",")
      .concat(renderOrigin ? [renderOrigin] : [])
      .map((x) => x.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  ),
];
function loadStorePolicy() {
  let filePolicy = {};
  const policyPath = process.env.STORE_POLICY_FILE || "store_policy.json";
  try {
    if (fs.existsSync(policyPath)) {
      const parsed = JSON.parse(fs.readFileSync(policyPath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) filePolicy = parsed;
    }
  } catch {}
  const boolEnv = (v) => (v === "true" ? true : v === "false" ? false : undefined);
  const numEnv = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
  return {
    ...filePolicy,
    ...(boolEnv(process.env.STORE_COD_AVAILABLE) !== undefined
      ? { codAvailable: boolEnv(process.env.STORE_COD_AVAILABLE) }
      : {}),
    ...(process.env.STORE_SHIPPING_FEE ? { shippingFee: process.env.STORE_SHIPPING_FEE } : {}),
    ...(numEnv(process.env.STORE_FREE_SHIPPING_ABOVE) !== undefined
      ? { freeShippingAbove: numEnv(process.env.STORE_FREE_SHIPPING_ABOVE) }
      : {}),
    ...(process.env.STORE_DELIVERY_ETA ? { deliveryEta: process.env.STORE_DELIVERY_ETA } : {}),
    ...(process.env.STORE_RETURN_POLICY ? { returnPolicy: process.env.STORE_RETURN_POLICY } : {}),
    ...(process.env.STORE_WHATSAPP ? { whatsappSupport: process.env.STORE_WHATSAPP } : {}),
    ...(process.env.STORE_SUPPORT_EMAIL ? { supportEmail: process.env.STORE_SUPPORT_EMAIL } : {}),
    ...(process.env.STORE_ORDER_TRACKING_URL
      ? { orderTrackingUrl: process.env.STORE_ORDER_TRACKING_URL }
      : {}),
  };
}
const targets = buildProviderTargets(process.env);
const perAttemptTimeoutMs = positive(
  process.env.AI_PROVIDER_TIMEOUT_MS,
  targets.length > 1 ? 9000 : 15000,
);
const pool = targets.length
  ? createFailoverPool({
      targets,
      cooldownMs: positive(process.env.AI_COOLDOWN_MS, 60000),
      createClient: ({ apiKey, baseURL, kind }) => {
        if (kind === "gemini-native") {
          return createGeminiNativeClient({ apiKey, baseURL, timeout: perAttemptTimeoutMs });
        }
        const oai = new OpenAI({
          apiKey,
          baseURL,
          timeout: perAttemptTimeoutMs,
          maxRetries: 0,
        });
        return {
          createCompletion: ({ model, messages, tools, signal, stream }) =>
            oai.chat.completions.create(
              {
                model,
                messages,
                tools,
                temperature: 0.35,
                max_tokens: 450,
                ...(stream ? { stream: true } : {}),
              },
              { signal },
            ),
          transcribe: (params, opts) => oai.audio.transcriptions.create(params, opts),
        };
      },
      logger: (e) => console.warn(JSON.stringify(e)),
    })
  : null;
const app = createApp({
  storePolicy: loadStorePolicy(),
  provider: pool
    ? ({ messages, tools, signal }) =>
        pool.runChat(
          (client, entry) =>
            client.createCompletion({ model: entry.model, messages, tools, signal, stream: false }),
          signal,
        )
    : null,
  providerStream: pool
    ? ({ messages, tools, signal }) =>
        pool.runChat(
          (client, entry) =>
            client.createCompletion({ model: entry.model, messages, tools, signal, stream: true }),
          signal,
        )
    : null,
  providerVision:
    pool && pool.visionSize
      ? ({ messages, tools, signal }) =>
          pool.runVision(
            (client, entry) =>
              client.createCompletion({ model: entry.visionModel, messages, tools, signal, stream: false }),
            signal,
          )
      : null,
  transcribe:
    pool && pool.sttSize
      ? ({ buffer, mimeType, ext, lang, signal }) =>
          pool.runTranscribe(async (client, entry) => {
            const file = await toFile(buffer, `voice.${ext}`, { type: mimeType });
            const resp = await client.transcribe(
              {
                file,
                model: entry.sttModel,
                ...(lang ? { language: lang } : {}),
                prompt:
                  "Zuli Cosmetics beauty skincare makeup Hinglish Lakme Swiss Beauty Hilary Rhoda Niacinamide Salicylic Acid Sunscreen Lipstick",
              },
              { signal },
            );
            return resp?.text || "";
          }, signal)
      : null,
  config: {
    allowedOrigins,
    rateLimit: positive(process.env.AI_RATE_LIMIT, 20),
    rateWindowMs: positive(process.env.RATE_WINDOW_MS, 60000),
    deadlineMs: positive(process.env.REQUEST_DEADLINE_MS, 20000),
    maxConcurrent: positive(process.env.AI_MAX_CONCURRENT, 4),
    trustProxy: process.env.TRUST_PROXY_HOPS ? positive(process.env.TRUST_PROXY_HOPS, 1) : false,
    analyticsEnabled: process.env.ANALYTICS_ENABLED === "true",
    eventSink: (event) => console.log(JSON.stringify({ event })),
    logger: (e) => console.warn(JSON.stringify({ operation: "request_failed", ...e })),
  },
});
const server = app.listen(port, () =>
  console.log(
    `DIA ready at http://localhost:${port}; ${pool ? `AI configured (${pool.size} target(s), connectivity not yet verified)` : "catalog guide mode"}`,
  ),
);
server.requestTimeout = 30000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => server.close(() => process.exit(0)));
