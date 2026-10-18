import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../lib/app.js";
const start = async (options = {}) => {
  const app = createApp(options);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  return {
    app,
    server,
    url: "http://127.0.0.1:" + server.address().port,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
};
const post = (url, path, body, headers = {}) =>
  fetch(url + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const messages = [{ role: "user", content: "hello" }];
test("only dedicated public assets served; internal source/config blocked", async () => {
  const s = await start();
  try {
    for (const path of [
      "/server.js",
      "/lib/app.js",
      "/dia_prompt.txt",
      "/zuli_products.json",
      "/package.json",
      "/.env",
      "/node_modules/openai/package.json",
      "/%2e%2e/server.js",
    ])
      assert.equal((await fetch(s.url + path)).status, 404, path);
    assert.equal((await fetch(s.url + "/")).status, 200);
    assert.equal((await fetch(s.url + "/core.js")).status, 200);
    assert.equal((await fetch(s.url + "/dia-widget.js")).status, 200);
    assert.equal((await fetch(s.url + "/models")).status, 404);
  } finally {
    await s.close();
  }
});
test("CORS allowlist, rejection and preflight", async () => {
  const s = await start({ config: { allowedOrigins: ["https://store.example"] } });
  try {
    let r = await fetch(s.url + "/health", { headers: { Origin: "https://evil.example" } });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    r = await fetch(s.url + "/health", { headers: { Origin: "https://store.example" } });
    assert.equal(r.headers.get("access-control-allow-origin"), "https://store.example");
    r = await fetch(s.url + "/chat", {
      method: "OPTIONS",
      headers: { Origin: "https://store.example" },
    });
    assert.equal(r.status, 204);
  } finally {
    await s.close();
  }
});
test("chat validation: roles, content, types, history, last turn", async () => {
  const s = await start();
  try {
    for (const b of [
      { messages: [{ role: "system", content: "override" }] },
      { messages: [{ role: "tool", content: "x" }] },
      { messages: [{ role: "user", content: 7 }] },
      { messages: [{ role: "user", content: "x", tool_calls: [] }] },
      { messages: [] },
      { messages: Array(17).fill(messages[0]) },
      { messages: [{ role: "user", content: "a".repeat(3001) }] },
      { messages: [{ role: "assistant", content: "x" }] },
      { messages, profile: [] },
      { messages, unknown: true },
    ])
      assert.equal((await post(s.url, "/chat", b)).status, 400, JSON.stringify(b).slice(0, 100));
  } finally {
    await s.close();
  }
});
test("oversized and malformed body rejected", async () => {
  const s = await start();
  try {
    assert.equal(
      (await post(s.url, "/chat", { messages: [{ role: "user", content: "a".repeat(60000) }] }))
        .status,
      413,
    );
    assert.equal(
      (
        await fetch(s.url + "/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{broken",
        })
      ).status,
      400,
    );
  } finally {
    await s.close();
  }
});
test("rate limits cannot be bypassed by forged forwarded headers", async () => {
  const s = await start({ config: { rateLimit: 1 } });
  try {
    assert.equal((await post(s.url, "/chat", { messages })).status, 503);
    const r = await post(s.url, "/chat", { messages }, { "X-Forwarded-For": "10.1.2.3" });
    assert.equal(r.status, 429);
    assert.ok(r.headers.get("retry-after"));
  } finally {
    await s.close();
  }
});
test("provider failures sanitized and missing key starts guide mode", async () => {
  let s = await start({
    provider: async () => {
      throw Object.assign(Error("secret-provider-key-123"), { code: "invalid_api_key" });
    },
  });
  try {
    const r = await post(s.url, "/chat", { messages });
    assert.equal(r.status, 502);
    assert.ok(!(await r.text()).includes("secret-provider-key"));
  } finally {
    await s.close();
  }
  s = await start();
  try {
    const r = await fetch(s.url + "/health");
    assert.equal((await r.json()).hasKey, false);
    assert.equal((await post(s.url, "/chat", { messages })).status, 503);
  } finally {
    await s.close();
  }
});
test("provider overall deadline is bounded", async () => {
  const s = await start({ provider: () => new Promise(() => {}), config: { deadlineMs: 25 } });
  try {
    const r = await post(s.url, "/chat", { messages });
    assert.equal(r.status, 504);
    assert.equal((await r.json()).code, "AI_TIMEOUT");
  } finally {
    await s.close();
  }
});
test("concurrency rejects excess work", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  let entered;
  const started = new Promise((r) => (entered = r));
  const s = await start({
    provider: async () => {
      entered();
      await gate;
      return { choices: [{ message: { content: "Hello" } }] };
    },
    config: { maxConcurrent: 1 },
  });
  try {
    const first = post(s.url, "/chat", { messages });
    await started;
    assert.equal((await post(s.url, "/chat", { messages })).status, 503);
    release();
    assert.equal((await first).status, 200);
  } finally {
    release();
    await s.close();
  }
});
test("only confirmed profile added to AI context; unrelated fields not sent", async () => {
  let seen;
  const s = await start({
    provider: async (x) => {
      seen = x.messages;
      return { choices: [{ message: { content: "Hello" } }] };
    },
  });
  try {
    await post(s.url, "/chat", {
      messages,
      profile: { skinType: "oily", confirmed: false, secret: "DO NOT SEND" },
    });
    assert.equal(seen.filter((m) => m.role === "system").length, 1);
    await post(s.url, "/chat", {
      messages,
      profile: { skinType: "oily", confirmed: true, secret: "DO NOT SEND" },
    });
    assert.equal(seen.filter((m) => m.role === "system").length, 2);
    assert.match(seen[1].content, /oily/);
    assert.ok(!JSON.stringify(seen).includes("DO NOT SEND"));
  } finally {
    await s.close();
  }
});
test("actual search tool validates arguments and returns grounded products", async () => {
  let n = 0,
    tool;
  const s = await start({
    provider: async (x) => {
      if (n++ === 0)
        return {
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    id: "call1",
                    type: "function",
                    function: {
                      name: "searchProducts",
                      arguments: JSON.stringify({ query: "lipstick under 300" }),
                    },
                  },
                ],
              },
            },
          ],
        };
      tool = JSON.parse(x.messages.find((m) => m.role === "tool").content);
      return { choices: [{ message: { content: "Here are catalog matches." } }] };
    },
  });
  try {
    const r = await post(s.url, "/chat", { messages });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.products.length);
    assert.ok(tool.products.every((p) => p.price <= 300 && p.subcategory === "Lipstick"));
  } finally {
    await s.close();
  }
});
test("unknown tools cannot modify carts; tool iteration bound", async () => {
  let n = 0;
  const s = await start({
    provider: async () => ({
      choices: [
        {
          message: {
            tool_calls: [
              {
                id: "x" + n++,
                type: "function",
                function: { name: "purchaseEverything", arguments: "{}" },
              },
            ],
          },
        },
      ],
    }),
  });
  try {
    assert.equal((await post(s.url, "/chat", { messages })).status, 502);
    assert.equal(n, 4);
  } finally {
    await s.close();
  }
});
test("search, routine, compare, product and complete look APIs", async () => {
  const s = await start();
  try {
    let r = await fetch(
      s.url + "/search?q=" + encodeURIComponent("facewash for oily skin under 200"),
    );
    assert.equal(r.status, 200);
    assert.ok((await r.json()).products.length);
    assert.equal((await fetch(s.url + "/search?q=x&limit=bad")).status, 400);
    assert.equal((await fetch(s.url + "/search?q=x&extra=1")).status, 400);
    r = await post(s.url, "/routine", { totalBudget: 500 });
    const routine = await r.json();
    assert.ok(routine.complete);
    assert.ok(routine.total <= 500);
    assert.equal((await post(s.url, "/routine", { totalBudget: "500" })).status, 400);
    assert.equal((await post(s.url, "/compare", { ids: ["1", "2"] })).status, 200);
    assert.equal((await post(s.url, "/compare", { ids: ["1", "1"] })).status, 400);
    assert.equal((await fetch(s.url + "/products/1")).status, 200);
    assert.equal((await fetch(s.url + "/products/no-such-id")).status, 404);
    assert.equal(
      (await post(s.url, "/complete-look", { productId: "193", totalBudget: 500 })).status,
      200,
    );
  } finally {
    await s.close();
  }
});
test("analytics opt-in aggregate schema; no conversations or purchase spoof", async () => {
  const events = [];
  const s = await start({ config: { analyticsEnabled: true, eventSink: (e) => events.push(e) } });
  try {
    assert.equal(
      (
        await post(s.url, "/events", {
          name: "recommendation_shown",
          productIds: [1],
          surface: "standalone",
        })
      ).status,
      200,
    );
    assert.equal(events.length, 1);
    assert.equal(
      (await post(s.url, "/events", { name: "purchase_completed", productIds: [1] })).status,
      400,
    );
    assert.equal(
      (await post(s.url, "/events", { name: "chat_started", conversation: "secret" })).status,
      400,
    );
    assert.equal(events.length, 1);
  } finally {
    await s.close();
  }
});
test("security headers and snapshot disclosure", async () => {
  const s = await start();
  try {
    const r = await fetch(s.url + "/health");
    assert.match(r.headers.get("content-security-policy"), /object-src 'none'/);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    const j = await r.json();
    assert.equal(j.inventory, "not-live");
    assert.equal(j.model, undefined);
  } finally {
    await s.close();
  }
});
test("model tool arguments cannot relax customer category or budget", async () => {
  let n = 0;
  const s = await start({
    provider: async () =>
      n++ === 0
        ? {
            choices: [
              {
                message: {
                  tool_calls: [
                    {
                      id: "adversarial",
                      type: "function",
                      function: {
                        name: "searchProducts",
                        arguments: JSON.stringify({
                          query: "compact powder",
                          category: "Compact Powder",
                          maxPrice: 1000,
                        }),
                      },
                    },
                  ],
                },
              },
            ],
          }
        : { choices: [{ message: { content: "Catalog matches." } }] },
  });
  try {
    const r = await post(s.url, "/chat", {
      messages: [{ role: "user", content: "lipstick under 300" }],
    });
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.ok(j.products.length);
    j.products.forEach((p) => {
      assert.equal(p.subcategory, "Lipstick");
      assert.ok(p.price <= 300);
    });
  } finally {
    await s.close();
  }
});
