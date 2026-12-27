import React from 'react';

export interface ServicesReorderButtonsProps {
  serviceTitle: string;
  index: number;
  total: number;
  isReorderEnabled: boolean;
  reorderLoading: boolean;
  onMove: (index: number, direction: 'up' | 'down') => void;
}

export function ServicesReorderButtons({
  serviceTitle,
  index,
  total,
  isReorderEnabled,
  reorderLoading,
  onMove,
}: ServicesReorderButtonsProps): React.JSX.Element {
  return (
    <>
      <button
        type="button"
        disabled={!isReorderEnabled || index === 0 || reorderLoading}
        onClick={() => onMove(index, 'up')}
        aria-label={`Move ${serviceTitle} up`}
        className="min-h-[44px] min-w-[32px] px-2 text-xs font-medium text-slate disabled:opacity-30 disabled:cursor-not-allowed hover:text-ink transition-colors"
      >
        ↑
      </button>

      <button
        type="button"
        disabled={!isReorderEnabled || index === total - 1 || reorderLoading}
        onClick={() => onMove(index, 'down')}
        aria-label={`Move ${serviceTitle} down`}
        className="min-h-[44px] min-w-[32px] px-2 text-xs font-medium text-slate disabled:opacity-30 disabled:cursor-not-allowed hover:text-ink transition-colors"
      >
        ↓
      </button>
    </>
  );
}
