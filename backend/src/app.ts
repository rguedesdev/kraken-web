import Fastify from "fastify";

import { registerCors } from "./plugins/cors.js";
import { registerMercurius } from "./plugins/mercurius";
import { registerIpfsGateway } from "./plugins/ipfs-gateway";
import { registerUploadRoutes } from "./routes/uploads";
import { registerMediaCleanupScheduler } from "./services/media-cleanup-scheduler";
import { registerExternalMetadataScheduler } from "./services/external-metadata-scheduler";
import { KrakenDB } from "./plugins/mongoose";

async function buildApp() {
  const app = Fastify({
    bodyLimit: 2 * 1024 * 1024,
    logger: false,
  });

  app.addHook("onSend", async (_request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production") {
      reply.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
  });

  const rateWindowMs = 60_000;
  const requestLimit = 180;
  const requestBuckets = new Map<string, { startedAt: number; count: number }>();
  app.addHook("onRequest", async (request, reply) => {
    if (request.url === "/health") return;
    const now = Date.now();
    const key = `${request.ip}:${request.url.split("?")[0]}`;
    const current = requestBuckets.get(key);
    if (!current || now - current.startedAt >= rateWindowMs) {
      requestBuckets.set(key, { startedAt: now, count: 1 });
      return;
    }
    current.count += 1;
    if (current.count > requestLimit) {
      reply.header("Retry-After", "60");
      return reply.code(429).send({ error: "Muitas requisições. Tente novamente em alguns segundos." });
    }
  });
  const cleanupRateBuckets = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of requestBuckets) {
      if (now - bucket.startedAt >= rateWindowMs * 2) requestBuckets.delete(key);
    }
  }, rateWindowMs).unref();
  app.addHook("onClose", async () => clearInterval(cleanupRateBuckets));

  await registerCors(app);
  app.get("/health", async (_request, reply) => {
    const databaseOperational = KrakenDB.readyState === 1;
    const status = databaseOperational ? "operational" : "degraded";
    return reply.code(databaseOperational ? 200 : 503).send({
      status,
      checkedAt: new Date().toISOString(),
      components: [
        { id: "api", name: "API", status: "operational" },
        { id: "database", name: "Banco de dados", status: databaseOperational ? "operational" : "outage" },
      ],
    });
  });
  await registerUploadRoutes(app);
  await registerIpfsGateway(app);
  await registerMercurius(app);
  registerMediaCleanupScheduler(app);
  registerExternalMetadataScheduler(app);

  return app;
}

export default buildApp;
