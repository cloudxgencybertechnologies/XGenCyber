import React from 'react';

export interface AngularImageSlotProps {
  src?: string;
  alt?: string;
  variant?: 'home' | 'ai' | 'service';
  edge?: 'left' | 'right';
  priority?: boolean;
  width: number;
  height: number;
  className?: string;
}

function getAspectRatioClass(width: number, height: number): string {
  if (!width || !height) return 'aspect-[3/2]';
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.05) return 'aspect-video';
  if (Math.abs(ratio - 1) < 0.05) return 'aspect-square';
  if (Math.abs(ratio - 4 / 3) < 0.05) return 'aspect-[4/3]';
  return 'aspect-[3/2]';
}

export function AngularImageSlot({
  src,
  alt = '',
  variant = 'home',
  edge = 'left',
  priority = false,
  width,
  height,
  className = '',
}: AngularImageSlotProps) {
  const isDecorative = !alt;
  const imageSrc = src || `/images/art-${variant}.svg`;
  const aspectClass = getAspectRatioClass(width, height);
  const clipClass = edge === 'right' ? 'clip-path-angular-right' : 'clip-path-angular';

  return (
    <div
      className={`relative w-full max-w-full overflow-hidden ${aspectClass} ${className}`.trim()}
    >
      {/* Clipped image container: squared on mobile, angular on desktop >= lg */}
      <div className={`w-full h-full ${clipClass} overflow-hidden bg-surface/30`}>
        <img
          src={imageSrc}
          alt={alt}
          width={width}
          height={height}
          decoding={priority ? 'sync' : 'async'}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          aria-hidden={isDecorative ? true : undefined}
          className="w-full h-full object-cover select-none"
        />
      </div>

      {/* Decorative triangle accents at the seam (desktop only, aria-hidden) */}
      {edge === 'right' ? (
        <>
          <svg
            data-testid="seam-triangle"
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="hidden lg:block absolute right-8 top-1/4 translate-x-1/2 w-5 h-5 text-red -rotate-45 pointer-events-none z-10 fill-current opacity-80"
          >
            <polygon points="12,0 24,24 0,24" />
          </svg>
          <svg
            data-testid="seam-triangle"
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="hidden lg:block absolute right-4 bottom-1/3 translate-x-1/2 w-3.5 h-3.5 text-silver-soft -rotate-12 pointer-events-none z-10 fill-current"
          >
            <polygon points="12,0 24,24 0,24" />
          </svg>
        </>
      ) : (
        <>
          <svg
            data-testid="seam-triangle"
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="hidden lg:block absolute left-8 top-1/4 -translate-x-1/2 w-5 h-5 text-red rotate-45 pointer-events-none z-10 fill-current opacity-80"
          >
            <polygon points="12,0 24,24 0,24" />
          </svg>
          <svg
            data-testid="seam-triangle"
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="hidden lg:block absolute left-4 bottom-1/3 -translate-x-1/2 w-3.5 h-3.5 text-silver-soft rotate-12 pointer-events-none z-10 fill-current"
          >
            <polygon points="12,0 24,24 0,24" />
          </svg>
        </>
      )}
    </div>
  );
}
