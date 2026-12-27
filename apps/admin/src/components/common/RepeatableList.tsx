import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, ArrowDown, Trash2, Plus } from 'lucide-react';
import { Button } from './Button.js';

export interface RepeatableListProps<T> {
  title: string;
  itemLabel: string;
  description?: string;
  items: T[];
  onItemsChange: (items: T[]) => void;
  createDefaultItem: () => T;
  getItemId: (item: T) => string;
  maxItems: number;
  minItems?: number;
  renderItem: (
    item: T,
    index: number,
    onChange: (updated: T) => void,
    itemCount: number,
  ) => React.ReactNode;
  itemHeading?: (item: T, index: number) => string;
  errorMessage?: string;
}

export function RepeatableList<T>({
  title,
  itemLabel,
  description,
  items,
  onItemsChange,
  createDefaultItem,
  getItemId,
  maxItems,
  minItems = 0,
  renderItem,
  itemHeading,
  errorMessage,
}: RepeatableListProps<T>): React.JSX.Element {
  const [announcement, setAnnouncement] = useState<string>('');
  const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const pendingFocusIdRef = useRef<string | null>(null);
  const pendingFocusAddRef = useRef<boolean>(false);

  useEffect(() => {
    if (pendingFocusIdRef.current) {
      const el = itemRefs.current.get(pendingFocusIdRef.current);
      if (el) {
        const input =
          el.querySelector<HTMLElement>(
            'input:not([disabled]), textarea:not([disabled]), select:not([disabled])',
          ) ??
          el.querySelector<HTMLElement>(
            'button:not([disabled]), [tabindex]:not([tabindex="-1"])',
          );
        if (input) {
          input.focus();
        } else {
          el.focus();
        }
      }
      pendingFocusIdRef.current = null;
    } else if (pendingFocusAddRef.current) {
      addButtonRef.current?.focus();
      pendingFocusAddRef.current = false;
    }
  }, [items]);

  const handleAdd = () => {
    if (items.length >= maxItems) return;
    const newItem = createDefaultItem();
    const newId = getItemId(newItem);
    pendingFocusIdRef.current = newId;
    const nextItems = [...items, newItem];
    onItemsChange(nextItems);
    setAnnouncement(`${itemLabel} ${nextItems.length} added`);
  };

  const handleRemove = (index: number) => {
    if (items.length <= minItems) return;
    const removedLabel = `${itemLabel} ${index + 1}`;
    const nextItems = items.filter((_, i) => i !== index);

    // Determine where focus should go
    if (nextItems.length === 0) {
      pendingFocusAddRef.current = true;
    } else {
      // Focus item at same index if available, else previous item
      const focusIndex = Math.min(index, nextItems.length - 1);
      const focusItem = nextItems[focusIndex];
      if (focusItem !== undefined) {
        pendingFocusIdRef.current = getItemId(focusItem);
      }
    }

    onItemsChange(nextItems);
    setAnnouncement(`${removedLabel} removed`);
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    const nextItems = [...items];
    const prev = nextItems[index - 1];
    const curr = nextItems[index];
    if (prev !== undefined && curr !== undefined) {
      nextItems[index - 1] = curr;
      nextItems[index] = prev;
      pendingFocusIdRef.current = getItemId(curr);
      onItemsChange(nextItems);
      setAnnouncement(`${itemLabel} ${index + 1} moved up to position ${index}`);
    }
  };

  const handleMoveDown = (index: number) => {
    if (index >= items.length - 1) return;
    const nextItems = [...items];
    const next = nextItems[index + 1];
    const curr = nextItems[index];
    if (next !== undefined && curr !== undefined) {
      nextItems[index + 1] = curr;
      nextItems[index] = next;
      pendingFocusIdRef.current = getItemId(curr);
      onItemsChange(nextItems);
      setAnnouncement(`${itemLabel} ${index + 1} moved down to position ${index + 2}`);
    }
  };

  const handleItemChange = (index: number, updated: T) => {
    const nextItems = [...items];
    nextItems[index] = updated;
    onItemsChange(nextItems);
  };

  const isAtMax = items.length >= maxItems;

  return (
    <fieldset className="border border-border rounded-lg p-4 bg-white">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <legend className="text-base font-semibold text-ink px-1">{title}</legend>
          {description && <p className="text-sm text-slate mt-0.5">{description}</p>}
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-xs text-slate">
            {items.length} / {maxItems}
          </span>
          <Button
            ref={addButtonRef}
            type="button"
            variant="secondary"
            onClick={handleAdd}
            disabled={isAtMax}
            aria-label={`Add ${itemLabel}`}
            className="min-h-[44px] min-w-[44px] text-xs py-2 px-3 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add {itemLabel}</span>
          </Button>
        </div>
      </div>

      {/* Screen-reader Live Region */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {errorMessage && (
        <p className="text-sm text-danger-text mb-3" role="alert">
          {errorMessage}
        </p>
      )}

      {items.length === 0 ? (
        <div className="text-center py-6 border border-dashed border-border rounded-md text-slate text-sm">
          No {itemLabel}s added yet. Click &quot;Add {itemLabel}&quot; to create one.
        </div>
      ) : (
        <ul className="space-y-4">
          {items.map((item, index) => {
            const id = getItemId(item);
            const heading = itemHeading
              ? itemHeading(item, index)
              : `${itemLabel.charAt(0).toUpperCase() + itemLabel.slice(1)} ${index + 1}`;

            return (
              <li
                key={id}
                ref={(el) => {
                  if (el) itemRefs.current.set(id, el);
                  else itemRefs.current.delete(id);
                }}
                className="bg-cream/40 border border-border rounded-md p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                  <span className="text-sm font-medium text-ink">{heading}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveUp(index)}
                      aria-label={`Move ${itemLabel} ${index + 1} up`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 rounded text-slate hover:text-ink hover:bg-cream disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={index === items.length - 1}
                      onClick={() => handleMoveDown(index)}
                      aria-label={`Move ${itemLabel} ${index + 1} down`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 rounded text-slate hover:text-ink hover:bg-cream disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={items.length <= minItems}
                      onClick={() => handleRemove(index)}
                      aria-label={`Remove ${itemLabel} ${index + 1}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center p-2 rounded text-danger-text hover:text-danger-text hover:bg-danger-bg disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div>
                  {renderItem(
                    item,
                    index,
                    (updated) => handleItemChange(index, updated),
                    items.length,
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
