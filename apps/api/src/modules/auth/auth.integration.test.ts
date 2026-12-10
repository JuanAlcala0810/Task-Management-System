import { randomUUID } from "node:crypto";
import {
  authenticationResponseSchema,
  publicUserResponseSchema,
  refreshResponseSchema,
} from "@task-management/contracts";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { prisma } from "../../database/prisma.js";
import { app } from "../../app.js";
import { csrfCookieName, refreshCookieName } from "./cookies.js";
import { hashRefreshToken } from "./refresh-token.js";
import { isValidCsrfToken } from "./csrf.js";

const emailPrefix = `milestone3-${randomUUID()}-`;
const validPassword = "correct horse battery staple for tests";

function createEmail(): string {
  return `${emailPrefix}${randomUUID()}@example.test`;
}

async function createCsrfAgent() {
  const agent = request.agent(app);
  const response = await agent.get("/api/v1/auth/csrf").set("Origin", env.WEB_ORIGIN);

  expect(response.status).toBe(200);
  return { agent, csrfToken: response.body.csrfToken as string };
}

function postWithCsrf(
  agent: Awaited<ReturnType<typeof createCsrfAgent>>["agent"],
  path: string,
  csrfToken: string,
) {
  return agent.post(path).set("Origin", env.WEB_ORIGIN).set("X-CSRF-Token", csrfToken);
}

function readCookie(response: request.Response, name: string): string {
  const header = response.headers["set-cookie"];
  const cookies = typeof header === "string" ? [header] : (header ?? []);
  const cookie = cookies.find((value: string) => value.startsWith(`${name}=`));
  if (!cookie) {
    throw new Error(`Expected ${name} cookie in authentication response.`);
  }

  const token = cookie.slice(name.length + 1).split(";")[0];
  if (!token) {
    throw new Error(`The ${name} cookie did not contain a token.`);
  }

  return token;
}

async function registerAccount(email = createEmail()) {
  const csrf = await createCsrfAgent();
  const response = await postWithCsrf(
    csrf.agent,
    "/api/v1/auth/register",
    csrf.csrfToken,
  ).send({ email, password: validPassword });

  return { ...csrf, response, csrfToken: response.body.csrfToken as string, email };
}

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { email: { startsWith: emailPrefix } },
  });
  await prisma.$disconnect();
});

