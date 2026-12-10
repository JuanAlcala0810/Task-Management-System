import { CalendarDays, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { TaskResponse } from "@task-management/contracts";
import { Button } from "../../components/ui/Button.js";
import { StatusBadge } from "../../components/ui/StatusBadge.js";

const priorityLabels = {
  LOW: "Low priority",
  MEDIUM: "Medium priority",
  HIGH: "High priority",
} as const;

function formatDueDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function TaskCard({
  task,
  onEdit,
  onDelete,
  compact = false,
}: {
  task: TaskResponse;
  onEdit: (task: TaskResponse) => void;
  onDelete: (task: TaskResponse) => void;
  compact?: boolean;
}) {
  return (
    <article className={`task-card${compact ? " task-card-compact" : ""}`}>
      <div className="task-card-main">
        <div className="task-card-badges">
          <StatusBadge status={task.status} />
          <span className={`priority-label priority-${task.priority.toLowerCase()}`}>
            <span className="priority-dot" aria-hidden="true" />
            {priorityLabels[task.priority]}
          </span>
        </div>
        <Link className="task-card-title" to={`/app/tasks/${task.id}`}>
          {task.title}
        </Link>
        {task.description && <p className="task-card-description">{task.description}</p>}
        {task.dueDate && (
          <span className="task-due-date">
            <CalendarDays size={15} aria-hidden="true" />
            <span>Due {formatDueDate(task.dueDate)}</span>
          </span>
        )}
      </div>
      <div
        className="task-card-actions"
        role="group"
        aria-label={`Actions for ${task.title}`}
      >
        <Button
          variant="ghost"
          iconOnly
          className="button-small"
          aria-label={`Edit ${task.title}`}
          onClick={() => onEdit(task)}
        >
          <Pencil size={16} aria-hidden="true" />
        </Button>
        <Button
          variant="danger"
          iconOnly
          className="button-small"
          aria-label={`Delete ${task.title}`}
          onClick={() => onDelete(task)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
}
