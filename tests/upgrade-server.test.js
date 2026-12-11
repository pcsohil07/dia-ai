import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../lib/app.js";

const start = async (options = {}) => {
  const app = createApp(options);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  return {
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

test("occasion and shades endpoints validate input and return real catalog items", async () => {
  const s = await start();
  try {
    let r = await post(s.url, "/occasion", { occasion: "wedding", totalBudget: 2500 });
    assert.equal(r.status, 200);
    const occ = await r.json();
    assert.ok(occ.products.length >= 2);
    assert.ok(occ.total <= 2500);

    assert.equal((await post(s.url, "/occasion", { occasion: "" })).status, 400);

    r = await post(s.url, "/shades", { undertone: "warm", depth: "medium", maxPrice: 500 });
    assert.equal(r.status, 200);
    const sh = await r.json();
    assert.ok(sh.products.length > 0);
    assert.equal((await post(s.url, "/shades", { undertone: "neon" })).status, 400);
  } finally {
    await s.close();
  }
});

test("chat supports SSE streaming, context validation, and new read-only tools", async () => {
  let seenSystem = "";
  let step = 0;
  const s = await start({
    provider: async (x) => {
      seenSystem = x.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
      if (step++ === 0) {
        return {
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    id: "t1",
                    type: "function",
                    function: {
                      name: "curateOccasion",
                      arguments: JSON.stringify({ occasion: "wedding", totalBudget: 2000 }),
                    },
                  },
                ],
              },
            },
          ],
        };
      }
      return { choices: [{ message: { content: "Here is your wedding edit!" } }] };
    },
    providerStream: async function* (x) {
      seenSystem = x.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
      if (step++ === 0) {
        yield {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: "s1",
                    function: {
                      name: "curateOccasion",
                      arguments: JSON.stringify({ occasion: "wedding", totalBudget: 2000 }),
                    },
                  },
                ],
              },
            },
          ],
        };
        return;
      }
      yield { choices: [{ delta: { content: "Here is " } }] };
      yield { choices: [{ delta: { content: "your wedding edit!" } }] };
    },
  });
  try {
    assert.equal(
      (await post(s.url, "/chat", { messages: [{ role: "user", content: "hi" }], context: { bad: 1 } })).status,
      400,
    );

    const r = await post(
      s.url,
      "/chat",
      {
        messages: [{ role: "user", content: "wedding look under 2000" }],
        context: { viewingProductId: "140", comparedIds: ["1", "2"], lastProductIds: ["140", "1"] },
      },
      { Accept: "text/event-stream, application/json" },
    );
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type"), /text\/event-stream/);
    const body = await r.text();
    assert.match(body, /event: status/);
    assert.match(body, /event: delta/);
    assert.match(body, /event: done/);
    assert.match(body, /Here is your wedding edit!/);
    assert.match(seenSystem, /Swiss Beauty Stay Maxx Lip Crayon/);
    assert.match(seenSystem, /ZULI catalog snapshot overview/);
  } finally {
    await s.close();
  }
});

test("multi-turn topic switch clears old brand/budget constraints while follow-up refinements keep category", async () => {
  let turn = 0;
  const s = await start({
    provider: async () => {
      const idx = turn++;
      if (idx === 0) {
        return {
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    id: "c1",
                    type: "function",
                    function: {
                      name: "searchProducts",
                      arguments: JSON.stringify({ query: "necklace" }),
                    },
                  },
                ],
              },
            },
          ],
        };
      }
      if (idx === 1) return { choices: [{ message: { content: "Here are necklaces." } }] };
      if (idx === 2) {
        return {
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    id: "c2",
                    type: "function",
                    function: {
                      name: "searchProducts",
                      arguments: JSON.stringify({ query: "under 300" }),
                    },
                  },
                ],
              },
            },
          ],
        };
      }
      return { choices: [{ message: { content: "Here are lipsticks under 300." } }] };
    },
  });
  try {
    const r1 = await post(s.url, "/chat", {
      messages: [
        { role: "user", content: "Himalaya facewash under 150" },
        { role: "assistant", content: "Here are Himalaya facewashes." },
        { role: "user", content: "show me necklaces" },
      ],
    });
    assert.equal(r1.status, 200);
    const j1 = await r1.json();
    assert.ok(j1.products.length > 0);
    assert.ok(j1.products.every((p) => p.subcategory === "Necklace"));

    const r2 = await post(s.url, "/chat", {
      messages: [
        { role: "user", content: "lipstick" },
        { role: "assistant", content: "Which budget for lipstick?" },
        { role: "user", content: "under 300" },
      ],
    });
    assert.equal(r2.status, 200);
    const j2 = await r2.json();
    assert.ok(j2.products.length > 0);
    assert.ok(j2.products.every((p) => p.subcategory === "Lipstick" && p.price <= 300));
  } finally {
    await s.close();
  }
});

test("occasion and shades endpoints enforce rate limiting", async () => {
  const s = await start({ config: { rateLimit: 1 } });
  try {
    assert.equal((await post(s.url, "/occasion", { occasion: "wedding", totalBudget: 2500 })).status, 200);
    assert.equal((await post(s.url, "/shades", { undertone: "warm", depth: "medium" })).status, 429);
  } finally {
    await s.close();
  }
});

