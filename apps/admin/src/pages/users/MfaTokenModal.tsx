import React from 'react';
import { Modal, CopyButton, Button } from '../../components/common/index.js';

export interface MfaTokenModalProps {
  isOpen: boolean;
  token: string;
  targetName: string;
  onClose: () => void;
}

export function MfaTokenModal({
  isOpen,
  token,
  targetName,
  onClose,
}: MfaTokenModalProps): React.JSX.Element | null {
  if (!isOpen || !token) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="One-Time Enrollment Token"
      description={`MFA has been reset for ${targetName}.`}
      id="mfa-token-modal"
    >
      <div className="space-y-4">
        <p className="text-sm text-slate">
          {`Give this token to ${targetName} through a secure channel. It expires in 1 hour and cannot be shown again. They enroll at the sign-in page's enrollment link with their email, password and this token.`}
        </p>

        <div className="flex items-center gap-2 rounded-[var(--radius-btn)] border border-border bg-sand/30 p-3">
          <code className="flex-1 font-mono text-sm font-semibold tracking-wider text-ink select-all break-all">
            {token}
          </code>
          <CopyButton text={token} label="Copy token" copiedLabel="Copied" />
        </div>

        <div className="flex justify-end pt-3 border-t border-border">
          <Button variant="primary" onClick={onClose}>
            I have copied the token
          </Button>
        </div>
      </div>
    </Modal>
  );
}
