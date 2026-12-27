import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Textarea } from '../components/common/Textarea.js';

describe('Accessible Textarea Component (D6, D10)', () => {
  it('renders label, links with id, and sets min touch target', () => {
    render(<Textarea id="test-desc" label="Description" defaultValue="Initial" />);

    const textarea = screen.getByLabelText('Description');
    expect(textarea).toBeTruthy();
    expect(textarea.id).toBe('test-desc');
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea.className).toContain('min-h-[44px]');
  });

  it('marks required in label and applies required attribute', () => {
    render(<Textarea id="test-req" label="Story Paragraph" required />);

    expect(screen.getByText('(required)')).toBeTruthy();
    const textarea = screen.getByLabelText(/Story Paragraph/);
    expect(textarea.getAttribute('required')).not.toBeNull();
  });

  it('displays character counter when maxLength is provided and updates on input', () => {
    function ControlledWrapper() {
      const [val, setVal] = useState('');
      return (
        <Textarea
          id="test-counter"
          label="Notes"
          maxLength={100}
          showCount
          value={val}
          onChange={(e) => setVal(e.target.value)}
        />
      );
    }

    render(<ControlledWrapper />);

    expect(screen.getByText('0 / 100')).toBeTruthy();
    const textarea = screen.getByLabelText('Notes');
    fireEvent.change(textarea, { target: { value: 'Hello Antigravity' } });
    expect(screen.getByText('17 / 100')).toBeTruthy();
  });

  it('renders error message with role="alert" and aria-invalid', () => {
    render(
      <Textarea
        id="test-err"
        label="Bio"
        error="Field must not contain HTML tags"
      />,
    );

    const textarea = screen.getByLabelText('Bio');
    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(textarea.getAttribute('aria-describedby')).toBe('test-err-error');

    const errEl = screen.getByRole('alert');
    expect(errEl.id).toBe('test-err-error');
    expect(errEl.textContent).toBe('Field must not contain HTML tags');
  });
});
