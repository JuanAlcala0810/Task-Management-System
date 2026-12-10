import { randomBytes } from "node:crypto";
import type { Prisma, User } from "../../generated/prisma/client.js";
import { prisma } from "../../database/prisma.js";
import { ApiError } from "../../middleware/error-handler.js";
import { createAccessToken } from "./access-token.js";
import { env } from "../../config/env.js";
import { createRefreshToken, hashRefreshToken } from "./refresh-token.js";
import { hashPassword, verifyPassword } from "./password.js";

type PublicUserRecord = Pick<User, "id" | "email" | "createdAt">;

export interface AuthSession {
  user: PublicUserRecord;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface RefreshedSession {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const dummyPasswordHashPromise = hashPassword(randomBytes(32).toString("base64url"));

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function createRefreshExpiry(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000);
}

async function createSession(
  transaction: Prisma.TransactionClient,
  userId: string,
  familyId?: string,
): Promise<{ refreshToken: string; refreshExpiresAt: Date }> {
  const generated = createRefreshToken(familyId);
  const refreshExpiresAt = createRefreshExpiry();

  await transaction.refreshToken.create({
    data: {
      id: generated.id,
      userId,
      tokenHash: generated.tokenHash,
      familyId: generated.familyId,
      expiresAt: refreshExpiresAt,
    },
  });

  return { refreshToken: generated.rawToken, refreshExpiresAt };
}

async function createAuthSession(
  transaction: Prisma.TransactionClient,
  user: PublicUserRecord,
): Promise<AuthSession> {
  const refresh = await createSession(transaction, user.id);
  const accessToken = await createAccessToken(user.id);

  return { user, accessToken, ...refresh };
}

export async function register(email: string, password: string): Promise<AuthSession> {
  const passwordHash = await hashPassword(password);

  try {
    return await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: { email, passwordHash },
        select: { id: true, email: true, createdAt: true },
      });

      return createAuthSession(transaction, user);
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "REGISTRATION_FAILED",
        "Unable to register using these details.",
      );
    }

    throw error;
  }
}

export async function login(email: string, password: string): Promise<AuthSession> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, createdAt: true, passwordHash: true },
  });

  const passwordHash = user?.passwordHash ?? (await dummyPasswordHashPromise);
  let passwordMatches = false;

  try {
    passwordMatches = await verifyPassword(passwordHash, password);
  } catch {
    if (user) {
      console.error("Stored password hash verification failed.");
    }
  }

  if (!user || !passwordMatches) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  return prisma.$transaction(async (transaction) => {
    const refresh = await createSession(transaction, user.id);
    const accessToken = await createAccessToken(user.id);
    const publicUser: PublicUserRecord = {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
    };

    return { user: publicUser, accessToken, ...refresh };
  });
}

type RotationResult =
  | { kind: "rotated"; session: RefreshedSession }
  | { kind: "invalid" }
  | { kind: "replayed" };

export async function rotateRefreshToken(rawToken: string): Promise<RefreshedSession> {
  const tokenHash = hashRefreshToken(rawToken);
  const now = new Date();

  const result = await prisma.$transaction<RotationResult>(async (transaction) => {
    const existing = await transaction.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!existing) {
      return { kind: "invalid" };
    }

    if (existing.revokedAt) {
      if (existing.replacedById) {
        await transaction.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: now },
        });

        return { kind: "replayed" };
      }

      return { kind: "invalid" };
    }

    if (existing.expiresAt <= now) {
      await transaction.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: now },
      });
      return { kind: "invalid" };
    }

    const successor = createRefreshToken(existing.familyId);
    await transaction.refreshToken.create({
      data: {
        id: successor.id,
        userId: existing.userId,
        tokenHash: successor.tokenHash,
        familyId: existing.familyId,
        expiresAt: existing.expiresAt,
      },
    });

    const consumed = await transaction.refreshToken.updateMany({
      where: {
        id: existing.id,
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now, replacedById: successor.id },
    });

    if (consumed.count !== 1) {
      await transaction.refreshToken.delete({ where: { id: successor.id } });
      const latest = await transaction.refreshToken.findUnique({
        where: { tokenHash },
      });

      if (latest?.revokedAt && latest.replacedById) {
        await transaction.refreshToken.updateMany({
          where: { familyId: latest.familyId, revokedAt: null },
          data: { revokedAt: now },
        });

        return { kind: "replayed" };
      }

      return { kind: "invalid" };
    }

    const accessToken = await createAccessToken(existing.userId);

    return {
      kind: "rotated",
      session: {
        accessToken,
        refreshToken: successor.rawToken,
        refreshExpiresAt: existing.expiresAt,
      },
    };
  });

  if (result.kind !== "rotated") {
    throw new ApiError(
      401,
      result.kind === "replayed" ? "SESSION_REVOKED" : "INVALID_REFRESH_TOKEN",
      "The refresh session is invalid or expired.",
    );
  }

  return result.session;
}

export async function revokeRefreshSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) {
    return;
  }

  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawToken) },
    select: { familyId: true },
  });

  if (!existing) {
    return;
  }

  await prisma.refreshToken.updateMany({
    where: { familyId: existing.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getPublicUser(userId: string): Promise<PublicUserRecord | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, createdAt: true },
  });
}
