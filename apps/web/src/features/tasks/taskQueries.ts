import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  taskListQuerySchema,
  type TaskId,
  type TaskListQuery,
} from "@task-management/contracts";
import { useAuth } from "../auth/AuthContext.js";
import { getSessionSnapshot } from "../auth/session.js";
import { createTask, deleteTask, getTask, listTasks, updateTask } from "./tasks.api.js";

export const taskKeys = {
  all: (userId: string) => ["tasks", userId] as const,
  list: (userId: string, query: TaskListQuery) =>
    ["tasks", userId, "list", query] as const,
  detail: (userId: string, taskId: TaskId) =>
    ["tasks", userId, "detail", taskId] as const,
  dashboard: (userId: string) => ["dashboard-counts", userId] as const,
  recent: (userId: string) => ["dashboard-recent", userId] as const,
};

const oneItemQuery = taskListQuerySchema.parse({ page: "1", pageSize: "1" });

export function useTaskList(query: TaskListQuery) {
  const { user } = useAuth();

  return useQuery({
    queryKey: taskKeys.list(user?.id ?? "signed-out", query),
    queryFn: ({ signal }) => listTasks(query, signal),
    enabled: user !== null,
  });
}

export function useTaskDetail(taskId: TaskId) {
  const { user } = useAuth();

  return useQuery({
    queryKey: taskKeys.detail(user?.id ?? "signed-out", taskId),
    queryFn: ({ signal }) => getTask(taskId, signal),
    enabled: user !== null,
  });
}

export function useDashboardCounts() {
  const { user } = useAuth();

  return useQuery({
    queryKey: taskKeys.dashboard(user?.id ?? "signed-out"),
    enabled: user !== null,
    queryFn: async ({ signal }) => {
      const [all, todo, inProgress, done] = await Promise.all([
        listTasks(oneItemQuery, signal),
        listTasks({ ...oneItemQuery, status: "TODO" }, signal),
        listTasks({ ...oneItemQuery, status: "IN_PROGRESS" }, signal),
        listTasks({ ...oneItemQuery, status: "DONE" }, signal),
      ]);

      return {
        total: all.totalItems,
        todo: todo.totalItems,
        inProgress: inProgress.totalItems,
        done: done.totalItems,
      };
    },
  });
}

export function useRecentTasks() {
  const { user } = useAuth();
  const query = taskListQuerySchema.parse({
    page: "1",
    pageSize: "5",
    sortBy: "updatedAt",
    sortOrder: "desc",
  });

  return useQuery({
    queryKey: taskKeys.recent(user?.id ?? "signed-out"),
    queryFn: ({ signal }) => listTasks(query, signal),
    enabled: user !== null,
  });
}

function useInvalidateTaskQueries() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const invalidate = async () => {
    if (!user || getSessionSnapshot().user?.id !== user.id) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: taskKeys.all(user.id) }),
      queryClient.invalidateQueries({ queryKey: taskKeys.dashboard(user.id) }),
      queryClient.invalidateQueries({ queryKey: taskKeys.recent(user.id) }),
    ]);
  };
  return invalidate;
}

export function useCreateTask() {
  const invalidate = useInvalidateTaskQueries();
  return useMutation({
    mutationFn: createTask,
    onSuccess: invalidate,
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTaskQueries();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: ({
      id,
      values,
    }: {
      id: TaskId;
      values: Parameters<typeof updateTask>[1];
    }) => updateTask(id, values),
    onSuccess: async (task) => {
      if (user && getSessionSnapshot().user?.id === user.id) {
        queryClient.setQueryData(taskKeys.detail(user.id, task.id), task);
      }
      await invalidate();
    },
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidateTaskQueries();
  return useMutation({
    mutationFn: deleteTask,
    onSuccess: invalidate,
  });
}
