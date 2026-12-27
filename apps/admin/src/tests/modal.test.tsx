import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal } from '../components/common/Modal.js';

function TestModalHarness({ defaultOpen = true }: { defaultOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div>
      <button type="button" onClick={() => setIsOpen(true)}>
        Open Modal
      </button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Test Modal Title"
        description="Test modal description"
        id="test-modal"
      >
        <div>
          <label htmlFor="input-field">Sample Input</label>
          <input id="input-field" type="text" />
          <button type="button" onClick={() => setIsOpen(false)}>
            Close Inside
          </button>
        </div>
      </Modal>
    </div>
  );
}

describe('Accessible Modal Component', () => {
  it('renders with role="dialog", aria-modal="true", and aria-labelledby', () => {
    render(<TestModalHarness defaultOpen={true} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('test-modal-title');
    expect(screen.getByText('Test Modal Title')).toBeTruthy();
  });

  it('closes on Escape key press', () => {
    render(<TestModalHarness defaultOpen={true} />);

    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('traps Tab focus within the dialog', () => {
    render(<TestModalHarness defaultOpen={true} />);

    const closeDialogBtn = screen.getByRole('button', { name: 'Close modal' });
    const closeBtn = screen.getByRole('button', { name: 'Close Inside' });

    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);

    // Tab on last element wraps to first focusable element
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeDialogBtn);

    // Shift+Tab on first element wraps to last focusable element
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(closeBtn);
  });

  it('returns focus to trigger element when closed', () => {
    render(<TestModalHarness defaultOpen={false} />);

    const openBtn = screen.getByRole('button', { name: 'Open Modal' });
    openBtn.focus();
    expect(document.activeElement).toBe(openBtn);

    fireEvent.click(openBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();

    // Close via Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Focus returns to openBtn
    expect(document.activeElement).toBe(openBtn);
  });
});
