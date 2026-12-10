import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { LoginRequest, RegisterRequest } from "@task-management/contracts";
import {
  getSessionSnapshot,
  initializeSession,
  loginSession,
  logoutSession,
  registerSession,
  subscribeToSession,
} from "./session.js";
import { AuthContext, type AuthContextValue } from "./AuthContext.js";

async function clearTaskQueryCache(): Promise<void> {
  const { queryClient } = await import("../../lib/query/queryClient.js");
  await queryClient.cancelQueries();
  queryClient.clear();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeToSession,
    getSessionSnapshot,
    getSessionSnapshot,
  );
  const previousUserId = useRef<string | null>(null);

  useEffect(() => {
    void initializeSession();
  }, []);

  useEffect(() => {
    const userId = snapshot.user?.id ?? null;
    if (previousUserId.current !== null && previousUserId.current !== userId) {
      void clearTaskQueryCache();
    }
    previousUserId.current = userId;
  }, [snapshot.user?.id]);

  const login = useCallback(async (credentials: LoginRequest) => {
    const previousId = getSessionSnapshot().user?.id;
    const user = await loginSession(credentials);
    if (previousId && previousId !== user.id) {
      await clearTaskQueryCache();
    }
  }, []);

  const register = useCallback(async (credentials: RegisterRequest) => {
    const previousId = getSessionSnapshot().user?.id;
    const user = await registerSession(credentials);
    if (previousId && previousId !== user.id) {
      await clearTaskQueryCache();
    }
  }, []);

  const logout = useCallback(async () => {
    await clearTaskQueryCache();
    return logoutSession();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: snapshot.status,
      user: snapshot.user,
      notice: snapshot.notice,
      login,
      register,
      logout,
    }),
    [login, logout, register, snapshot],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
