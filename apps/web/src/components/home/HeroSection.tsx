import React from 'react';
import { SplitHero } from '../ui/SplitHero';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { AngularImageSlot } from '../ui/AngularImageSlot';
import { IllustrativeMockup } from './IllustrativeMockup';
import type { HomeHeroSetting } from '@site/shared';

export interface HeroSectionProps {
  hero: HomeHeroSetting;
}

export function HeroSection({ hero }: HeroSectionProps) {
  const content = (
    <div className="max-w-2xl">
      {/* Label Badge / Eyebrow */}
      <div className="mb-6 flex">
        <Badge variant="red-soft">
          {hero.label}
        </Badge>
      </div>

      {/* Headline with Instrument Serif italic accent */}
      <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-bold text-ink tracking-tight leading-[1.12] mb-6">
        {hero.headlineParts.regular}{' '}
        <span className="font-serif italic text-red font-normal">
          {hero.headlineParts.italicAccent}
        </span>
        {hero.headlineParts.suffix ? ` ${hero.headlineParts.suffix}` : null}
      </h1>

      {/* Subtext */}
      <p className="text-slate text-lg sm:text-xl leading-relaxed mb-8">
        {hero.subtext}
      </p>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 mb-6">
        <Button href={hero.primaryCta.href} variant="primary" size="lg">
          {hero.primaryCta.label}
        </Button>
        <Button href={hero.secondaryCta.href} variant="secondary" size="lg">
          {hero.secondaryCta.label}
        </Button>
      </div>

      {/* Consultation Note */}
      {hero.note && (
        <p className="text-xs text-slate font-mono">
          {hero.note}
        </p>
      )}
    </div>
  );

  const media = (
    <div className="relative w-full max-w-xl mx-auto lg:max-w-none">
      <AngularImageSlot
        variant="home"
        width={800}
        height={500}
        className="w-full shadow-md rounded-lg"
      />
      {/* IllustrativeMockup: below artwork on mobile (< lg with mt-4), overlaid bottom-left on desktop (>= lg) */}
      <div className="mt-4 lg:mt-0 lg:absolute lg:bottom-4 lg:left-4 lg:w-3/5 lg:shadow-xl z-20">
        <IllustrativeMockup compact />
      </div>
    </div>
  );

  return <SplitHero content={content} media={media} />;
}
