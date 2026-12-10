import { createContext, useContext } from "react";
import type {
  LoginRequest,
  PublicUserResponse,
  RegisterRequest,
} from "@task-management/contracts";
import type { AuthenticationStatus } from "./session.js";

export interface AuthContextValue {
  status: AuthenticationStatus;
  user: PublicUserResponse | null;
  notice: string | null;
  login: (credentials: LoginRequest) => Promise<void>;
  register: (credentials: RegisterRequest) => Promise<void>;
  logout: () => Promise<boolean>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return context;
}