describe("authentication API with isolated PostgreSQL", () => {
  it("registers a normalized user and returns only public fields", async () => {
    const email = createEmail();
    const csrf = await createCsrfAgent();
    const response = await postWithCsrf(
      csrf.agent,
      "/api/v1/auth/register",
      csrf.csrfToken,
    ).send({ email: `  ${email.toUpperCase()}  ` });

    expect(response.status).toBe(400);

    const registered = await postWithCsrf(
      csrf.agent,
      "/api/v1/auth/register",
      csrf.csrfToken,
    ).send({ email: `  ${email.toUpperCase()}  `, password: validPassword });

    expect(registered.status).toBe(201);
    const body = authenticationResponseSchema.parse(registered.body);
    expect(body.user.email).toBe(email);
    expect(
      isValidCsrfToken(body.csrfToken, readCookie(registered, refreshCookieName)),
    ).toBe(true);
    expect(registered.text).not.toContain("passwordHash");
    expect(registered.text).not.toContain("refreshToken");

    const cookieHeader = registered.headers["set-cookie"];
    const responseCookies =
      typeof cookieHeader === "string" ? [cookieHeader] : (cookieHeader ?? []);
    const refreshCookie = responseCookies.find((cookie: string) =>
      cookie.startsWith(`${refreshCookieName}=`),
    );
    const refreshToken = readCookie(registered, refreshCookieName);
    const refreshedCsrf = await csrf.agent
      .get("/api/v1/auth/csrf")
      .set("Origin", env.WEB_ORIGIN);
    expect(isValidCsrfToken(refreshedCsrf.body.csrfToken, refreshToken)).toBe(true);
    expect(refreshCookie).toContain("HttpOnly");
    expect(refreshCookie).toContain("Path=/api/v1/auth");
    expect(refreshCookie).toContain("SameSite=Lax");

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { email },
    });
    expect(storedUser.passwordHash).not.toBe(validPassword);
    expect(storedUser.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects malformed registration input and handles duplicate emails safely", async () => {
    const account = await registerAccount();
    const invalid = await postWithCsrf(
      account.agent,
      "/api/v1/auth/register",
      account.csrfToken,
    ).send({ email: "not-an-email", password: "short" });
    const duplicate = await postWithCsrf(
      account.agent,
      "/api/v1/auth/register",
      account.csrfToken,
    ).send({ email: account.email.toUpperCase(), password: validPassword });

    expect(invalid.status).toBe(400);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).not.toContain(account.email);
  });

  it("allows only one concurrent registration for a normalized email", async () => {
    const email = createEmail();
    const first = await createCsrfAgent();
    const second = await createCsrfAgent();
    const responses = await Promise.all([
      postWithCsrf(first.agent, "/api/v1/auth/register", first.csrfToken).send({
        email,
        password: validPassword,
      }),
      postWithCsrf(second.agent, "/api/v1/auth/register", second.csrfToken).send({
        email: email.toUpperCase(),
        password: validPassword,
      }),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it("logs in with a generic invalid-credentials response and protects /me", async () => {
    const account = await registerAccount();
    const login = await createCsrfAgent();
    const validLogin = await postWithCsrf(
      login.agent,
      "/api/v1/auth/login",
      login.csrfToken,
    ).send({ email: account.email.toUpperCase(), password: validPassword });
    const invalidLogin = await postWithCsrf(
      login.agent,
      "/api/v1/auth/login",
      validLogin.body.csrfToken as string,
    ).send({ email: account.email, password: "wrong passphrase" });
    const unknownUserLogin = await postWithCsrf(
      login.agent,
      "/api/v1/auth/login",
      validLogin.body.csrfToken as string,
    ).send({ email: createEmail(), password: "wrong passphrase" });
    const missingAccessToken = await request(app).get("/api/v1/auth/me");
    const currentUser = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${validLogin.body.accessToken}`);

    expect(validLogin.status).toBe(200);
    expect(invalidLogin.status).toBe(401);
    expect(invalidLogin.body).toEqual({
      error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
    });
    expect(unknownUserLogin.status).toBe(401);
    expect(unknownUserLogin.body).toEqual(invalidLogin.body);
    expect(missingAccessToken.status).toBe(401);
    expect(currentUser.status).toBe(200);
    expect(publicUserResponseSchema.parse(currentUser.body).email).toBe(account.email);
    expect(currentUser.text).not.toContain("passwordHash");
  });

  it("rotates refresh tokens with an unchanged absolute expiry and revokes replayed families", async () => {
    const account = await registerAccount();
    const originalToken = readCookie(account.response, refreshCookieName);
    const originalRecord = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(originalToken) },
    });
    const rotated = await postWithCsrf(
      account.agent,
      "/api/v1/auth/refresh",
      account.csrfToken,
    );
    const rotatedToken = readCookie(rotated, refreshCookieName);
    const successor = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(rotatedToken) },
    });

    const rotatedBody = refreshResponseSchema.parse(rotated.body);
    expect(rotatedBody.accessToken).toBeTruthy();
    expect(rotatedBody.csrfToken).toBeTruthy();
    expect(isValidCsrfToken(rotatedBody.csrfToken, rotatedToken)).toBe(true);
    expect(isValidCsrfToken(rotatedBody.csrfToken, originalToken)).toBe(false);
    expect(successor.familyId).toBe(originalRecord.familyId);
    expect(successor.expiresAt.getTime()).toBe(originalRecord.expiresAt.getTime());
    expect(successor.tokenHash).not.toBe(rotatedToken);

    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", env.WEB_ORIGIN)
      .set("X-CSRF-Token", account.csrfToken)
      .set(
        "Cookie",
        `${refreshCookieName}=${originalToken}; csrf_token=${account.csrfToken}`,
      );
    const familyRecords = await prisma.refreshToken.findMany({
      where: { familyId: originalRecord.familyId },
    });

    expect(replay.status).toBe(401);
    expect(familyRecords.every((record) => record.revokedAt !== null)).toBe(true);
    expect(account.response.text).not.toContain(originalToken);
  });

  it("rejects expired refresh tokens", async () => {
    const account = await registerAccount();
    const token = readCookie(account.response, refreshCookieName);
    await prisma.refreshToken.update({
      where: { tokenHash: hashRefreshToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await postWithCsrf(
      account.agent,
      "/api/v1/auth/refresh",
      account.csrfToken,
    );

    expect(response.status).toBe(401);
  });

  it("permits at most one concurrent refresh and revokes the family on replay", async () => {
    const account = await registerAccount();
    const oldToken = readCookie(account.response, refreshCookieName);
    const headers = {
      Origin: env.WEB_ORIGIN,
      "X-CSRF-Token": account.csrfToken,
      Cookie: `${refreshCookieName}=${oldToken}; csrf_token=${account.csrfToken}`,
    };
    const responses = await Promise.all([
      request(app).post("/api/v1/auth/refresh").set(headers),
      request(app).post("/api/v1/auth/refresh").set(headers),
    ]);
    const winner = responses.find(({ status }) => status === 200);
    const loser = responses.find(({ status }) => status === 401);

    expect(winner).toBeDefined();
    expect(loser).toBeDefined();
    const successorToken = readCookie(winner!, refreshCookieName);
    const originalRecord = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(oldToken) },
    });
    const expectedSuccessor = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(successorToken) },
    });
    const familyRecords = await prisma.refreshToken.findMany({
      where: { familyId: originalRecord.familyId },
    });

    expect(familyRecords).toHaveLength(2);
    expect(originalRecord.replacedById).toBe(expectedSuccessor.id);
    expect(expectedSuccessor.userId).toBe(originalRecord.userId);
    expect(expectedSuccessor.familyId).toBe(originalRecord.familyId);
    expect(expectedSuccessor.replacedById).toBeNull();
    expect(new Set(familyRecords.map((record) => record.id))).toEqual(
      new Set([originalRecord.id, expectedSuccessor.id]),
    );
    expect(familyRecords.every((record) => record.revokedAt !== null)).toBe(true);
    expect(familyRecords.filter((record) => record.revokedAt === null)).toHaveLength(0);

    const followUp = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", env.WEB_ORIGIN)
      .set("X-CSRF-Token", winner!.body.csrfToken)
      .set(
        "Cookie",
        `${refreshCookieName}=${successorToken}; csrf_token=${winner!.body.csrfToken}`,
      );
    expect(followUp.status).toBe(401);

    const finalFamilyRecords = await prisma.refreshToken.findMany({
      where: { familyId: originalRecord.familyId },
    });
    expect(finalFamilyRecords).toHaveLength(2);
    expect(finalFamilyRecords.every((record) => record.revokedAt !== null)).toBe(true);
    expect(finalFamilyRecords.filter((record) => record.revokedAt === null)).toHaveLength(
      0,
    );
  });

  it("makes logout idempotent, clears the cookie, and rejects later refresh", async () => {
    const account = await registerAccount();
    const oldToken = readCookie(account.response, refreshCookieName);
    const logout = await postWithCsrf(
      account.agent,
      "/api/v1/auth/logout",
      account.csrfToken,
    );
    const loggedOutCsrf = await createCsrfAgent();
    const repeatedLogout = await postWithCsrf(
      loggedOutCsrf.agent,
      "/api/v1/auth/logout",
      loggedOutCsrf.csrfToken,
    );
    const refreshAfterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", env.WEB_ORIGIN)
      .set("X-CSRF-Token", account.csrfToken)
      .set("Cookie", `${refreshCookieName}=${oldToken}; csrf_token=${account.csrfToken}`);

    expect(logout.status).toBe(204);
    expect(repeatedLogout.status).toBe(204);
    const logoutHeader = logout.headers["set-cookie"];
    const logoutCookies =
      typeof logoutHeader === "string" ? [logoutHeader] : (logoutHeader ?? []);
    expect(logoutCookies.join(";")).toContain(`${refreshCookieName}=;`);
    expect(logoutCookies.join(";")).toContain(`${csrfCookieName}=;`);
    expect(refreshAfterLogout.status).toBe(401);
  });
});
