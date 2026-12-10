import { z } from "zod";
import type {
  AuthenticationResponse,
  PublicUserResponse,
} from "@task-management/contracts";
import {
  fetchAuthenticatedUser,
  loginWithPassword,
  logoutFromServer,
  refreshAuthentication,
  registerWithPassword,
} from "./auth.api.js";
import type { LoginRequest, RegisterRequest } from "@task-management/contracts";
import { ApiError } from "../../lib/api/transport.js";

export type AuthenticationStatus = "initializing" | "authenticated" | "unauthenticated";

export interface SessionSnapshot {
  status: AuthenticationStatus;
  user: PublicUserResponse | null;
  notice: string | null;
}

interface BroadcastAccessToken {
  accessToken: string;
  expiresAt: number;
  initiatedAt: number;
}

const sessionMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("logout"), occurredAt: z.number().finite() }),
  z.object({
    type: z.literal("session-token"),
    accessToken: z.string().min(1),
    expiresAt: z.number().finite(),
    initiatedAt: z.number().finite(),
  }),
]);

const sessionListeners = new Set<() => void>();
let snapshot: SessionSnapshot = {
  status: "initializing",
  user: null,
  notice: null,
};
let accessToken: string | null = null;
let accessTokenExpiresAt = 0;
let sessionCsrfToken: string | null = null;
let generation = 0;
let initializationFlight: Promise<void> | null = null;
let refreshFlight: Promise<string> | null = null;
let latestBroadcastToken: BroadcastAccessToken | null = null;
let lastLogoutAt = 0;

const sessionChannel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("taskflow-session")
    : null;

function notifyListeners(): void {
  for (const listener of sessionListeners) {
    listener();
  }
}

function setSnapshot(nextSnapshot: SessionSnapshot): void {
  snapshot = nextSnapshot;
  notifyListeners();
}

export function getSessionSnapshot(): SessionSnapshot {
  return snapshot;
}

export function subscribeToSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getCurrentCsrfToken(): string | null {
  return sessionCsrfToken;
}

function clearLocalSession(options: {
  broadcast: boolean;
  notice?: string | null;
  occurredAt?: number;
}): void {
  generation += 1;
  accessToken = null;
  accessTokenExpiresAt = 0;
  sessionCsrfToken = null;
  latestBroadcastToken = null;
  setSnapshot({
    status: "unauthenticated",
    user: null,
    notice: options.notice ?? null,
  });

  if (options.broadcast) {
    const occurredAt = options.occurredAt ?? Date.now();
    lastLogoutAt = Math.max(lastLogoutAt, occurredAt);
    sessionChannel?.postMessage({ type: "logout", occurredAt });
  }
}

function publishSession(
  user: PublicUserResponse,
  token: string,
  csrfToken: string,
  expiresAt: number,
  options: { broadcast: boolean; initiatedAt: number },
): void {
  accessToken = token;
  accessTokenExpiresAt = expiresAt;
  sessionCsrfToken = csrfToken;
  setSnapshot({ status: "authenticated", user, notice: null });

  if (options.broadcast) {
    latestBroadcastToken = {
      accessToken: token,
      expiresAt,
      initiatedAt: options.initiatedAt,
    };
    sessionChannel?.postMessage({
      type: "session-token",
      accessToken: token,
      expiresAt,
      initiatedAt: options.initiatedAt,
    });
  }
}

function publishAuthenticationResponse(
  response: AuthenticationResponse,
  initiatedAt = Date.now(),
): PublicUserResponse {
  publishSession(
    response.user,
    response.accessToken,
    response.csrfToken,
    Date.now() + response.expiresIn * 1000,
    { broadcast: true, initiatedAt },
  );
  return response.user;
}

async function useBroadcastToken(
  token: BroadcastAccessToken,
  expectedGeneration: number,
): Promise<string> {
  const user = await fetchAuthenticatedUser(token.accessToken);
  if (generation !== expectedGeneration || token.initiatedAt <= lastLogoutAt) {
    throw new Error("The session changed while authentication was being restored.");
  }

  publishSession(user, token.accessToken, "", token.expiresAt, {
    broadcast: false,
    initiatedAt: token.initiatedAt,
  });
  return token.accessToken;
}

function getUsableBroadcastToken(
  rejectedToken: string | null,
): BroadcastAccessToken | null {
  if (
    latestBroadcastToken &&
    latestBroadcastToken.accessToken !== rejectedToken &&
    latestBroadcastToken.expiresAt > Date.now() + 10_000 &&
    latestBroadcastToken.initiatedAt > lastLogoutAt
  ) {
    return latestBroadcastToken;
  }
  return null;
}

