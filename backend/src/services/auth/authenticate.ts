import type { FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";

import { getToken } from "./get-token";
import { UserModel } from "../../graphql/modules/user/model";

type AuthenticatedUser = {
  id: string;
  exp: number;
  sv: number;
};

const authenticateRequest = async (
  request: FastifyRequest,
): Promise<AuthenticatedUser | null> => {
  const token = getToken(request);
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string, {
      algorithms: ["HS256"],
    });
    if (
      typeof decoded !== "object" ||
      typeof decoded.id !== "string" ||
      typeof decoded.exp !== "number" ||
      typeof decoded.sv !== "number"
    ) {
      return null;
    }
    const user = await UserModel.findById(decoded.id).select("sessionVersion").lean();
    if (!user || (user.sessionVersion ?? 0) !== decoded.sv) return null;
    return decoded as AuthenticatedUser;
  } catch {
    // Invalid and expired tokens intentionally become anonymous requests.
    return null;
  }
};

export { authenticateRequest };
export type { AuthenticatedUser };
