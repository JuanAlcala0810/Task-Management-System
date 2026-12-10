import {
  createTaskRequestSchema,
  taskListQuerySchema,
  taskPrioritySchema,
  taskStatusSchema,
  updateTaskRequestSchema,
  type CreateTaskRequest,
  type TaskResponse,
  type UpdateTaskRequest,
} from "@task-management/contracts/task";
import { useEffect, useMemo, useState } from "react";
import type { z } from "zod";
import { Button } from "../../components/ui/Button.js";
import { ErrorState, LoadingState } from "../../components/ui/Feedback.js";
import {
  useCreateTask,
  useDeleteTask,
  useTaskList,
  useUpdateTask,
} from "./taskQueries.js";
import { TaskCard } from "./TaskCard.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { TaskFormDialog } from "./TaskFormDialog.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";

type Filters = z.input<typeof taskListQuerySchema>;

const defaultFilters: Filters = {
  page: "1",
  pageSize: "10",
  sortBy: "updatedAt",
  sortOrder: "desc",
};

const sortOptions = {
  "updatedAt:desc": { sortBy: "updatedAt", sortOrder: "desc" },
  "createdAt:desc": { sortBy: "createdAt", sortOrder: "desc" },
  "dueDate:asc": { sortBy: "dueDate", sortOrder: "asc" },
  "title:asc": { sortBy: "title", sortOrder: "asc" },
  "priority:desc": { sortBy: "priority", sortOrder: "desc" },
} satisfies Record<string, Pick<Filters, "sortBy" | "sortOrder">>;
const sortOptionEntries: Array<[string, Pick<Filters, "sortBy" | "sortOrder">]> = [
  ["updatedAt:desc", sortOptions["updatedAt:desc"]],
  ["createdAt:desc", sortOptions["createdAt:desc"]],
  ["dueDate:asc", sortOptions["dueDate:asc"]],
  ["title:asc", sortOptions["title:asc"]],
  ["priority:desc", sortOptions["priority:desc"]],
];
const sortOptionsByValue = new Map(sortOptionEntries);

