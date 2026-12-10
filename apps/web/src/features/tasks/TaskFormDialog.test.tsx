import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TaskResponse } from "@task-management/contracts";
import { describe, expect, it, vi } from "vitest";
import { ApiNetworkError } from "../../lib/api/transport.js";
import { TaskFormDialog } from "./TaskFormDialog.js";

const existingTask: TaskResponse = {
  id: "0fb1849a-bd44-46fc-9745-d1d23c7f5bd1",
  title: "Prepare release notes",
  description: null,
  status: "TODO",
  priority: "MEDIUM",
  dueDate: "2026-12-18T16:30:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("TaskFormDialog", () => {
  it("creates a task and closes after a successful save", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(<TaskFormDialog open onOpenChange={onOpenChange} onSave={onSave} />);

    await user.type(screen.getByLabelText("Title"), "Prepare release notes");
    await user.type(
      screen.getByLabelText("Description"),
      "Summarize the shipped changes.",
    );
    await user.selectOptions(screen.getByLabelText("Status"), "IN_PROGRESS");
    await user.selectOptions(screen.getByLabelText("Priority"), "HIGH");
    await user.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Prepare release notes",
          description: "Summarize the shipped changes.",
          status: "IN_PROGRESS",
          priority: "HIGH",
        }),
      );
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows a recoverable message when the save request cannot reach the API", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockRejectedValue(new ApiNetworkError());
    render(<TaskFormDialog open onOpenChange={vi.fn()} onSave={onSave} />);

    await user.type(screen.getByLabelText("Title"), "Prepare release notes");
    await user.click(screen.getByRole("button", { name: "Create task" }));

    expect(await screen.findByText(/Unable to reach TaskFlow/)).toBeInTheDocument();
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("saves a selected due date as an ISO timestamp", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<TaskFormDialog open onOpenChange={vi.fn()} onSave={onSave} />);

    await user.type(screen.getByLabelText("Title"), "Prepare release notes");
    fireEvent.change(screen.getByLabelText("Due date and time"), {
      target: { value: "2026-12-18T16:30" },
    });
    await user.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          dueDate: new Date("2026-12-18T16:30").toISOString(),
        }),
      );
    });
  });

  it("clears an existing due date when an edited task is saved", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <TaskFormDialog open onOpenChange={vi.fn()} onSave={onSave} task={existingTask} />,
    );

    await user.clear(screen.getByLabelText("Due date and time"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ dueDate: null }),
        existingTask,
      );
    });
  });

  it("announces title validation errors and does not send an empty task", async () => {
    const onSave = vi.fn();
    render(<TaskFormDialog open onOpenChange={vi.fn()} onSave={onSave} />);

    fireEvent.click(screen.getByRole("button", { name: "Create task" }));

    expect(await screen.findByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
    expect(onSave).not.toHaveBeenCalled();
  });
});
