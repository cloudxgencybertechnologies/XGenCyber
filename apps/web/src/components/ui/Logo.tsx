import React from 'react';
import { siteConfig } from '../../config/site';

export interface LogoProps {
  size?: number; // 24 to 40 px height/width of mark
  height?: number; // backward compatibility with existing usages
  showWordmark?: boolean;
  className?: string;
}

export function Logo({
  size = 32,
  height,
  showWordmark = true,
  className = '',
}: LogoProps) {
  const markSize = height ?? size;

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {/* Logo Mark: circular shield asset with rounded-full overflow-hidden */}
      <img
        src="/images/logo-mark.webp"
        alt=""
        width={markSize}
        height={markSize}
        className="rounded-full overflow-hidden shrink-0"
      />
      {/* Live Brand Wordmark */}
      {showWordmark && (
        <div className="flex flex-col leading-none select-none">
          <span className="font-bold tracking-tight text-base sm:text-lg">
            <span className="text-white">{siteConfig.brandPrefix}</span>
            <span className="text-red">{siteConfig.brandAccent}</span>
          </span>
          <span className="hidden min-[360px]:inline-block font-mono text-[9px] uppercase tracking-widest text-steel mt-0.5">
            {siteConfig.brandSuffix}
          </span>
        </div>
      )}
    </div>
  );
}
