/* Native Google Gemini REST adapter using x-goog-api-key (supports both AIza and AQ. keys). */

function safeParse(str, fallback = {}) {
  try {
    const v = JSON.parse(str);
    return v && typeof v === "object" ? v : fallback;
  } catch {
    return fallback;
  }
}

export function stripUnsupportedSchema(schema) {
  if (Array.isArray(schema)) return schema.map(stripUnsupportedSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "additionalProperties") continue;
    out[k] = stripUnsupportedSchema(v);
  }
  return out;
}

export function toGeminiRequest({ messages = [], tools = [], temperature = 0.35, maxOutputTokens = 450 }) {
  const sysParts = [];
  const contents = [];
  const toolNameById = new Map();

  for (const m of messages) {
    if (!m) continue;
    if (m.role === "system") {
      if (typeof m.content === "string" && m.content.trim()) sysParts.push({ text: m.content });
      continue;
    }
    if (m.role === "user") {
      if (Array.isArray(m.content)) {
        const parts = [];
        for (const p of m.content) {
          if (p?.type === "text" && p.text) parts.push({ text: String(p.text) });
          else if (p?.type === "image_url" && p.image_url?.url) {
            const match = String(p.image_url.url).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
            if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
          }
        }
        if (parts.length) contents.push({ role: "user", parts });
      } else {
        contents.push({ role: "user", parts: [{ text: String(m.content || "") }] });
      }
      continue;
    }
    if (m.role === "assistant") {
      const parts = [];
      if (typeof m.content === "string" && m.content.trim()) parts.push({ text: m.content });
      if (Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          const name = tc?.function?.name;
          if (!name) continue;
          if (tc.id) toolNameById.set(String(tc.id), name);
          parts.push({
            functionCall: {
              name,
              args: safeParse(tc.function.arguments || "{}"),
            },
          });
        }
      }
      if (parts.length) contents.push({ role: "model", parts });
      continue;
    }
    if (m.role === "tool") {
      const name = toolNameById.get(String(m.tool_call_id)) || "tool";
      let result;
      try {
        result = JSON.parse(m.content || "{}");
      } catch {
        result = { output: String(m.content || "") };
      }
      const part = {
        functionResponse: {
          name,
          response: Array.isArray(result) ? { items: result } : result && typeof result === "object" ? result : { result },
        },
      };
      const prev = contents.at(-1);
      if (prev && prev.role === "user" && prev.parts.every((p) => p.functionResponse)) {
        prev.parts.push(part);
      } else {
        contents.push({ role: "user", parts: [part] });
      }
    }
  }

  const body = {
    contents,
    generationConfig: { temperature, maxOutputTokens },
  };
  if (sysParts.length) body.systemInstruction = { parts: sysParts };
  if (Array.isArray(tools) && tools.length) {
    body.tools = [
      {
        functionDeclarations: tools.map((t) => ({
          name: t.function.name,
          description: t.function.description || "",
          ...(t.function.parameters
            ? { parameters: stripUnsupportedSchema(t.function.parameters) }
            : {}),
        })),
      },
    ];
  }
  return body;
}

export function fromGeminiResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  let content = "";
  const toolCalls = [];
  for (const p of parts) {
    if (typeof p?.text === "string" && p.text) content += p.text;
    if (p?.functionCall?.name) {
      toolCalls.push({
        id: `gem_${toolCalls.length}`,
        type: "function",
        function: {
          name: p.functionCall.name,
          arguments: JSON.stringify(p.functionCall.args || {}),
        },
      });
    }
  }
  return {
    choices: [
      {
        message: {
          content,
          ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
        },
      },
    ],
  };
}

export function geminiEndpointFor({ apiKey = "", baseURL = "", model = "" } = {}) {
  const encoded = encodeURIComponent(model);
  const useVertexExpress =
    String(apiKey || "").trim().startsWith("AQ.") ||
    String(baseURL || "").toLowerCase().includes("aiplatform.googleapis.com");
  return useVertexExpress
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encoded}:generateContent`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encoded}:generateContent`;
}

export function createGeminiNativeClient({ apiKey, baseURL = "", timeout = 9000, fetchImpl = fetch } = {}) {
  return {
    async createCompletion({ model, messages, tools, signal, stream = false }) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      const onOuterAbort = () => controller.abort();
      signal?.addEventListener("abort", onOuterAbort, { once: true });
      try {
        const url = geminiEndpointFor({ apiKey, baseURL, model });
        const resp = await fetchImpl(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(toGeminiRequest({ messages, tools })),
          signal: controller.signal,
        });
        if (!resp.ok) {
          let errMsg = `Gemini HTTP ${resp.status}`;
          try {
            const errBody = await resp.text();
            if (errBody) errMsg += `: ${errBody.replace(/\s+/g, " ").slice(0, 120)}`;
          } catch {}
          throw Object.assign(new Error(errMsg), { status: resp.status });
        }
        const json = await resp.json();
        const normalized = fromGeminiResponse(json);
        if (!stream) return normalized;
        const msg = normalized.choices[0].message;
        return (async function* () {
          yield {
            choices: [
              {
                delta: {
                  ...(msg.content ? { content: msg.content } : {}),
                  ...(msg.tool_calls
                    ? { tool_calls: msg.tool_calls.map((tc, index) => ({ index, ...tc })) }
                    : {}),
                },
              },
            ],
          };
        })();
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onOuterAbort);
      }
    },
  };
}