test("storePolicy endpoint and getStorePolicy chat tool expose only verified sanitized fields", async () => {
  const sUnconf = await start();
  try {
    const p0 = await (await fetch(sUnconf.url + "/policy")).json();
    assert.equal(p0.configured, false);
  } finally {
    await sUnconf.close();
  }

  let toolPayload = null;
  let step = 0;
  const s = await start({
    storePolicy: {
      codAvailable: true,
      shippingFee: "₹49",
      freeShippingAbove: 499,
      deliveryEta: "3-5 days",
      orderTrackingUrl: "javascript:alert(1)",
    },
    provider: async (x) => {
      const toolMsg = x.messages.find((m) => m.role === "tool");
      if (toolMsg) toolPayload = JSON.parse(toolMsg.content);
      if (step++ === 0) {
        return {
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    id: "pol1",
                    type: "function",
                    function: {
                      name: "getStorePolicy",
                      arguments: JSON.stringify({ topic: "cod" }),
                    },
                  },
                ],
              },
            },
          ],
        };
      }
      return { choices: [{ message: { content: "COD is available; free shipping above ₹499." } }] };
    },
  });
  try {
    const p1 = await (await fetch(s.url + "/policy")).json();
    assert.equal(p1.configured, true);
    assert.equal(p1.codAvailable, true);
    assert.equal(p1.freeShippingAbove, 499);
    assert.equal(p1.orderTrackingUrl, null);

    const chat = await post(s.url, "/chat", {
      messages: [{ role: "user", content: "COD available hai?" }],
    });
    assert.equal(chat.status, 200);
    assert.equal(toolPayload.configured, true);
    assert.equal(toolPayload.codAvailable, true);
    assert.equal(toolPayload.orderTrackingUrl, null);
  } finally {
    await s.close();
  }
});

test("/transcribe validates audio format, exposes hasStt, and returns sanitized text", async () => {
  const sNoStt = await start();
  try {
    const h0 = await (await fetch(sNoStt.url + "/health")).json();
    assert.equal(h0.hasStt, false);
    const r0 = await fetch(sNoStt.url + "/transcribe", {
      method: "POST",
      headers: { "Content-Type": "audio/webm" },
      body: Buffer.from("fake-webm"),
    });
    assert.equal(r0.status, 503);
  } finally {
    await sNoStt.close();
  }

  let seen = null;
  const s = await start({
    transcribe: async (x) => {
      seen = x;
      return { text: "  oily skin ke liye facewash under 200  " };
    },
  });
  try {
    const h1 = await (await fetch(s.url + "/health")).json();
    assert.equal(h1.hasStt, true);

    assert.equal(
      (
        await fetch(s.url + "/transcribe?lang=xx", {
          method: "POST",
          headers: { "Content-Type": "audio/webm" },
          body: Buffer.from("abc"),
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(s.url + "/transcribe", {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: "abc",
        })
      ).status,
      400,
    );

    const ok = await fetch(s.url + "/transcribe?lang=hi", {
      method: "POST",
      headers: { "Content-Type": "audio/webm;codecs=opus" },
      body: Buffer.from([1, 2, 3, 4]),
    });
    assert.equal(ok.status, 200);
    const j = await ok.json();
    assert.equal(j.text, "oily skin ke liye facewash under 200");
    assert.equal(seen.ext, "webm");
    assert.equal(seen.lang, "hi");
    assert.equal(seen.buffer.length, 4);
  } finally {
    await s.close();
  }
});

test("/vision validates image payloads, supports cartSummary context, and exposes hasVision", async () => {
  const sNoVis = await start();
  try {
    const h0 = await (await fetch(sNoVis.url + "/health")).json();
    assert.equal(h0.hasVision, false);
    const r0 = await post(sNoVis.url, "/vision", {
      image: "data:image/jpeg;base64,QUJDREVGR0hJSktMTU5PUA==",
      messages: [{ role: "user", content: "Match my shade" }],
    });
    assert.equal(r0.status, 503);
  } finally {
    await sNoVis.close();
  }

  let seenMessages = null;
  const s = await start({
    provider: async () => ({ choices: [{ message: { content: "Text reply" } }] }),
    providerVision: async ({ messages }) => {
      seenMessages = messages;
      return { choices: [{ message: { content: "Warm undertone looks lovely — try neutral matte tones." } }] };
    },
  });
  try {
    const h1 = await (await fetch(s.url + "/health")).json();
    assert.equal(h1.hasVision, true);

    assert.equal(
      (
        await post(s.url, "/vision", {
          image: "https://evil.example/a.jpg",
          messages: [{ role: "user", content: "Check photo" }],
        })
      ).status,
      400,
    );

    const ok = await post(s.url, "/vision", {
      image: "data:image/jpeg;base64,QUJDREVGR0hJSktMTU5PUA==",
      messages: [{ role: "user", content: "Suggest foundation for my skin" }],
      context: { cartSummary: { total: 320, itemCount: 2, freeShippingAbove: 499 } },
    });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.match(body.reply, /Warm undertone/);
    const lastMsg = seenMessages.at(-1);
    assert.equal(Array.isArray(lastMsg.content), true);
    assert.equal(lastMsg.content[1].type, "image_url");
    assert.ok(seenMessages.some((m) => typeof m.content === "string" && m.content.includes("subtotalInr\":320")));
  } finally {
    await s.close();
  }
});
