import type { RequestHandler } from "express";
import { verifyAccessToken } from "./access-token.js";
import { prisma } from "../../database/prisma.js";

export interface AuthenticatedLocals {
  userId: string;
}

export const requireAuth: RequestHandler = async (request, response, next) => {
  const authorization = request.get("authorization");
  const match = authorization?.match(/^Bearer ([^\s]+)$/);
  const token = match?.[1];

  if (!token) {
    response.setHeader("WWW-Authenticate", "Bearer");
    response.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Authentication is required." },
    });
    return;
  }

  let userId: string;
  try {
    ({ userId } = await verifyAccessToken(token));
  } catch {
    response.setHeader("WWW-Authenticate", "Bearer");
    response.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Authentication is required." },
    });
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      response.setHeader("WWW-Authenticate", "Bearer");
      response.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Authentication is required." },
      });
      return;
    }

    response.locals.userId = user.id;
    next();
  } catch (error) {
    next(error);
  }
};
