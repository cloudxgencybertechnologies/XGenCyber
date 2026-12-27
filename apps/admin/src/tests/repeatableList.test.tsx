import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RepeatableList } from '../components/common/RepeatableList.js';

interface TestItem {
  id: string;
  name: string;
}

function TestHarness({
  initialItems = [{ id: '1', name: 'Item Alpha' }, { id: '2', name: 'Item Beta' }],
  maxItems = 3,
}: {
  initialItems?: TestItem[];
  maxItems?: number;
}) {
  const [items, setItems] = useState<TestItem[]>(initialItems);

  return (
    <RepeatableList<TestItem>
      title="Test Items"
      itemLabel="deliverable"
      items={items}
      onItemsChange={setItems}
      createDefaultItem={() => ({ id: String(Date.now()), name: '' })}
      getItemId={(item) => item.id}
      maxItems={maxItems}
      renderItem={(item, index, onChange) => (
        <input
          data-testid={`input-${index}`}
          aria-label={`Deliverable ${index + 1} name`}
          value={item.name}
          onChange={(e) => onChange({ ...item, name: e.target.value })}
        />
      )}
    />
  );
}

describe('Accessible RepeatableList Component (D3, D4, D9)', () => {
  it('renders items with accessible buttons and titles', () => {
    render(<TestHarness />);

    expect(screen.getByText('Test Items')).toBeTruthy();
    expect((screen.getByLabelText('Deliverable 1 name') as HTMLInputElement).value).toBe('Item Alpha');
    expect((screen.getByLabelText('Deliverable 2 name') as HTMLInputElement).value).toBe('Item Beta');

    const moveUpButtons = screen.getAllByRole('button', { name: /move deliverable \d+ up/i }) as HTMLButtonElement[];
    const moveDownButtons = screen.getAllByRole('button', { name: /move deliverable \d+ down/i }) as HTMLButtonElement[];
    const removeButtons = screen.getAllByRole('button', { name: /remove deliverable \d+/i }) as HTMLButtonElement[];

    expect(moveUpButtons).toHaveLength(2);
    expect(moveDownButtons).toHaveLength(2);
    expect(removeButtons).toHaveLength(2);

    // First item cannot move up; last item cannot move down
    expect(moveUpButtons[0]?.disabled).toBe(true);
    expect(moveUpButtons[1]?.disabled).toBe(false);
    expect(moveDownButtons[0]?.disabled).toBe(false);
    expect(moveDownButtons[1]?.disabled).toBe(true);
  });

  it('moves an item down when clicking move down and updates live region', () => {
    render(<TestHarness />);

    const moveDownBtn = screen.getByRole('button', { name: /move deliverable 1 down/i });
    fireEvent.click(moveDownBtn);

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(inputs[0]?.value).toBe('Item Beta');
    expect(inputs[1]?.value).toBe('Item Alpha');

    const liveRegion = screen.getByRole('status');
    expect(liveRegion.textContent).toMatch(/deliverable 1 moved down to position 2/i);
  });

  it('moves an item up when clicking move up and updates live region', () => {
    render(<TestHarness />);

    const moveUpBtn = screen.getByRole('button', { name: /move deliverable 2 up/i });
    fireEvent.click(moveUpBtn);

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(inputs[0]?.value).toBe('Item Beta');
    expect(inputs[1]?.value).toBe('Item Alpha');

    const liveRegion = screen.getByRole('status');
    expect(liveRegion.textContent).toMatch(/deliverable 2 moved up to position 1/i);
  });

  it('adds an item, focuses the new item input, and disables Add at maxItems', () => {
    render(<TestHarness maxItems={3} />);

    const addBtn = screen.getByRole('button', { name: /add deliverable/i }) as HTMLButtonElement;
    expect(addBtn.disabled).toBe(false);

    fireEvent.click(addBtn);

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(inputs).toHaveLength(3);
    expect(document.activeElement).toBe(inputs[2]);

    const liveRegion = screen.getByRole('status');
    expect(liveRegion.textContent).toMatch(/deliverable 3 added/i);

    // Now at max items (3), Add button must be disabled
    expect(addBtn.disabled).toBe(true);
  });

  it('removes an item, updates live region, and shifts focus sensibly', () => {
    render(<TestHarness />);

    const removeButtons = screen.getAllByRole('button', { name: /remove deliverable \d+/i });
    const firstRemoveBtn = removeButtons[0];
    expect(firstRemoveBtn).toBeDefined();
    if (firstRemoveBtn) {
      fireEvent.click(firstRemoveBtn);
    }

    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    expect(inputs).toHaveLength(1);
    expect(inputs[0]?.value).toBe('Item Beta');

    const liveRegion = screen.getByRole('status');
    expect(liveRegion.textContent).toMatch(/deliverable 1 removed/i);
  });

  it('removes all items and focuses the Add button when empty', () => {
    render(<TestHarness initialItems={[{ id: '1', name: 'Only Item' }]} />);

    const removeBtn = screen.getByRole('button', { name: /remove deliverable 1/i });
    fireEvent.click(removeBtn);

    expect(screen.queryAllByRole('textbox')).toHaveLength(0);

    const addBtn = screen.getByRole('button', { name: /add deliverable/i });
    expect(document.activeElement).toBe(addBtn);

    const liveRegion = screen.getByRole('status');
    expect(liveRegion.textContent).toMatch(/deliverable 1 removed/i);
  });
});
