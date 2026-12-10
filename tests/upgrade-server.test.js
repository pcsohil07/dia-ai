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
