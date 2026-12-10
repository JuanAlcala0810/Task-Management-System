import { Button } from "../../components/ui/Button.js";
import { Dialog } from "../../components/ui/Dialog.js";
import { InlineNotice } from "../../components/ui/Feedback.js";
import { ApiError, ApiNetworkError } from "../../lib/api/transport.js";

export function ConfirmDeleteDialog({
  taskTitle,
  open,
  busy,
  error,
  onOpenChange,
  onConfirm,
}: {
  taskTitle: string | null;
  open: boolean;
  busy: boolean;
  error: unknown;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  let message: string | null = null;
  if (error instanceof ApiNetworkError) {
    message = error.message;
  } else if (error instanceof ApiError && error.status === 401) {
    message = "Your session has expired. Sign in again to continue.";
  } else if (error) {
    message = "We couldn’t delete this task. Please try again.";
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete task?"
      description={
        taskTitle
          ? `“${taskTitle}” will be permanently deleted. This action cannot be undone.`
          : "This task will be permanently deleted."
      }
    >
      <div className="confirm-dialog-content">
        {message && <InlineNotice tone="error">{message}</InlineNotice>}
        <div className="dialog-actions">
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Keep task
          </Button>
          <Button type="button" variant="danger" disabled={busy} onClick={onConfirm}>
            {busy ? "Deleting…" : "Delete task"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
