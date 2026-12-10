import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  iconOnly?: boolean;
}

export function Button({
  variant = "primary",
  iconOnly = false,
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`button button-${variant}${iconOnly ? " button-icon" : ""} ${className}`.trim()}
      {...props}
    />
  );
}
