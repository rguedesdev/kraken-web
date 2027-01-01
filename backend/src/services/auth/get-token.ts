import type { FastifyRequest } from "fastify";

const getToken = (request: FastifyRequest) => {
  const [scheme, token, ...extraParts] =
    request.headers.authorization?.trim().split(/\s+/) ?? [];

  if (scheme?.toLowerCase() === "bearer" && token && !extraParts.length) {
    return token;
  }

  const sessionCookie = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("tako_auth_token="));
  if (!sessionCookie) return undefined;

  const [, cookieToken = ""] = sessionCookie.split("=");
  return cookieToken ? decodeURIComponent(cookieToken) : undefined;
};

export { getToken };
