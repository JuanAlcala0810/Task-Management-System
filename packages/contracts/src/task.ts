import { z } from "zod";

export const taskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "DONE"]);
export const taskPrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export const taskIdSchema = z.string().uuid();

const taskTitleSchema = z.string().trim().min(1).max(120);
const taskDescriptionSchema = z.string().max(2000).nullable();
const taskDateSchema = z.string().datetime({ offset: true });

export const createTaskRequestSchema = z
  .object({
    title: taskTitleSchema,
    description: taskDescriptionSchema.optional(),
    status: taskStatusSchema.default("TODO"),
    priority: taskPrioritySchema.default("MEDIUM"),
    dueDate: taskDateSchema.nullable().optional(),
  })
  .strict();

export const updateTaskRequestSchema = z
  .object({
    title: taskTitleSchema.optional(),
    description: taskDescriptionSchema.optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: taskDateSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one task field must be provided.",
  });

const positiveIntegerQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .refine(Number.isSafeInteger);

const optionalDateQuerySchema = taskDateSchema.optional();

export const taskListQuerySchema = z
  .object({
    page: positiveIntegerQuerySchema.default(1),
    pageSize: positiveIntegerQuerySchema.default(20).refine((value) => value <= 100),
    search: z.string().trim().max(120).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueFrom: optionalDateQuerySchema,
    dueTo: optionalDateQuerySchema,
    sortBy: z
      .enum(["createdAt", "updatedAt", "dueDate", "title", "priority", "status"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict()
  .superRefine((query, context) => {
    if (
      query.dueFrom &&
      query.dueTo &&
      new Date(query.dueFrom).getTime() > new Date(query.dueTo).getTime()
    ) {
      context.addIssue({
        code: "custom",
        path: ["dueTo"],
        message: "dueTo must be on or after dueFrom.",
      });
    }

    if (!Number.isSafeInteger((query.page - 1) * query.pageSize)) {
      context.addIssue({
        code: "custom",
        path: ["page"],
        message: "The requested page offset is too large.",
      });
    } else if ((query.page - 1) * query.pageSize > 100_000) {
      context.addIssue({
        code: "custom",
        path: ["page"],
        message: "The requested page offset exceeds the maximum.",
      });
    }
  });

export const taskResponseSchema = z
  .object({
    id: taskIdSchema,
    title: taskTitleSchema,
    description: z.string().max(2000).nullable(),
    status: taskStatusSchema,
    priority: taskPrioritySchema,
    dueDate: z.string().datetime({ offset: true }).nullable(),
    createdAt: z.string().datetime({ offset: true }),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .strict();

export const taskListResponseSchema = z
  .object({
    items: z.array(taskResponseSchema),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive().max(100),
    totalItems: z.number().int().nonnegative(),
    totalPages: z.number().int().nonnegative(),
  })
  .strict();

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type TaskId = z.infer<typeof taskIdSchema>;
export type CreateTaskRequest = z.infer<typeof createTaskRequestSchema>;
export type UpdateTaskRequest = z.infer<typeof updateTaskRequestSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
export type TaskResponse = z.infer<typeof taskResponseSchema>;
export type TaskListResponse = z.infer<typeof taskListResponseSchema>;
