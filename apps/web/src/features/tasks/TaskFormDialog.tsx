import { zodResolver } from "@hookform/resolvers/zod";
import {
  createTaskRequestSchema,
  updateTaskRequestSchema,
  type CreateTaskRequest,
  type TaskResponse,
  type UpdateTaskRequest,
} from "@task-management/contracts/task";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "../../components/ui/Button.js";
import { Dialog } from "../../components/ui/Dialog.js";
import { FormField } from "../../components/ui/FormField.js";
import { InlineNotice } from "../../components/ui/Feedback.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";

type TaskFormInput = z.input<typeof createTaskRequestSchema>;
type TaskFormOutput = z.output<typeof createTaskRequestSchema>;

const blankTask: CreateTaskRequest = {
  title: "",
  description: "",
  status: "TODO",
  priority: "MEDIUM",
  dueDate: null,
};

function toLocalDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function toUtcIsoDateTime(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function getTaskFormError(error: unknown): string {
  if (error instanceof ApiNetworkError) return error.message;
  if (error instanceof ApiError && error.status === 401) {
    return "Your session has expired. Sign in again to continue.";
  }
  if (error instanceof ApiError && error.status === 400) {
    return "Please check the task details and try again.";
  }
  return "We couldn’t save this task. Please try again.";
}

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: TaskResponse | undefined;
  onSave: (
    values: CreateTaskRequest | UpdateTaskRequest,
    task?: TaskResponse,
  ) => Promise<void>;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormInput, unknown, TaskFormOutput>({
    resolver: zodResolver(createTaskRequestSchema),
    defaultValues: blankTask,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      task
        ? {
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            dueDate: task.dueDate,
          }
        : blankTask,
    );
  }, [open, reset, task]);

  async function submit(values: TaskFormOutput) {
    setServerError(null);
    const normalized = createTaskRequestSchema.parse({
      ...values,
      description: values.description?.trim() ? values.description : null,
      dueDate: values.dueDate || null,
    });

    try {
      if (task) {
        await onSave(updateTaskRequestSchema.parse(normalized), task);
      } else {
        await onSave(normalized);
      }
      onOpenChange(false);
    } catch (error) {
      setServerError(getTaskFormError(error));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setServerError(null);
        onOpenChange(nextOpen);
      }}
      title={task ? "Edit task" : "Create a task"}
      description={
        task
          ? "Update the details and keep your next step clear."
          : "Capture the next thing you want to move forward."
      }
      size="wide"
    >
      <form className="task-form" onSubmit={handleSubmit(submit)} noValidate>
        {serverError && <InlineNotice tone="error">{serverError}</InlineNotice>}
        <FormField id="task-title" label="Title" error={errors.title?.message}>
          <input
            id="task-title"
            className="text-input"
            maxLength={120}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? "task-title-error" : undefined}
            {...register("title")}
          />
        </FormField>
        <FormField
          id="task-description"
          label="Description"
          hint="Optional · up to 2,000 characters"
          error={errors.description?.message}
        >
          <textarea
            id="task-description"
            className="text-input textarea"
            maxLength={2000}
            rows={4}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={`task-description-hint${errors.description ? " task-description-error" : ""}`}
            {...register("description")}
          />
        </FormField>
        <div className="form-grid">
          <FormField id="task-status" label="Status">
            <select id="task-status" className="text-input" {...register("status")}>
              <option value="TODO">To do</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="DONE">Completed</option>
            </select>
          </FormField>
          <FormField id="task-priority" label="Priority">
            <select id="task-priority" className="text-input" {...register("priority")}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </FormField>
        </div>
        <FormField
          id="task-due-date"
          label="Due date and time"
          hint="Shown in your local timezone. Past dates are allowed."
          error={errors.dueDate?.message}
        >
          <Controller
            name="dueDate"
            control={control}
            render={({ field }) => (
              <input
                id="task-due-date"
                className="text-input"
                type="datetime-local"
                value={toLocalDateTime(field.value)}
                aria-invalid={Boolean(errors.dueDate)}
                aria-describedby={`task-due-date-hint${errors.dueDate ? " task-due-date-error" : ""}`}
                onChange={(event) =>
                  field.onChange(toUtcIsoDateTime(event.currentTarget.value))
                }
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
        </FormField>
        <div className="dialog-actions">
          <Button
            type="button"
            variant="secondary"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : task ? "Save changes" : "Create task"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
