import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Select } from '../components/common/Select.js';

describe('Shared Select Component (ITEM D)', () => {
  it('renders label, options, and handles change', () => {
    const handleChange = vi.fn();
    render(
      <Select
        id="status-select"
        label="Status"
        value="draft"
        onChange={handleChange}
        options={[
          { value: 'draft', label: 'Draft' },
          { value: 'published', label: 'Published' },
        ]}
      />,
    );

    const label = screen.getByText('Status');
    const select = screen.getByLabelText('Status') as HTMLSelectElement;
    expect(label).toBeTruthy();
    expect(select).toBeTruthy();
    expect(select.id).toBe('status-select');
    expect(select.value).toBe('draft');
    expect(screen.getAllByRole('option')).toHaveLength(2);

    fireEvent.change(select, { target: { value: 'published' } });
    expect(handleChange).toHaveBeenCalledTimes(1);
  });

  it('renders helper text and links aria-describedby', () => {
    render(
      <Select
        id="status-select"
        label="Status"
        value="draft"
        onChange={vi.fn()}
        helperText="Draft status is hidden from public."
        options={[{ value: 'draft', label: 'Draft' }]}
      />,
    );

    const select = screen.getByLabelText('Status');
    const helper = screen.getByText('Draft status is hidden from public.');
    expect(helper.id).toBe('status-select-helper');
    expect(select.getAttribute('aria-describedby')).toBe('status-select-helper');
  });

  it('renders error message, sets aria-invalid, and links aria-describedby', () => {
    render(
      <Select
        id="status-select"
        label="Status"
        value="draft"
        onChange={vi.fn()}
        error="Invalid status selected"
        options={[{ value: 'draft', label: 'Draft' }]}
      />,
    );

    const select = screen.getByLabelText('Status');
    const errorEl = screen.getByRole('alert');
    expect(errorEl.textContent).toBe('Invalid status selected');
    expect(errorEl.id).toBe('status-select-error');
    expect(select.getAttribute('aria-invalid')).toBe('true');
    expect(select.getAttribute('aria-describedby')).toBe('status-select-error');
  });

  it('has 44px min-height target class and forwards ref', () => {
    const testRef = React.createRef<HTMLSelectElement>();
    render(
      <Select
        ref={testRef}
        id="status-select"
        label="Status"
        value="draft"
        onChange={vi.fn()}
        options={[{ value: 'draft', label: 'Draft' }]}
      />,
    );

    const select = screen.getByLabelText('Status');
    expect(select.className).toContain('min-h-[44px]');
    expect(testRef.current).toBe(select);
  });
});
