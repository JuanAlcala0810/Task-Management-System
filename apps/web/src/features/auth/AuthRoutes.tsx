import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.js";
import { LoadingState } from "../../components/ui/Feedback.js";

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "initializing") {
    return <LoadingState label="Restoring your session" />;
  }
  if (status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function GuestRoute() {
  const { status } = useAuth();

  if (status === "initializing") {
    return <LoadingState label="Checking your session" />;
  }
  if (status === "authenticated") {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}
