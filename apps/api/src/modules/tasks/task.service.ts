import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../database/prisma.js";
import { ApiError } from "../../middleware/error-handler.js";
import type {
  CreateTaskRequest,
  TaskListQuery,
  UpdateTaskRequest,
} from "@task-management/contracts";

const taskSelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  dueDate: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TaskSelect;

function notFound(): ApiError {
  return new ApiError(404, "TASK_NOT_FOUND", "Task not found.");
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function createTaskWhere(ownerId: string, query: TaskListQuery): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = { ownerId };

  if (query.search) {
    const literalSearch = escapeLikePattern(query.search);
    where.OR = [
      { title: { contains: literalSearch, mode: "insensitive" } },
      { description: { contains: literalSearch, mode: "insensitive" } },
    ];
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.priority) {
    where.priority = query.priority;
  }

  if (query.dueFrom || query.dueTo) {
    where.dueDate = {
      ...(query.dueFrom ? { gte: new Date(query.dueFrom) } : {}),
      ...(query.dueTo ? { lte: new Date(query.dueTo) } : {}),
    };
  }

  return where;
}

function createTaskOrderBy(query: TaskListQuery): Prisma.TaskOrderByWithRelationInput[] {
  const direction = query.sortOrder;
  const selectedOrder: Prisma.TaskOrderByWithRelationInput =
    query.sortBy === "dueDate"
      ? { dueDate: { sort: direction, nulls: "last" } }
      : { [query.sortBy]: direction };

  return [selectedOrder, { id: "asc" }];
}

export async function createTask(ownerId: string, input: CreateTaskRequest) {
  return prisma.task.create({
    data: {
      ownerId,
      title: input.title,
      description: input.description ?? null,
      status: input.status,
      priority: input.priority,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
    },
    select: taskSelect,
  });
}

export async function listTasks(ownerId: string, query: TaskListQuery) {
  const where = createTaskWhere(ownerId, query);
  const [items, totalItems] = await Promise.all([
    prisma.task.findMany({
      where,
      orderBy: createTaskOrderBy(query),
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: taskSelect,
    }),
    prisma.task.count({ where }),
  ]);

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
    totalPages: Math.ceil(totalItems / query.pageSize),
  };
}

export async function getTask(ownerId: string, id: string) {
  const task = await prisma.task.findFirst({
    where: { id, ownerId },
    select: taskSelect,
  });

  if (!task) {
    throw notFound();
  }

  return task;
}

export async function updateTask(ownerId: string, id: string, input: UpdateTaskRequest) {
  const data: Prisma.TaskUpdateManyMutationInput = {};

  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.status !== undefined) data.status = input.status;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.dueDate !== undefined) {
    data.dueDate = input.dueDate === null ? null : new Date(input.dueDate);
  }

  const updatedTasks = await prisma.task.updateManyAndReturn({
    where: { id, ownerId },
    data,
    select: taskSelect,
  });
  const updatedTask = updatedTasks[0];

  if (!updatedTask) {
    throw notFound();
  }

  return updatedTask;
}

export async function deleteTask(ownerId: string, id: string): Promise<void> {
  const result = await prisma.task.deleteMany({ where: { id, ownerId } });

  if (result.count !== 1) {
    throw notFound();
  }
}
