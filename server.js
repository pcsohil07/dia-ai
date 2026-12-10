// DIA 2.0 — same Express stack and compatible /chat contract.
import OpenAI from "openai";
import { createApp } from "./lib/app.js";
const positive = (v, d) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
const port = positive(process.env.PORT, 3000);
const model = process.env.AI_MODEL || "llama-3.3-70b-versatile";
const client = process.env.AI_API_KEY
  ? new OpenAI({
      apiKey: process.env.AI_API_KEY,
      baseURL: process.env.AI_BASE_URL || "https://api.groq.com/openai/v1",
      timeout: positive(process.env.AI_PROVIDER_TIMEOUT_MS, 15000),
      maxRetries: 0,
    })
  : null;
const app = createApp({
  provider: client
    ? ({ messages, tools, signal }) =>
        client.chat.completions.create(
          { model, messages, tools, temperature: 0.35, max_tokens: 450 },
          { signal },
        )
    : null,
  providerStream: client
    ? ({ messages, tools, signal }) =>
        client.chat.completions.create(
          { model, messages, tools, temperature: 0.35, max_tokens: 450, stream: true },
          { signal },
        )
    : null,
  config: {
    allowedOrigins: (
      process.env.ALLOWED_ORIGINS || `http://localhost:${port},http://127.0.0.1:${port}`
    )
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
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
    `DIA ready at http://localhost:${port}; ${client ? "AI configured (connectivity not yet verified)" : "catalog guide mode"}`,
  ),
);
server.requestTimeout = 30000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => server.close(() => process.exit(0)));
