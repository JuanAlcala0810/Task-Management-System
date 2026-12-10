import { describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { assertCsrfRequest, createCsrfToken, isValidCsrfToken } from "./csrf.js";

describe("signed double-submit CSRF tokens", () => {
  it("accepts a signed token only when cookie, header, and trusted origin agree", () => {
    const token = createCsrfToken();

    expect(isValidCsrfToken(token)).toBe(true);
    expect(() => assertCsrfRequest(env.WEB_ORIGIN, token, token)).not.toThrow();
  });

  it("binds authenticated CSRF tokens to the refresh session", () => {
    const refreshToken = "test-refresh-session-token";
    const token = createCsrfToken(refreshToken);

    expect(isValidCsrfToken(token, refreshToken)).toBe(true);
    expect(isValidCsrfToken(token)).toBe(false);
    expect(isValidCsrfToken(token, "another-refresh-session-token")).toBe(false);
    expect(() =>
      assertCsrfRequest(env.WEB_ORIGIN, token, token, "another-refresh-session-token"),
    ).toThrow();
  });

  it("rejects missing, forged, mismatched, expired, or untrusted-origin tokens", () => {
    const token = createCsrfToken();
    const expiredToken = createCsrfToken(undefined, 1);
    const [nonce, ...rest] = token.split(".");
    const forgedToken = `${nonce!.slice(1)}x.${rest.join(".")}`;

    expect(isValidCsrfToken(`${token}tampered`)).toBe(false);
    expect(isValidCsrfToken(forgedToken)).toBe(false);
    expect(isValidCsrfToken(expiredToken)).toBe(false);
    expect(() => assertCsrfRequest(env.WEB_ORIGIN, token, undefined)).toThrow();
    expect(() => assertCsrfRequest(undefined, token, token)).toThrow();
    expect(() => assertCsrfRequest(env.WEB_ORIGIN, token, `${token}mismatch`)).toThrow();
    expect(() => assertCsrfRequest("https://attacker.example", token, token)).toThrow();
  });
});
