import test from "node:test";
import assert from "node:assert/strict";
import { buildProviderTargets, createFailoverPool } from "../lib/ai-pool.js";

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
