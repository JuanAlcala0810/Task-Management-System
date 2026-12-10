import { getAccessToken, refreshAccessToken } from "../../features/auth/session.js";
import { ApiError, requestApi, type ApiRequestOptions } from "./transport.js";
import type { z } from "zod";

type ProtectedRequestOptions = Omit<ApiRequestOptions, "accessToken">;

export async function protectedRequest<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  options: ProtectedRequestOptions = {},
): Promise<T> {
  const firstToken = getAccessToken();
  if (!firstToken) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  try {
    return await requestApi(endpoint, schema, {
      ...options,
      accessToken: firstToken,
    });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || options.signal?.aborted) {
      throw error;
    }

    const refreshedToken = await refreshAccessToken(firstToken);
    if (options.signal?.aborted) {
      throw new DOMException("The request was aborted.", "AbortError");
    }

    return requestApi(endpoint, schema, {
      ...options,
      accessToken: refreshedToken,
    });
  }
}
