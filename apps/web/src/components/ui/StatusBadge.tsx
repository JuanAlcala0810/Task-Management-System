import type { TaskPriority, TaskStatus } from "@task-management/contracts";

const statusLabels: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Completed",
};

const priorityLabels: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`badge badge-status badge-${status.toLowerCase()}`}>
      {statusLabels[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span className={`badge badge-priority badge-${priority.toLowerCase()}`}>
      {priorityLabels[priority]}
    </span>
  );
}
