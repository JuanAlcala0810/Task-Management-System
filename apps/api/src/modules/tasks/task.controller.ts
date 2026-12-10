import type { RequestHandler } from "express";
import {
  createTaskRequestSchema,
  taskIdSchema,
  taskListQuerySchema,
  taskListResponseSchema,
  taskResponseSchema,
  updateTaskRequestSchema,
} from "@task-management/contracts";
import type { AuthenticatedLocals } from "../auth/auth.middleware.js";
import { ApiError } from "../../middleware/error-handler.js";
import {
  createTask as createTaskRecord,
  deleteTask as deleteTaskRecord,
  getTask as getTaskRecord,
  listTasks as listTaskRecords,
  updateTask as updateTaskRecord,
} from "./task.service.js";

function invalidRequest(): ApiError {
  return new ApiError(400, "INVALID_REQUEST", "Task request is invalid.");
}

function parseTaskId(value: unknown): string {
  const parsed = taskIdSchema.safeParse(value);
  if (!parsed.success) {
    throw invalidRequest();
  }

  return parsed.data;
}

export const createTask: RequestHandler<
  Record<string, never>,
  unknown,
  unknown,
  unknown,
  AuthenticatedLocals
> = async (request, response) => {
  const parsed = createTaskRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    throw invalidRequest();
  }

  const task = await createTaskRecord(response.locals.userId, parsed.data);
  response.status(201).json(
    taskResponseSchema.parse({
      ...task,
      dueDate: task.dueDate?.toISOString() ?? null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    }),
  );
};

export const listTasks: RequestHandler<
  Record<string, never>,
  unknown,
  unknown,
  unknown,
  AuthenticatedLocals
> = async (request, response) => {
  const parsed = taskListQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    throw invalidRequest();
  }

  const result = await listTaskRecords(response.locals.userId, parsed.data);
  response.status(200).json(
    taskListResponseSchema.parse({
      ...result,
      items: result.items.map((task) => ({
        ...task,
        dueDate: task.dueDate?.toISOString() ?? null,
        createdAt: task.createdAt.toISOString(),
        updatedAt: task.updatedAt.toISOString(),
      })),
    }),
  );
};

export const getTask: RequestHandler<
  { id: string },
  unknown,
  unknown,
  unknown,
  AuthenticatedLocals
> = async (request, response) => {
  const id = parseTaskId(request.params.id);
  const task = await getTaskRecord(response.locals.userId, id);

  response.status(200).json(
    taskResponseSchema.parse({
      ...task,
      dueDate: task.dueDate?.toISOString() ?? null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    }),
  );
};

export const updateTask: RequestHandler<
  { id: string },
  unknown,
  unknown,
  unknown,
  AuthenticatedLocals
> = async (request, response) => {
  const id = parseTaskId(request.params.id);
  const parsed = updateTaskRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    throw invalidRequest();
  }

  const task = await updateTaskRecord(response.locals.userId, id, parsed.data);
  response.status(200).json(
    taskResponseSchema.parse({
      ...task,
      dueDate: task.dueDate?.toISOString() ?? null,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    }),
  );
};

export const deleteTask: RequestHandler<
  { id: string },
  unknown,
  unknown,
  unknown,
  AuthenticatedLocals
> = async (request, response) => {
  const id = parseTaskId(request.params.id);
  await deleteTaskRecord(response.locals.userId, id);
  response.status(204).end();
};
