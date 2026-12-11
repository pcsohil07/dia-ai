import test from "node:test";
import assert from "node:assert/strict";
import { buildProviderTargets, createFailoverPool } from "../lib/ai-pool.js";
import {
  createGeminiNativeClient,
  fromGeminiResponse,
  geminiEndpointFor,
  stripUnsupportedSchema,
  toGeminiRequest,
} from "../lib/gemini-native.js";

test("buildProviderTargets builds tiered Groq + fallback model + cross-provider targets", () => {
  const targets = buildProviderTargets({
    AI_API_KEY: "k1",
    AI_API_KEYS: "k1, k2",
    AI_MODEL: "llama-3.3-70b-versatile",
    AI_MODEL_FALLBACK: "llama-3.1-8b-instant",
    AI_FALLBACK_API_KEY: "g1",
  });
  assert.equal(targets.length, 5);
  assert.deepEqual(
    targets.map((t) => [t.tier, t.apiKey, t.model, !!t.sttModel]),
    [
      [1, "k1", "llama-3.3-70b-versatile", true],
      [1, "k2", "llama-3.3-70b-versatile", true],
      [2, "k1", "llama-3.1-8b-instant", false],
      [2, "k2", "llama-3.1-8b-instant", false],
      [3, "g1", "gemini-2.5-flash", false],
    ],
  );
});

test("createFailoverPool rotates keys, cools down 429 targets without leaking keys, and recovers", async () => {
  let clock = 1000;
  const logs = [];
  const calls = [];
  const targets = buildProviderTargets({
    AI_API_KEYS: "secret-k1,secret-k2",
    AI_FALLBACK_API_KEY: "secret-g1",
  });
  const pool = createFailoverPool({
    targets,
    cooldownMs: 5000,
    now: () => clock,
    logger: (e) => logs.push(e),
    createClient: (entry) => ({
      run: async () => {
        calls.push(entry.apiKey + ":" + entry.model);
        if (entry.apiKey === "secret-k1" && clock < 6000) {
          throw Object.assign(new Error("Rate limit"), { status: 429 });
        }
        return entry.apiKey;
      },
    }),
  });

  // First call tries secret-k1 -> 429 -> immediately fails over to secret-k2
  assert.equal(await pool.runChat((c) => c.run()), "secret-k2");
  assert.deepEqual(calls, ["secret-k1:llama-3.3-70b-versatile", "secret-k2:llama-3.3-70b-versatile"]);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].status, 429);
  assert.ok(!JSON.stringify(logs).includes("secret-"));

  // Next call skips cooled-down secret-k1 completely
  calls.length = 0;
  assert.equal(await pool.runChat((c) => c.run()), "secret-k2");
  assert.deepEqual(calls, ["secret-k2:llama-3.3-70b-versatile"]);

  // After cooldown expires, secret-k1 is eligible again
  clock = 7000;
  calls.length = 0;
  assert.equal(await pool.runChat((c) => c.run()), "secret-k1");
  assert.deepEqual(calls, ["secret-k1:llama-3.3-70b-versatile"]);
});

test("createFailoverPool does not retry client 400 errors or aborted requests, and skips non-STT targets for transcribe", async () => {
  const calls = [];
  const targets = buildProviderTargets({
    AI_API_KEY: "groq-1",
    AI_FALLBACK_API_KEY: "gemini-1",
  });
  const pool = createFailoverPool({
    targets,
    createClient: (entry) => ({ apiKey: entry.apiKey }),
  });

  await assert.rejects(
    pool.runChat(async (c) => {
      calls.push(c.apiKey);
      throw Object.assign(new Error("Bad input"), { status: 400 });
    }),
    /Bad input/,
  );
  assert.deepEqual(calls, ["groq-1"]);

  calls.length = 0;
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    pool.runChat(async (c) => {
      calls.push(c.apiKey);
      return "ok";
    }, ac.signal),
    /Aborted/,
  );
  assert.deepEqual(calls, []);

  assert.equal(pool.sttSize, 1);
  calls.length = 0;
  const sttRes = await pool.runTranscribe(async (c, entry) => {
    calls.push(c.apiKey + ":" + entry.sttModel);
    return "ok";
  });
  assert.equal(sttRes, "ok");
  assert.deepEqual(calls, ["groq-1:whisper-large-v3-turbo"]);
});