async function withSessionLock<T>(callback: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("taskflow-session-refresh", callback);
  }

  return callback();
}

export function refreshAccessToken(rejectedToken: string | null): Promise<string> {
  if (rejectedToken && snapshot.status !== "authenticated") {
    return Promise.reject(new Error("The current session has ended."));
  }

  if (refreshFlight) {
    return refreshFlight;
  }

  if (
    accessToken &&
    accessToken !== rejectedToken &&
    accessTokenExpiresAt > Date.now() + 10_000
  ) {
    return Promise.resolve(accessToken);
  }

  const expectedGeneration = generation;
  const initiatedAt = Date.now();
  const flight = withSessionLock(async () => {
    if (
      generation !== expectedGeneration ||
      (rejectedToken !== null && snapshot.status !== "authenticated")
    ) {
      throw new Error("The session changed before refresh could start.");
    }

    if (
      accessToken &&
      accessToken !== rejectedToken &&
      accessTokenExpiresAt > Date.now() + 10_000
    ) {
      return accessToken;
    }

    const sharedToken = getUsableBroadcastToken(rejectedToken);
    if (sharedToken) {
      return useBroadcastToken(sharedToken, expectedGeneration);
    }

    try {
      const response = await refreshAuthentication();
      if (generation !== expectedGeneration) {
        throw new Error("The session changed while refresh was in progress.");
      }

      const user = await fetchAuthenticatedUser(response.accessToken);
      if (generation !== expectedGeneration) {
        throw new Error("The session changed while the user was being loaded.");
      }

      publishSession(
        user,
        response.accessToken,
        response.csrfToken,
        Date.now() + response.expiresIn * 1000,
        { broadcast: true, initiatedAt },
      );
      return response.accessToken;
    } catch (error) {
      if (
        generation === expectedGeneration &&
        error instanceof ApiError &&
        error.status === 401
      ) {
        clearLocalSession({ broadcast: true });
      }
      throw error;
    }
  });

  refreshFlight = flight;
  void flight.then(
    () => {
      if (refreshFlight === flight) refreshFlight = null;
    },
    () => {
      if (refreshFlight === flight) refreshFlight = null;
    },
  );
  return flight;
}

export function initializeSession(): Promise<void> {
  if (initializationFlight) {
    return initializationFlight;
  }

  initializationFlight = refreshAccessToken(null)
    .then(() => undefined)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        clearLocalSession({ broadcast: false });
        return;
      }

      if (snapshot.status === "initializing") {
        clearLocalSession({
          broadcast: false,
          notice: "We could not restore your session. Please sign in again.",
        });
      }
    });

  return initializationFlight;
}

export async function registerSession(
  credentials: RegisterRequest,
): Promise<PublicUserResponse> {
  const initiatedAt = Date.now();
  return publishAuthenticationResponse(
    await registerWithPassword(credentials),
    initiatedAt,
  );
}

export async function loginSession(
  credentials: LoginRequest,
): Promise<PublicUserResponse> {
  const initiatedAt = Date.now();
  return publishAuthenticationResponse(await loginWithPassword(credentials), initiatedAt);
}

export async function logoutSession(): Promise<boolean> {
  const occurredAt = Date.now();
  clearLocalSession({ broadcast: true, occurredAt });

  try {
    await withSessionLock(() => logoutFromServer());
    return true;
  } catch {
    setSnapshot({
      status: "unauthenticated",
      user: null,
      notice:
        "You are signed out on this device, but the server could not confirm session revocation.",
    });
    return false;
  }
}

sessionChannel?.addEventListener("message", (event: MessageEvent<unknown>) => {
  const message = sessionMessageSchema.safeParse(event.data);
  if (!message.success) {
    return;
  }

  if (message.data.type === "logout") {
    lastLogoutAt = Math.max(lastLogoutAt, message.data.occurredAt);
    clearLocalSession({ broadcast: false, occurredAt: message.data.occurredAt });
    return;
  }

  const tokenMessage = message.data;
  if (tokenMessage.initiatedAt <= lastLogoutAt || tokenMessage.expiresAt <= Date.now()) {
    return;
  }

  latestBroadcastToken = tokenMessage;
  if (accessToken === tokenMessage.accessToken) {
    return;
  }

  const expectedGeneration = generation;
  void useBroadcastToken(tokenMessage, expectedGeneration).catch(() => undefined);
});
