import type { FastifyInstance } from "fastify";
import Cors from "@fastify/cors";

async function registerCors(app: FastifyInstance) {
  const configuredOrigin = process.env.FRONTEND_PUBLIC_URL?.trim();
  const allowedOrigins = [
    configuredOrigin,
    "http://localhost:5173",
    "http://localhost:3000",
    "http://tauri.localhost",
    "tauri://localhost",
  ].filter((origin): origin is string => Boolean(origin));

  await app.register(Cors, {
    origin: allowedOrigins,

    methods: ["GET", "POST", "DELETE", "OPTIONS"],

    credentials: true,
  });
}

export { registerCors };
