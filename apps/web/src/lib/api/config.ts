import { z } from "zod";

const apiBaseUrlSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => {
    if (value.startsWith("/")) {
      return !value.startsWith("//") && !/[\\?#]/.test(value);
    }

    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
      );
    } catch {
      return false;
    }
  }, "VITE_API_BASE_URL must be a relative API path or an HTTP(S) URL without credentials.");

export const apiBaseUrl = apiBaseUrlSchema
  .parse(import.meta.env.VITE_API_BASE_URL ?? "/api/v1")
  .replace(/\/+$/, "");

export function resolveApiUrl(endpoint: string): string {
  const baseUrl = apiBaseUrl.endsWith("/") ? apiBaseUrl : `${apiBaseUrl}/`;
  const base = apiBaseUrl.startsWith("/")
    ? new URL(baseUrl, window.location.origin)
    : new URL(baseUrl);
  return new URL(endpoint.replace(/^\/+/, ""), base).toString();
}
