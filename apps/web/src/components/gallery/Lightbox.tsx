'use client';

import React, { useEffect, useRef, useCallback } from 'react';
import type { PublicGalleryItem } from '@site/shared';

export interface LightboxProps {
  items: PublicGalleryItem[];
  currentIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (index: number) => void;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}

export function Lightbox({
  items,
  currentIndex,
  isOpen,
  onClose,
  onNavigate,
  triggerRef,
}: LightboxProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const prevButtonRef = useRef<HTMLButtonElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);

  const currentItem = items[currentIndex];
  const total = items.length;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < total - 1;

  const handlePrev = useCallback(() => {
    if (hasPrev) onNavigate(currentIndex - 1);
  }, [hasPrev, currentIndex, onNavigate]);

  const handleNext = useCallback(() => {
    if (hasNext) onNavigate(currentIndex + 1);
  }, [hasNext, currentIndex, onNavigate]);

  // Lock body scroll
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  // Focus close button on open, return focus on close
  useEffect(() => {
    if (isOpen) {
      closeButtonRef.current?.focus();
    }
    return () => {
      triggerRef?.current?.focus();
    };
  }, [isOpen, triggerRef]);

  // Keyboard navigation & Focus Trap
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
        return;
      }
      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusableElements = dialog.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        const focusable = Array.from(focusableElements).filter((el) => !el.hasAttribute('disabled'));
        if (focusable.length === 0) return;

        const firstElement = focusable[0];
        const lastElement = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault();
            lastElement?.focus();
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault();
            firstElement?.focus();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handlePrev, handleNext]);

  if (!isOpen || !currentItem) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-hidden="true"
        tabIndex={-1}
        className="fixed inset-0 bg-ink/90 backdrop-blur-sm cursor-default -z-10 border-0"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={currentItem.title}
        ref={dialogRef}
        className="relative flex flex-col items-center max-w-5xl w-full max-h-[92vh] bg-surface rounded-xl shadow-2xl overflow-hidden border border-border"
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between w-full px-4 py-3 border-b border-border bg-white">
          <div className="text-xs sm:text-sm font-mono text-slate">
            Photo {currentIndex + 1} of {total}
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close lightbox"
            className="p-1.5 text-ink hover:text-carbon hover:bg-surface rounded-md focus:outline-none focus:ring-2 focus:ring-red transition-colors"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Image Container with Prev / Next overlay controls */}
        <div className="relative flex items-center justify-center w-full flex-1 min-h-[240px] sm:min-h-[400px] max-h-[68vh] p-2 sm:p-4 bg-surface/40 overflow-hidden">
          {hasPrev && (
            <button
              type="button"
              ref={prevButtonRef}
              onClick={handlePrev}
              aria-label="Previous photo"
              className="absolute left-3 sm:left-5 z-10 p-2 sm:p-3 text-ink bg-surface/90 hover:bg-surface rounded-full shadow-md hover:scale-105 focus:outline-none focus:ring-2 focus:ring-red transition"
            >
              <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}

          <img
            src={currentItem.imageUrl}
            alt={currentItem.altText}
            width={currentItem.width}
            height={currentItem.height}
            className="max-h-[62vh] max-w-full w-auto h-auto object-contain rounded select-none shadow-sm"
          />

          {hasNext && (
            <button
              type="button"
              ref={nextButtonRef}
              onClick={handleNext}
              aria-label="Next photo"
              className="absolute right-3 sm:right-5 z-10 p-2 sm:p-3 text-ink bg-surface/90 hover:bg-surface rounded-full shadow-md hover:scale-105 focus:outline-none focus:ring-2 focus:ring-red transition"
            >
              <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>

        {/* Footer Details */}
        <div className="w-full px-4 sm:px-6 py-3 sm:py-4 border-t border-border bg-white">
          <h2 className="text-base sm:text-lg font-serif font-bold text-ink truncate">
            {currentItem.title}
          </h2>
          {currentItem.caption && (
            <p className="mt-1 text-xs sm:text-sm text-slate line-clamp-2">
              {currentItem.caption}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

