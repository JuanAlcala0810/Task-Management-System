import { createHash, randomBytes, randomUUID } from "node:crypto";

export interface NewRefreshToken {
  id: string;
  rawToken: string;
  tokenHash: string;
  familyId: string;
}

export function createRefreshToken(familyId: string = randomUUID()): NewRefreshToken {
  const rawToken = randomBytes(32).toString("base64url");
  return {
    id: randomUUID(),
    rawToken,
    tokenHash: hashRefreshToken(rawToken),
    familyId,
  };
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
