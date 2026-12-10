import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, ListChecks, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { loginRequestSchema, type LoginRequest } from "@task-management/contracts/auth";
import { Button } from "../../components/ui/Button.js";
import { FormField } from "../../components/ui/FormField.js";
import { InlineNotice } from "../../components/ui/Feedback.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";
import { useAuth } from "./AuthContext.js";
import type { z } from "zod";

type LoginFormInput = z.input<typeof loginRequestSchema>;
type LoginFormOutput = z.output<typeof loginRequestSchema>;

function getLoginError(error: unknown): string {
  if (error instanceof ApiNetworkError) {
    return error.message;
  }
  if (error instanceof ApiError && error.status === 401) {
    return "The email or password is incorrect.";
  }
  if (error instanceof ApiError && error.status === 429) {
    return "Too many sign-in attempts. Please wait a few minutes and try again.";
  }
  return "We couldn’t sign you in. Please try again.";
}

export function LoginPage() {
  const { login, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register: registerField,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormInput, unknown, LoginFormOutput>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: "", password: "" },
  });
  const requestedPath = (
    location.state as { from?: { pathname?: string; search?: string } } | null
  )?.from;

  async function submit(credentials: LoginRequest) {
    setServerError(null);
    try {
      await login(credentials);
      navigate(
        requestedPath?.pathname
          ? `${requestedPath.pathname}${requestedPath.search ?? ""}`
          : "/app",
        { replace: true },
      );
    } catch (error) {
      setServerError(getLoginError(error));
    }
  }

  return (
    <main id="main-content" className="auth-page">
      <a className="skip-link" href="#auth-panel">
        Skip to sign in
      </a>
      <section className="auth-story" aria-label="About TaskFlow">
        <Link className="brand brand-light" to="/" aria-label="TaskFlow home">
          <span className="brand-mark">
            <ListChecks aria-hidden="true" size={22} />
          </span>
          <span>TaskFlow</span>
        </Link>
        <div className="auth-story-copy">
          <span className="story-kicker">Make room for meaningful work</span>
          <h1>One clear place to move work forward.</h1>
          <p>Plan your day, keep priorities visible, and finish with confidence.</p>
        </div>
        <p className="auth-story-footer">A calmer way to get things done.</p>
      </section>

      <section id="auth-panel" className="auth-panel" aria-labelledby="login-title">
        <div className="auth-form-wrap">
          <Link className="brand brand-mobile" to="/" aria-label="TaskFlow home">
            <span className="brand-mark">
              <ListChecks aria-hidden="true" size={20} />
            </span>
            <span>TaskFlow</span>
          </Link>
          <p className="eyebrow">Welcome back</p>
          <h2 id="login-title">Sign in to your workspace</h2>
          <p className="auth-subtitle">Pick up where you left off.</p>

          {notice && <InlineNotice>{notice}</InlineNotice>}
          {serverError && <InlineNotice tone="error">{serverError}</InlineNotice>}

          <form className="auth-form" onSubmit={handleSubmit(submit)} noValidate>
            <FormField id="email" label="Email address" error={errors.email?.message}>
              <span className="input-with-icon">
                <Mail aria-hidden="true" size={18} />
                <input
                  autoComplete="email"
                  id="email"
                  inputMode="email"
                  type="email"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "email-error" : undefined}
                  {...registerField("email")}
                />
              </span>
            </FormField>
            <FormField id="password" label="Password" error={errors.password?.message}>
              <span className="input-with-icon">
                <LockKeyhole aria-hidden="true" size={18} />
                <input
                  autoComplete="current-password"
                  id="password"
                  type={showPassword ? "text" : "password"}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  {...registerField("password")}
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" size={18} />
                  ) : (
                    <Eye aria-hidden="true" size={18} />
                  )}
                </button>
              </span>
            </FormField>
            <Button className="auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <p className="auth-switch">
            New to TaskFlow? <Link to="/register">Create an account</Link>
          </p>
        </div>
        <p className="auth-legal">Your work stays yours. Sign in securely to continue.</p>
      </section>
    </main>
  );
}
