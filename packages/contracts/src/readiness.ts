import { z } from "zod";

export const databaseReadinessResponseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ready"),
    database: z.literal("available"),
  }),
  z.object({
    status: z.literal("not_ready"),
    database: z.literal("unavailable"),
  }),
]);

export type DatabaseReadinessResponse = z.infer<typeof databaseReadinessResponseSchema>;
