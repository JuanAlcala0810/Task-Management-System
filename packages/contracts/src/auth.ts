import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform((email) => email.toLowerCase());

export const registerRequestSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(12).max(128),
  })
  .strict();

export const loginRequestSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict();

export const publicUserResponseSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    createdAt: z.string().datetime(),
  })
  .strict();

export const authenticationResponseSchema = z
  .object({
    user: publicUserResponseSchema,
    accessToken: z.string().min(1),
    tokenType: z.literal("Bearer"),
    expiresIn: z.number().int().positive(),
    csrfToken: z.string().min(1),
  })
  .strict();

export const refreshResponseSchema = z
  .object({
    accessToken: z.string().min(1),
    tokenType: z.literal("Bearer"),
    expiresIn: z.number().int().positive(),
    csrfToken: z.string().min(1),
  })
  .strict();

export const csrfResponseSchema = z
  .object({
    csrfToken: z.string().min(1),
  })
  .strict();

export const logoutResponseSchema = z.void();

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type PublicUserResponse = z.infer<typeof publicUserResponseSchema>;
export type AuthenticationResponse = z.infer<typeof authenticationResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;
export type LogoutResponse = z.infer<typeof logoutResponseSchema>;
