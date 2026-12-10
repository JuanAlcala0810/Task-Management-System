import {
  createTaskRequestSchema,
  taskListResponseSchema,
  taskResponseSchema,
  updateTaskRequestSchema,
  type CreateTaskRequest,
  type TaskId,
  type TaskListQuery,
  type UpdateTaskRequest,
} from "@task-management/contracts/task";
import { z } from "zod";
import { protectedRequest } from "../../lib/api/client.js";

export function listTasks(query: TaskListQuery, signal?: AbortSignal) {
  const search = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
  });

  for (const key of ["search", "status", "priority", "dueFrom", "dueTo"] as const) {
    const value = query[key];
    if (value) {
      search.set(key, value);
    }
  }

  return protectedRequest(`/tasks?${search.toString()}`, taskListResponseSchema, {
    ...(signal ? { signal } : {}),
  });
}

export function getTask(id: TaskId, signal?: AbortSignal) {
  return protectedRequest(`/tasks/${id}`, taskResponseSchema, {
    ...(signal ? { signal } : {}),
  });
}

export function createTask(input: CreateTaskRequest) {
  const body = createTaskRequestSchema.parse(input);
  return protectedRequest("/tasks", taskResponseSchema, {
    method: "POST",
    body,
  });
}

export function updateTask(id: TaskId, input: UpdateTaskRequest) {
  const body = updateTaskRequestSchema.parse(input);
  return protectedRequest(`/tasks/${id}`, taskResponseSchema, {
    method: "PATCH",
    body,
  });
}

export function deleteTask(id: TaskId) {
  return protectedRequest(`/tasks/${id}`, z.void(), {
    method: "DELETE",
  });
}
