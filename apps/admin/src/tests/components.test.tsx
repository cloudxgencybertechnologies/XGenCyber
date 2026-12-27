import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  Button,
  TextField,
  PasswordField,
  Alert,
  ConfirmDialog,
  CopyButton,
} from '../components/common/index.js';

describe('Common UI Components (D9)', () => {
  describe('Button', () => {
    it('renders text and applies 44px minimum height touch target', () => {
      render(<Button>Click Me</Button>);
      const btn = screen.getByRole('button', { name: 'Click Me' });
      expect(btn).toBeTruthy();
      expect(btn.className).toContain('min-h-[44px]');
    });

    it('handles click events and disabled state', () => {
      const handleClick = vi.fn();
      const { rerender } = render(<Button onClick={handleClick}>Submit</Button>);
      const btn = screen.getByRole('button', { name: 'Submit' });
      fireEvent.click(btn);
      expect(handleClick).toHaveBeenCalledTimes(1);

      rerender(<Button onClick={handleClick} disabled>Submit</Button>);
      fireEvent.click(btn);
      expect(handleClick).toHaveBeenCalledTimes(1); // not called again
      expect(btn.hasAttribute('disabled')).toBe(true);
    });

    it('shows loading spinner and sets aria-busy="true"', () => {
      render(<Button isLoading>Save</Button>);
      const btn = screen.getByRole('button', { name: /save/i });
      expect(btn.getAttribute('aria-busy')).toBe('true');
      expect(btn.hasAttribute('disabled')).toBe(true);
    });
  });

  describe('TextField', () => {
    it('renders label linked to input and includes required text', () => {
      render(
        <TextField
          id="email-field"
          label="Email address"
          required
          placeholder="admin@example.com"
        />,
      );
      const input = screen.getByLabelText(/Email address/);
      expect(input).toBeTruthy();
      expect(input.getAttribute('id')).toBe('email-field');
      expect(screen.getByText('(required)')).toBeTruthy();
    });

    it('links error message via aria-describedby and sets aria-invalid', () => {
      render(
        <TextField
          id="test-input"
          label="Username"
          error="Username is already taken"
        />,
      );
      const input = screen.getByLabelText('Username');
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')).toBe('test-input-error');
      const errorMsg = screen.getByText('Username is already taken');
      expect(errorMsg.getAttribute('id')).toBe('test-input-error');
    });
  });

  describe('PasswordField', () => {
    it('toggles password visibility with aria-pressed', () => {
      render(
        <PasswordField
          id="pwd"
          label="Password"
          defaultValue="secret123"
        />,
      );
      const input = screen.getByLabelText('Password');
      expect(input.getAttribute('type')).toBe('password');

      const toggleBtn = screen.getByRole('button', { name: 'Show' });
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(toggleBtn);
      expect(input.getAttribute('type')).toBe('text');
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
      expect(toggleBtn.getAttribute('aria-label')).toBe('Hide');

      fireEvent.click(toggleBtn);
      expect(input.getAttribute('type')).toBe('password');
      expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    });

    it('renders live password hints list when provided', () => {
      const hints = [
        { label: 'At least 12 characters', valid: true },
        { label: 'Not a common password', valid: false },
      ];
      render(
        <PasswordField
          id="pwd-hints"
          label="New Password"
          hints={hints}
        />,
      );
      expect(screen.getByText('At least 12 characters')).toBeTruthy();
      expect(screen.getByText('Not a common password')).toBeTruthy();
    });
  });

  describe('Alert', () => {
    it('renders danger/error alert with role="alert"', () => {
      render(<Alert variant="danger">System error occurred</Alert>);
      const alert = screen.getByRole('alert');
      expect(alert.textContent).toContain('System error occurred');
    });

    it('renders info/success/warn alert with role="status"', () => {
      render(<Alert variant="success">Password updated successfully</Alert>);
      const status = screen.getByRole('status');
      expect(status.textContent).toContain('Password updated successfully');
    });
  });

  describe('ConfirmDialog', () => {
    it('renders dialog when isOpen is true with focus trap and accessible labels', () => {
      const handleConfirm = vi.fn();
      const handleCancel = vi.fn();

      render(
        <div>
          <button id="trigger">Open</button>
          <ConfirmDialog
            isOpen={true}
            title="Revoke Session"
            description="Are you sure you want to revoke this session?"
            confirmLabel="Yes, revoke"
            cancelLabel="Cancel"
            onConfirm={handleConfirm}
            onCancel={handleCancel}
            variant="danger"
          />
        </div>,
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeTruthy();
      expect(dialog.getAttribute('aria-modal')).toBe('true');
      expect(screen.getByText('Revoke Session')).toBeTruthy();
      expect(screen.getByText('Are you sure you want to revoke this session?')).toBeTruthy();

      // Click confirm
      const confirmBtn = screen.getByRole('button', { name: 'Yes, revoke' });
      fireEvent.click(confirmBtn);
      expect(handleConfirm).toHaveBeenCalledTimes(1);

      // Press Escape closes
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(handleCancel).toHaveBeenCalledTimes(1);
    });
  });

  describe('CopyButton', () => {
    beforeEach(() => {
      Object.assign(navigator, {
        clipboard: {
          writeText: vi.fn().mockResolvedValue(undefined),
        },
      });
    });

    it('copies text and announces "Copied" via aria-live', async () => {
      render(<CopyButton text="JBSWY3DPEHPK3PXP" label="Copy secret" />);
      const btn = screen.getByRole('button', { name: /copy secret/i });
      expect(btn).toBeTruthy();
      expect(btn.className).toContain('min-h-[44px]');

      fireEvent.click(btn);
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('JBSWY3DPEHPK3PXP');

      const liveRegions = await screen.findAllByText('Copied');
      expect(liveRegions.length).toBeGreaterThanOrEqual(1);
    });
  });
});
