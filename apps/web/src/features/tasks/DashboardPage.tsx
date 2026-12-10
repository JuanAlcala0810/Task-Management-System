import {
  createTaskRequestSchema,
  updateTaskRequestSchema,
  type CreateTaskRequest,
  type TaskResponse,
  type UpdateTaskRequest,
} from "@task-management/contracts/task";
import { ArrowRight, CheckCheck, CircleDashed, Clock3, ListTodo } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button.js";
import { ErrorState, LoadingState } from "../../components/ui/Feedback.js";
import { useAuth } from "../auth/AuthContext.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { TaskCard } from "./TaskCard.js";
import { TaskFormDialog } from "./TaskFormDialog.js";
import {
  useCreateTask,
  useDashboardCounts,
  useDeleteTask,
  useRecentTasks,
  useUpdateTask,
} from "./taskQueries.js";

function firstName(email: string): string {
  const localPart = email.split("@")[0] ?? "";
  const name = localPart.split(/[._-]/)[0] ?? localPart;
  return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : "there";
}

function getLoadError(error: unknown): string {
  if (error instanceof ApiNetworkError) return error.message;
  if (error instanceof ApiError && error.status === 401) {
    return "Your session has expired. Sign in again to continue.";
  }
  return "We couldn’t load your tasks. Please try again.";
}

export function DashboardPage() {
  const { user } = useAuth();
  const countsQuery = useDashboardCounts();
  const recentQuery = useRecentTasks();
  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();
  const deleteMutation = useDeleteTask();
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskResponse | undefined>();
  const [taskToDelete, setTaskToDelete] = useState<TaskResponse | null>(null);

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

  const counts = countsQuery.data;
  const greetingName = user ? firstName(user.email) : "there";

  return (
    <section className="page-section dashboard-page">
      <header className="dashboard-welcome">
        <div>
          <p className="eyebrow">Your overview</p>
          <h1>Good to see you, {greetingName}.</h1>
          <p>One clear next step can make a big difference. Let’s make it count.</p>
        </div>
        <Button aria-label="New task" onClick={() => setFormOpen(true)}>
          ＋ <span>New task</span>
        </Button>
      </header>

      <section className="stats-grid" aria-label="Task overview">
        <article className="stat-card stat-card-primary">
          <span className="stat-icon">
            <ListTodo size={20} aria-hidden="true" />
          </span>
          <p>Total tasks</p>
          {countsQuery.isPending ? (
            <span className="stat-value stat-loading">—</span>
          ) : (
            <strong className="stat-value">{counts?.total ?? "—"}</strong>
          )}
          <span className="stat-caption">Across your workspace</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-todo">
            <CircleDashed size={20} aria-hidden="true" />
          </span>
          <p>To do</p>
          <strong className="stat-value">
            {countsQuery.isPending ? "—" : (counts?.todo ?? "—")}
          </strong>
          <span className="stat-caption">Ready for a first step</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-progress">
            <Clock3 size={20} aria-hidden="true" />
          </span>
          <p>In progress</p>
          <strong className="stat-value">
            {countsQuery.isPending ? "—" : (counts?.inProgress ?? "—")}
          </strong>
          <span className="stat-caption">Moving forward</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon stat-icon-done">
            <CheckCheck size={20} aria-hidden="true" />
          </span>
          <p>Completed</p>
          <strong className="stat-value">
            {countsQuery.isPending ? "—" : (counts?.done ?? "—")}
          </strong>
          <span className="stat-caption">Progress worth celebrating</span>
        </article>
      </section>

      {countsQuery.isError && (
        <ErrorState
          title="Task totals are unavailable"
          message={getLoadError(countsQuery.error)}
          action={
            <Button
              className="feedback-action"
              variant="secondary"
              onClick={() => void countsQuery.refetch()}
            >
              Try again
            </Button>
          }
        />
      )}

      <section className="recent-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Stay in the flow</p>
            <h2>Recently updated</h2>
          </div>
          <Link className="text-link" to="/app/tasks">
            View all tasks <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        {recentQuery.isPending ? (
          <LoadingState label="Loading recent tasks…" />
        ) : recentQuery.isError ? (
          <ErrorState
            message={getLoadError(recentQuery.error)}
            action={
              <Button
                className="feedback-action"
                variant="secondary"
                onClick={() => void recentQuery.refetch()}
              >
                Try again
              </Button>
            }
          />
        ) : recentQuery.data.items.length > 0 ? (
          <div className="task-list task-list-recent">
            {recentQuery.data.items.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                compact
                onEdit={(selectedTask) => {
                  setEditingTask(selectedTask);
                  setFormOpen(true);
                }}
                onDelete={(selectedTask) => {
                  deleteMutation.reset();
                  setTaskToDelete(selectedTask);
                }}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state dashboard-empty">
            <div className="empty-state-icon">✳</div>
            <h2>A little space for what’s next</h2>
            <p>Your tasks will show up here once you create one.</p>
            <Button variant="secondary" onClick={() => setFormOpen(true)}>
              Create a task
            </Button>
          </div>
        )}
      </section>

      <TaskFormDialog
        open={formOpen}
        task={editingTask}
        onOpenChange={(open) => {
          setFormOpen(open);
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
