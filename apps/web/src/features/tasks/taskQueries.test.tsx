import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { TaskListQuery, TaskResponse } from "@task-management/contracts";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { listTasks } from "./tasks.api.js";
import { useDashboardCounts } from "./taskQueries.js";

vi.mock("../auth/AuthContext.js", () => ({
  useAuth: () => ({
    user: {
      id: "c2d2e8bf-723a-4a75-8797-000000000001",
      email: "counts@example.test",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  }),
}));

vi.mock("./tasks.api.js", () => ({
  listTasks: vi.fn(),
  getTask: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));

const task: TaskResponse = {
  id: "0fb1849a-bd44-46fc-9745-d1d23c7f5bd1",
  title: "One visible row",
  description: null,
  status: "TODO",
  priority: "MEDIUM",
  dueDate: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("useDashboardCounts", () => {
  it("uses each server total rather than counting the one-row response page", async () => {
    vi.mocked(listTasks).mockImplementation(async (query: TaskListQuery) => ({
      items: [task],
      page: query.page,
      pageSize: query.pageSize,
      totalItems:
        query.status === "TODO"
          ? 14
          : query.status === "IN_PROGRESS"
            ? 5
            : query.status === "DONE"
              ? 9
              : 28,
      totalPages: 1,
    }));

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useDashboardCounts(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual({
      total: 28,
      todo: 14,
      inProgress: 5,
      done: 9,
    });
    expect(vi.mocked(listTasks)).toHaveBeenCalledTimes(4);
    for (const [query] of vi.mocked(listTasks).mock.calls) {
      expect(query.pageSize).toBe(1);
    }

    client.clear();
  });
});
