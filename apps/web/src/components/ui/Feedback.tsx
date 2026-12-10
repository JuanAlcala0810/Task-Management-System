import { AlertCircle, CheckCircle2, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <LoaderCircle aria-hidden="true" className="spin" size={20} />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({
  title = "We couldn’t load this information",
  message,
  action,
}: {
  title?: string | undefined;
  message: string;
  action?: ReactNode;
}) {
  return (
    <section className="feedback-card feedback-error" role="alert">
      <AlertCircle aria-hidden="true" size={20} />
      <div>
        <h2>{title}</h2>
        <p>{message}</p>
        {action}
      </div>
    </section>
  );
}

export function InlineNotice({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "success" | "error";
}) {
  return (
    <div
      className={`inline-notice notice-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      {tone === "success" ? (
        <CheckCircle2 aria-hidden="true" size={18} />
      ) : (
        <AlertCircle aria-hidden="true" size={18} />
      )}
      <span>{children}</span>
    </div>
  );
}
