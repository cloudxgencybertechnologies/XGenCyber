import React from 'react';
import { Button } from '../../components/common/index.js';

export interface ServicesPaginationProps {
  currentPage: number;
  totalPages: number;
  total: number;
  canPrev: boolean;
  canNext: boolean;
  onPageChange: (newPage: number) => void;
}

export function ServicesPagination({
  currentPage,
  totalPages,
  total,
  canPrev,
  canNext,
  onPageChange,
}: ServicesPaginationProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
      <span className="text-xs sm:text-sm text-slate">
        Page {currentPage} of {totalPages} ({total} total)
      </span>

      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          disabled={!canPrev}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          disabled={!canNext}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
        >
          Next
        </Button>
      </div>
    </div>
  );
}
