import React from 'react';
import { Button, Modal, ConfirmDialog } from '../../components/common/index.js';

export interface FormDialogsProps {
  showConflictDialog: boolean;
  setShowConflictDialog: (val: boolean) => void;
  showReloadConfirm: boolean;
  setShowReloadConfirm: (val: boolean) => void;
  showLeaveConfirm: boolean;
  setShowLeaveConfirm: (val: boolean) => void;
  isDirty: boolean;
  setIsDirty: (val: boolean) => void;
  onReloadLatest: () => Promise<void>;
  onNavigateLeave: () => void;
}

export function FormDialogs({
  showConflictDialog,
  setShowConflictDialog,
  showReloadConfirm,
  setShowReloadConfirm,
  showLeaveConfirm,
  setShowLeaveConfirm,
  isDirty,
  setIsDirty,
  onReloadLatest,
  onNavigateLeave,
}: FormDialogsProps): React.JSX.Element {
  return (
    <>
      <Modal
        id="conflict-dialog"
        title="Conflict: Document Modified"
        description="This service was changed by someone else while you were editing."
        isOpen={showConflictDialog}
        onClose={() => setShowConflictDialog(false)}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate">
            Another user or session saved a newer revision of this service. You can reload the latest
            data from the server (discarding your current edits) or keep editing your local draft.
          </p>
          <div className="flex items-center justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setShowConflictDialog(false)} className="min-h-[44px]">
              Keep editing
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => {
                setShowConflictDialog(false);
                if (isDirty) setShowReloadConfirm(true);
                else void onReloadLatest();
              }}
              className="min-h-[44px]"
            >
              Reload latest
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={showReloadConfirm}
        title="Discard Unsaved Changes?"
        description="You have unsaved changes. Reloading the latest version from the server will overwrite your unsaved edits."
        confirmLabel="Discard and Reload"
        cancelLabel="Keep Editing"
        variant="danger"
        onConfirm={() => {
          setShowReloadConfirm(false);
          void onReloadLatest();
        }}
        onCancel={() => setShowReloadConfirm(false)}
      />

      <ConfirmDialog
        isOpen={showLeaveConfirm}
        title="Discard Unsaved Changes?"
        description="You have unsaved changes. Are you sure you want to leave without saving?"
        confirmLabel="Discard and Leave"
        cancelLabel="Keep Editing"
        variant="danger"
        onConfirm={() => {
          setIsDirty(false);
          setShowLeaveConfirm(false);
          onNavigateLeave();
        }}
        onCancel={() => setShowLeaveConfirm(false)}
      />
    </>
  );
}
