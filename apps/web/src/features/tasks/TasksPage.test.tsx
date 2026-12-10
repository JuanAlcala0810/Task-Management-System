import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TaskListQuery, TaskResponse } from "@task-management/contracts";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api/transport.js";
import { listTasks } from "./tasks.api.js";
import { TasksPage } from "./TasksPage.js";

vi.mock("../auth/AuthContext.js", () => ({
  useAuth: () => ({
    status: "authenticated",
    user: {
      id: "c2d2e8bf-723a-4a75-8797-000000000001",
      email: "tasks@example.test",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    notice: null,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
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
  title: "Review roadmap",
  description: "Confirm the next quarter priorities.",
  status: "TODO",
  priority: "HIGH",
  dueDate: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

function makeResponse(query: TaskListQuery) {
  const noMatches = query.search === "no-match";
  return {
    items: noMatches ? [] : [task],
    page: query.page,
    pageSize: query.pageSize,
    totalItems: noMatches ? 0 : 25,
    totalPages: noMatches ? 0 : 3,
  };
}

function renderTasksPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TasksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TasksPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listTasks).mockImplementation(async (query) => {
      await new Promise((resolve) => window.setTimeout(resolve, 10));
      return makeResponse(query);
    });
  });

  it("applies debounced search, status filters, and server pagination", async () => {
    const user = userEvent.setup();
    renderTasksPage();
    await screen.findByRole("link", { name: "Review roadmap" });

    fireEvent.change(screen.getByRole("searchbox", { name: "Search tasks" }), {
      target: { value: "  roadmap  " },
    });
    await waitFor(() => {
      expect(
        vi.mocked(listTasks).mock.calls.some(([query]) => query.search === "roadmap"),
      ).toBe(true);
    });

    await user.selectOptions(screen.getByLabelText("Status"), "DONE");
    await waitFor(() => {
      expect(
        vi.mocked(listTasks).mock.calls.some(([query]) => query.status === "DONE"),
      ).toBe(true);
    });
    await screen.findByRole("link", { name: "Review roadmap" });

    const nextButton = screen.getByRole("button", { name: "Next" });
    await waitFor(() => expect(nextButton).toBeEnabled());
    await user.click(nextButton);
    await waitFor(() => {
      expect(vi.mocked(listTasks).mock.calls.some(([query]) => query.page === 2)).toBe(
        true,
      );
    });
  });

  it("applies priority and due-date filters with server-side sorting", async () => {
    const user = userEvent.setup();
    renderTasksPage();
    await screen.findByRole("link", { name: "Review roadmap" });

    await user.selectOptions(screen.getByLabelText("Priority"), "HIGH");
    await waitFor(() => {
      expect(
        vi.mocked(listTasks).mock.calls.some(([query]) => query.priority === "HIGH"),
      ).toBe(true);
    });

    fireEvent.change(screen.getByLabelText("Due from"), {
      target: { value: "2026-01-03" },
    });
    fireEvent.change(screen.getByLabelText("Due to"), {
      target: { value: "2026-01-10" },
    });
    await waitFor(() => {
      expect(
        vi
          .mocked(listTasks)
          .mock.calls.some(
            ([query]) =>
              query.priority === "HIGH" &&
              query.dueFrom !== undefined &&
              query.dueTo !== undefined,
          ),
      ).toBe(true);
    });

    await user.selectOptions(screen.getByLabelText("Sort by"), "title:asc");
    await waitFor(() => {
      expect(
        vi
          .mocked(listTasks)
          .mock.calls.some(
            ([query]) =>
              query.sortBy === "title" && query.sortOrder === "asc" && query.page === 1,
          ),
      ).toBe(true);
    });
  });

  it("shows a clear filtered-empty state when no tasks match", async () => {
    renderTasksPage();
    await screen.findByRole("link", { name: "Review roadmap" });

    fireEvent.change(screen.getByRole("searchbox", { name: "Search tasks" }), {
      target: { value: "no-match" },
    });

    expect(
      await screen.findByRole("heading", { name: "No matching tasks" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
  });

  it("exposes a retry action when the task API fails", async () => {
    vi.mocked(listTasks).mockRejectedValue(
      new ApiError(503, "UNAVAILABLE", "Unavailable"),
    );
    renderTasksPage();

    expect(
      await screen.findByText("We couldn’t load your tasks. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