function toUtcBoundary(date: string, endOfDay: boolean): string | undefined {
  if (!date) return undefined;
  const parsed = new Date(`${date}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function getLoadError(error: unknown): string {
  if (error instanceof ApiNetworkError) return error.message;
  if (error instanceof ApiError && error.status === 401) {
    return "Your session has expired. Sign in again to continue.";
  }
  return "We couldn’t load your tasks. Please try again.";
}

export function TasksPage() {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskResponse | undefined>();
  const [taskToDelete, setTaskToDelete] = useState<TaskResponse | null>(null);
  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();
  const deleteMutation = useDeleteTask();

  const dueFrom = toUtcBoundary(filters.dueFrom ?? "", false);
  const dueTo = toUtcBoundary(filters.dueTo ?? "", true);
  const isDateRangeInvalid = Boolean(dueFrom && dueTo && dueFrom > dueTo);
  const query = useMemo(
    () =>
      taskListQuerySchema.parse({
        ...filters,
        search: debouncedSearch || undefined,
        dueFrom: isDateRangeInvalid ? undefined : dueFrom,
        dueTo: isDateRangeInvalid ? undefined : dueTo,
      }),
    [debouncedSearch, dueFrom, dueTo, filters, isDateRangeInvalid],
  );
  const tasksQuery = useTaskList(query);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === "page" ? {} : { page: "1" }),
    }));
  }

  function clearFilters() {
    setFilters(defaultFilters);
    setSearchInput("");
    setDebouncedSearch("");
  }

  async function saveTask(
    values: CreateTaskRequest | UpdateTaskRequest,
    task?: TaskResponse,
  ) {
    if (task) {
      await updateMutation.mutateAsync({
        id: task.id,
        values: updateTaskRequestSchema.parse(values),
      });
    } else {
      await createMutation.mutateAsync(createTaskRequestSchema.parse(values));
    }
  }

  async function confirmDelete() {
    if (!taskToDelete) return;
    await deleteMutation.mutateAsync(taskToDelete.id);
    setTaskToDelete(null);
  }

  const data = tasksQuery.data;
  const hasActiveFilters = Boolean(
    searchInput || filters.status || filters.priority || filters.dueFrom || filters.dueTo,
  );

  return (
    <section className="page-section tasks-page">
      <header className="page-heading tasks-heading">
        <div>
          <p className="eyebrow">Your workspace</p>
          <h1>All tasks</h1>
          <p className="page-intro">
            Keep your priorities visible and your next step clear.
          </p>
        </div>
        <Button aria-label="New task" onClick={() => setCreateOpen(true)}>
          ＋ <span>New task</span>
        </Button>
      </header>

      <section className="filter-panel" aria-label="Filter and sort tasks">
        <div className="filter-search">
          <label className="visually-hidden" htmlFor="task-search">
            Search tasks
          </label>
          <input
            id="task-search"
            className="text-input"
            type="search"
            placeholder="Search tasks…"
            value={searchInput}
            onChange={(event) => {
              setSearchInput(event.currentTarget.value);
              setFilters((current) => ({ ...current, page: "1" }));
            }}
          />
        </div>
        <label className="filter-control">
          <span>Status</span>
          <select
            className="text-input"
            value={filters.status ?? ""}
            onChange={(event) =>
              updateFilter(
                "status",
                event.currentTarget.value
                  ? taskStatusSchema.parse(event.currentTarget.value)
                  : undefined,
              )
            }
          >
            <option value="">All statuses</option>
            <option value="TODO">To do</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="DONE">Completed</option>
          </select>
        </label>
        <label className="filter-control">
          <span>Priority</span>
          <select
            className="text-input"
            value={filters.priority ?? ""}
            onChange={(event) =>
              updateFilter(
                "priority",
                event.currentTarget.value
                  ? taskPrioritySchema.parse(event.currentTarget.value)
                  : undefined,
              )
            }
          >
            <option value="">All priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </label>
        <label className="filter-control">
          <span>Sort by</span>
          <select
            className="text-input"
            value={`${filters.sortBy}:${filters.sortOrder}`}
            onChange={(event) => {
              const selected = sortOptionsByValue.get(event.currentTarget.value);
              if (selected) {
                setFilters((current) => ({ ...current, page: "1", ...selected }));
              }
            }}
          >
            <option value="updatedAt:desc">Recently updated</option>
            <option value="createdAt:desc">Newest first</option>
            <option value="dueDate:asc">Due date</option>
            <option value="title:asc">Title A–Z</option>
            <option value="priority:desc">Priority</option>
          </select>
        </label>
        <label className="filter-control">
          <span>Due from</span>
          <input
            className="text-input"
            type="date"
            value={filters.dueFrom ?? ""}
            onChange={(event) =>
              updateFilter("dueFrom", event.currentTarget.value || undefined)
            }
          />
        </label>
        <label className="filter-control">
          <span>Due to</span>
          <input
            className="text-input"
            type="date"
            value={filters.dueTo ?? ""}
            onChange={(event) =>
              updateFilter("dueTo", event.currentTarget.value || undefined)
            }
          />
        </label>
        {hasActiveFilters && (
          <Button className="clear-filters" variant="ghost" onClick={clearFilters}>
            Reset filters
          </Button>
        )}
      </section>

      {isDateRangeInvalid && (
        <p className="field-error filter-error" role="alert">
          The start date must be on or before the end date.
        </p>
      )}

      {tasksQuery.isPending ? (
        <LoadingState label="Loading your tasks…" />
      ) : tasksQuery.isError ? (
        <ErrorState
          message={getLoadError(tasksQuery.error)}
          action={
            <Button
              className="feedback-action"
              variant="secondary"
              onClick={() => void tasksQuery.refetch()}
            >
              Try again
            </Button>
          }
        />
      ) : data && data.items.length > 0 ? (
        <>
          <div className="task-list-meta">
            <span>
              {data.totalItems} {data.totalItems === 1 ? "task" : "tasks"}
            </span>
            <label>
              <span className="visually-hidden">Tasks per page</span>
              <select
                className="page-size-select"
                value={filters.pageSize}
                onChange={(event) => updateFilter("pageSize", event.currentTarget.value)}
              >
                <option value="10">10 per page</option>
                <option value="25">25 per page</option>
                <option value="50">50 per page</option>
              </select>
            </label>
          </div>
          <div className="task-list" aria-live="polite">
            {data.items.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onEdit={(selectedTask) => {
                  setEditingTask(selectedTask);
                  setCreateOpen(true);
                }}
                onDelete={(selectedTask) => {
                  deleteMutation.reset();
                  setTaskToDelete(selectedTask);
                }}
              />
            ))}
          </div>
          <nav className="pagination" aria-label="Task pages">
            <span>
              Page {data.page} of {Math.max(data.totalPages, 1)}
            </span>
            <div>
              <Button
                variant="secondary"
                disabled={data.page <= 1 || tasksQuery.isFetching}
                onClick={() => updateFilter("page", String(data.page - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={data.page >= data.totalPages || tasksQuery.isFetching}
                onClick={() => updateFilter("page", String(data.page + 1))}
              >
                Next
              </Button>
            </div>
          </nav>
        </>
      ) : hasActiveFilters ? (
        <div className="empty-state">
          <div className="empty-state-icon">⌕</div>
          <h2>No matching tasks</h2>
          <p>Try changing or clearing your filters to see more tasks.</p>
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-state-icon">✳</div>
          <h2>Your task list is ready</h2>
          <p>Create your first task and turn an idea into a clear next step.</p>
          <Button onClick={() => setCreateOpen(true)}>Create your first task</Button>
        </div>
      )}

      <TaskFormDialog
        open={createOpen}
        task={editingTask}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setEditingTask(undefined);
        }}
        onSave={saveTask}
      />
      <ConfirmDeleteDialog
        taskTitle={taskToDelete?.title ?? null}
        open={taskToDelete !== null}
        busy={deleteMutation.isPending}
        error={deleteMutation.error}
        onOpenChange={(open) => {
          if (!open) {
            setTaskToDelete(null);
            deleteMutation.reset();
          }
        }}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}
