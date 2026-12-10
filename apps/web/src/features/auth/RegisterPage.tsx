import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, ListChecks, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import {
  registerRequestSchema,
  type RegisterRequest,
} from "@task-management/contracts/auth";
import { z } from "zod";
import { Button } from "../../components/ui/Button.js";
import { FormField } from "../../components/ui/FormField.js";
import { InlineNotice } from "../../components/ui/Feedback.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";
import { useAuth } from "./AuthContext.js";

const registrationFormSchema = registerRequestSchema
  .extend({ confirmPassword: z.string() })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type RegisterFormInput = z.input<typeof registrationFormSchema>;
type RegisterFormOutput = z.output<typeof registrationFormSchema>;

function getRegistrationError(error: unknown): string {
  if (error instanceof ApiNetworkError) {
    return error.message;
  }
  if (error instanceof ApiError && error.status === 409) {
    return "An account with this email already exists.";
  }
  if (error instanceof ApiError && error.status === 429) {
    return "Too many registration attempts. Please wait a few minutes and try again.";
  }
  return "We couldn’t create your account. Please try again.";
}

export function RegisterPage() {
  const { register: createAccount, notice } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput, unknown, RegisterFormOutput>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: { email: "", password: "", confirmPassword: "" },
  });

  async function submit({ email, password }: RegisterFormOutput) {
    setServerError(null);
    const credentials: RegisterRequest = { email, password };
    try {
      await createAccount(credentials);
      navigate("/app", { replace: true });
    } catch (error) {
      setServerError(getRegistrationError(error));
    }
  }

  return (
    <main id="main-content" className="auth-page">
      <a className="skip-link" href="#auth-panel">
        Skip to registration
      </a>
      <section className="auth-story" aria-label="About TaskFlow">
        <Link className="brand brand-light" to="/" aria-label="TaskFlow home">
          <span className="brand-mark">
            <ListChecks aria-hidden="true" size={22} />
          </span>
          <span>TaskFlow</span>
        </Link>
        <div className="auth-story-copy">
          <span className="story-kicker">A fresh start for your work</span>
          <h1>Turn a busy list into a clear next step.</h1>
          <p>Make priorities visible and build momentum, one task at a time.</p>
        </div>
        <p className="auth-story-footer">Simple tools. Thoughtful progress.</p>
      </section>

      <section id="auth-panel" className="auth-panel" aria-labelledby="register-title">
        <div className="auth-form-wrap">
          <Link className="brand brand-mobile" to="/" aria-label="TaskFlow home">
            <span className="brand-mark">
              <ListChecks aria-hidden="true" size={20} />
            </span>
            <span>TaskFlow</span>
          </Link>
          <p className="eyebrow">Get started</p>
          <h2 id="register-title">Create your account</h2>
          <p className="auth-subtitle">Set up a focused space for your work.</p>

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
                  {...register("email")}
                />
              </span>
            </FormField>
            <FormField
              id="password"
              label="Password"
              hint="Use at least 12 characters."
              error={errors.password?.message}
            >
              <span className="input-with-icon">
                <LockKeyhole aria-hidden="true" size={18} />
                <input
                  autoComplete="new-password"
                  id="password"
                  type={showPassword ? "text" : "password"}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={`password-hint${errors.password ? " password-error" : ""}`}
                  {...register("password")}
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
            <FormField
              id="confirmPassword"
              label="Confirm password"
              error={errors.confirmPassword?.message}
            >
              <span className="input-with-icon">
                <LockKeyhole aria-hidden="true" size={18} />
                <input
                  autoComplete="new-password"
                  id="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword ? "confirmPassword-error" : undefined
                  }
                  {...register("confirmPassword")}
                />
              </span>
            </FormField>
            <Button className="auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating account…" : "Create account"}
            </Button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
        <p className="auth-legal">Your work stays yours. Your account is protected.</p>
      </section>
    </main>
  );
}