test("native Gemini adapter strips additionalProperties, uses x-goog-api-key, and converts tool calls", async () => {
  const targets = buildProviderTargets({
    AI_API_KEY: "groq-1",
    AI_FALLBACK_API_KEY: "AQ.Ab8testkey",
    AI_FALLBACK_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai/",
  });
  assert.equal(targets[0].kind, "openai");
  assert.equal(targets[1].kind, "gemini-native");

  const cleaned = stripUnsupportedSchema({
    type: "object",
    additionalProperties: false,
    properties: { query: { type: "string" } },
  });
  assert.equal("additionalProperties" in cleaned, false);

  const req = toGeminiRequest({
    messages: [
      { role: "system", content: "You are Dia." },
      { role: "user", content: "facewash" },
      {
        role: "assistant",
        content: null,
        tool_calls: [{ id: "tc1", type: "function", function: { name: "searchProducts", arguments: '{"query":"facewash"}' } }],
      },
      { role: "tool", tool_call_id: "tc1", content: '{"products":[{"id":1}]}' },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: "searchProducts",
          description: "Search",
          parameters: { type: "object", properties: { query: { type: "string" } }, additionalProperties: false },
        },
      },
    ],
  });
  assert.equal(req.systemInstruction.parts[0].text, "You are Dia.");
  assert.equal(req.contents.at(-1).parts[0].functionResponse.name, "searchProducts");
  assert.equal("additionalProperties" in req.tools[0].functionDeclarations[0].parameters, false);

  const parsed = fromGeminiResponse({
    candidates: [
      {
        content: {
          parts: [{ functionCall: { name: "searchProducts", args: { query: "facewash" } } }],
        },
      },
    ],
  });
  assert.equal(parsed.choices[0].message.tool_calls[0].function.name, "searchProducts");

  let seenHeader = null;
  let seenUrl = null;
  const gClient = createGeminiNativeClient({
    apiKey: "AQ.Ab8testkey",
    fetchImpl: async (url, init) => {
      seenUrl = url;
      seenHeader = init.headers["x-goog-api-key"];
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Namaste!" }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });
  const stream = await gClient.createCompletion({
    model: "gemini-2.5-flash",
    messages: [{ role: "user", content: "hi" }],
    stream: true,
  });
  let streamed = "";
  for await (const chunk of stream) streamed += chunk.choices[0].delta.content || "";
  assert.equal(streamed, "Namaste!");
  assert.equal(seenHeader, "AQ.Ab8testkey");
  assert.equal(
    seenUrl,
    "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent",
  );
  assert.equal(
    geminiEndpointFor({ apiKey: "AIzaTestKey123", model: "gemini-2.5-flash" }),
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
  );
});

test("vision routing selects vision models and converts multimodal user images for Gemini", async () => {
  const targets = buildProviderTargets({
    AI_API_KEY: "groq-1",
    AI_MODEL_FALLBACK: "llama-3.1-8b-instant",
    AI_FALLBACK_API_KEY: "AQ.Ab8test",
  });
  assert.equal(targets[0].visionModel, "qwen/qwen3.8-27b");
  assert.equal(targets[1].visionModel, null);
  assert.equal(targets[2].visionModel, "gemini-2.5-flash");

  const calls = [];
  const pool = createFailoverPool({
    targets,
    createClient: (e) => ({ apiKey: e.apiKey, model: e.visionModel }),
  });
  assert.equal(pool.visionSize, 2);
  const res = await pool.runVision(async (_c, e) => {
    calls.push(e.visionModel);
    if (e.kind === "gemini-native") throw Object.assign(new Error("Vision bad param"), { status: 400 });
    return e.visionModel;
  });
  assert.equal(res, "qwen/qwen3.8-27b");
  assert.deepEqual(calls, ["gemini-2.5-flash", "qwen/qwen3.8-27b"]);

  const greq = toGeminiRequest({
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: "What shade suits me?" },
          { type: "image_url", image_url: { url: "data:image/jpeg;base64,QUJDREVGR0hJSktMTU5PUA==" } },
        ],
      },
    ],
  });
  assert.equal(greq.contents[0].parts[0].text, "What shade suits me?");
  assert.equal(greq.contents[0].parts[1].inlineData.mimeType, "image/jpeg");
  assert.equal(greq.contents[0].parts[1].inlineData.data, "QUJDREVGR0hJSktMTU5PUA==");
});
