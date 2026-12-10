import {
  taskIdSchema,
  updateTaskRequestSchema,
  type CreateTaskRequest,
  type TaskResponse,
  type UpdateTaskRequest,
} from "@task-management/contracts/task";
import { ArrowLeft, CalendarDays, Clock3, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Button } from "../../components/ui/Button.js";
import { ErrorState, LoadingState } from "../../components/ui/Feedback.js";
import { PriorityBadge, StatusBadge } from "../../components/ui/StatusBadge.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { TaskFormDialog } from "./TaskFormDialog.js";
import { useDeleteTask, useTaskDetail, useUpdateTask } from "./taskQueries.js";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(value));
}

function getLoadError(error: unknown): string {
  if (error instanceof ApiNetworkError) return error.message;
  if (error instanceof ApiError && error.status === 401) {
    return "Your session has expired. Sign in again to continue.";
  }
  if (error instanceof ApiError && error.status === 404) {
    return "This task may have been deleted or is no longer available.";
  }
  return "We couldn’t load this task. Please try again.";
}

export function TaskDetailPage() {
  const { taskId: rawTaskId } = useParams();
  const parsedTaskId = taskIdSchema.safeParse(rawTaskId);
  if (!parsedTaskId.success) return <Navigate to="/app/tasks" replace />;
  return <TaskDetail taskId={parsedTaskId.data} />;
}

function TaskDetail({ taskId }: { taskId: TaskResponse["id"] }) {
  const navigate = useNavigate();
  const taskQuery = useTaskDetail(taskId);
  const updateMutation = useUpdateTask();
  const deleteMutation = useDeleteTask();
  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  async function saveTask(
    values: CreateTaskRequest | UpdateTaskRequest,
    task?: TaskResponse,
  ) {
    if (!task) return;
    await updateMutation.mutateAsync({
      id: task.id,
      values: updateTaskRequestSchema.parse(values),
    });
  }

  async function confirmDelete() {
    await deleteMutation.mutateAsync(taskId);
    navigate("/app/tasks", { replace: true });
  }

  if (taskQuery.isPending) return <LoadingState label="Loading task…" />;
  if (taskQuery.isError) {
    return (
      <section className="page-section">
        <ErrorState
          title={
            taskQuery.error instanceof ApiError && taskQuery.error.status === 404
              ? "Task not found"
              : undefined
          }
          message={getLoadError(taskQuery.error)}
          action={
            <Link className="button button-secondary feedback-action" to="/app/tasks">
              <ArrowLeft size={16} aria-hidden="true" /> Back to tasks
            </Link>
          }
        />
      </section>
    );
  }

  const task = taskQuery.data;
  return (
    <section className="page-section task-detail-page">
      <Link className="back-link" to="/app/tasks">
        <ArrowLeft size={17} aria-hidden="true" /> All tasks
      </Link>
      <article className="task-detail-card">
        <header className="task-detail-header">
          <div className="task-card-badges">
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
          </div>
          <div className="task-detail-actions">
            <Button variant="secondary" onClick={() => setFormOpen(true)}>
              <Pencil size={16} aria-hidden="true" /> Edit
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                deleteMutation.reset();
                setDeleteOpen(true);
              }}
            >
              <Trash2 size={16} aria-hidden="true" /> Delete
            </Button>
          </div>
        </header>
        <h1>{task.title}</h1>
        {task.description ? (
          <p className="task-detail-description">{task.description}</p>
        ) : (
          <p className="task-detail-description task-detail-muted">
            No description provided.
          </p>
        )}
        <dl className="task-metadata">
          <div>
            <dt>
              <CalendarDays size={16} aria-hidden="true" /> Due date
            </dt>
            <dd>{task.dueDate ? formatDate(task.dueDate) : "No due date"}</dd>
          </div>
          <div>
            <dt>
              <Clock3 size={16} aria-hidden="true" /> Created
            </dt>
            <dd>{formatDate(task.createdAt)}</dd>
          </div>
          <div>
            <dt>
              <Clock3 size={16} aria-hidden="true" /> Last updated
            </dt>
            <dd>{formatDate(task.updatedAt)}</dd>
          </div>
        </dl>
      </article>
      <TaskFormDialog
        open={formOpen}
        task={task}
        onOpenChange={setFormOpen}
        onSave={saveTask}
      />
      <ConfirmDeleteDialog
        taskTitle={task.title}
        open={deleteOpen}
        busy={deleteMutation.isPending}
        error={deleteMutation.error}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) deleteMutation.reset();
        }}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}
