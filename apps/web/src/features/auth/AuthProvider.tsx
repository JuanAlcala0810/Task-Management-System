import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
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
      void queryClient.cancelQueries();
      queryClient.clear();
    }
    previousUserId.current = userId;
  }, [queryClient, snapshot.user?.id]);

  const login = useCallback(
    async (credentials: LoginRequest) => {
      const previousId = getSessionSnapshot().user?.id;
      const user = await loginSession(credentials);
      if (previousId && previousId !== user.id) {
        queryClient.clear();
      }
    },
    [queryClient],
  );

  const register = useCallback(
    async (credentials: RegisterRequest) => {
      const previousId = getSessionSnapshot().user?.id;
      const user = await registerSession(credentials);
      if (previousId && previousId !== user.id) {
        queryClient.clear();
      }
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    return logoutSession();
  }, [queryClient]);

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
