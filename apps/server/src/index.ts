import Fastify from "fastify";
import { STATUS_CODES } from "node:http";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Agent, buildConnector, interceptors, request } from "undici";
import {
  executeRequestSchema,
  type ExecuteResult,
  type Timings,
} from "@zinsono/shared";

const app = Fastify({ logger: true, bodyLimit: 50 * 1024 * 1024 });

app.get("/health", async () => ({ ok: true }));

function makeAgent(validateTLS: boolean, onConnect: (ms: number) => void) {
  const connector = buildConnector({
    rejectUnauthorized: validateTLS,
  });
  return new Agent({
    connect(opts, cb) {
      const start = performance.now();
      connector(opts, (err, socket) => {
        if (err || !socket) {
          cb(err ?? new Error("connect failed"), null);
          return;
        }
        onConnect(performance.now() - start);
        cb(null, socket);
      });
    },
  });
}

app.post("/api/execute", async (req, reply) => {
  const parsed = executeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return reply
      .code(400)
      .send({ error: "invalid_request", message: parsed.error.message });
  }
  const spec = parsed.data;

  let url: URL;
  try {
    url = new URL(spec.url);
  } catch {
    return reply
      .code(400)
      .send({ error: "invalid_url", message: `URL inválida: ${spec.url}` });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return reply.code(400).send({
      error: "unsupported_protocol",
      message: `Protocolo não suportado: ${url.protocol}`,
    });
  }

  const headers: Record<string, string> = {};
  for (const h of spec.headers) {
    if (h.enabled && h.name.trim()) headers[h.name] = h.value;
  }

  let connectMs: number | undefined;
  const agent = makeAgent(spec.options.validateTLS, (ms) => (connectMs = ms));
  const dispatcher = spec.options.followRedirects
    ? agent.compose(interceptors.redirect({ maxRedirections: 10 }))
    : agent;

  const started = performance.now();
  try {
    const res = await request(url, {
      method: spec.method,
      headers,
      body: spec.body ?? undefined,
      dispatcher,
      headersTimeout: spec.options.timeoutMs,
      bodyTimeout: spec.options.timeoutMs,
      signal: AbortSignal.timeout(spec.options.timeoutMs),
    });
    const ttfbMark = performance.now();

    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of res.body) {
      const buf = chunk as Buffer;
      size += buf.length;
      if (size > spec.options.maxResponseBytes) {
        res.body.destroy();
        return reply.code(502).send({
          error: "response_too_large",
          message: `Resposta excedeu ${spec.options.maxResponseBytes} bytes`,
        });
      }
      chunks.push(buf);
    }
    const done = performance.now();

    const timings: Timings = {
      connect: connectMs,
      ttfb: ttfbMark - started,
      download: done - ttfbMark,
      total: done - started,
    };

    const headerPairs: [string, string][] = [];
    for (const [k, v] of Object.entries(res.headers)) {
      if (Array.isArray(v)) for (const item of v) headerPairs.push([k, item]);
      else if (v !== undefined) headerPairs.push([k, String(v)]);
    }

    const result: ExecuteResult = {
      status: res.statusCode,
      statusText: STATUS_CODES[res.statusCode] ?? "",
      headers: headerPairs,
      bodyBase64: Buffer.concat(chunks).toString("base64"),
      size,
      timings,
    };
    return result;
  } catch (err) {
    const cause =
      err instanceof Error && err.cause instanceof Error
        ? `: ${err.cause.message}`
        : "";
    const message = err instanceof Error ? `${err.message}${cause}` : String(err);
    return reply.code(502).send({ error: "request_failed", message });
  } finally {
    await agent.close();
  }
});

// Em produção (container) o server também serve o build estático do web.
const webDist = fileURLToPath(new URL("../../web/dist", import.meta.url));
if (existsSync(webDist)) {
  const { default: fastifyStatic } = await import("@fastify/static");
  await app.register(fastifyStatic, { root: webDist });
  // Fallback SPA: qualquer rota não-API devolve index.html
  app.setNotFoundHandler((req, reply) => {
    if (req.method === "GET" && !req.url.startsWith("/api")) {
      return reply.sendFile("index.html");
    }
    return reply.code(404).send({ error: "not_found" });
  });
}

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "127.0.0.1";
app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
