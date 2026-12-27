import React from 'react';
import { Container } from '../../ui/Container';
import { Breadcrumbs } from '../../ui/Breadcrumbs';
import { Badge } from '../../ui/Badge';
import { AngularImageSlot } from '../../ui/AngularImageSlot';
import { getServiceIcon } from '../../../lib/serviceIcons';

export interface ServiceHeroProps {
  title: string;
  category: 'security' | 'ai';
  groupName: string;
  summary: string | null;
  iconKey?: string | null;
}

export function renderHeroHeading(title: string) {
  const words = title.trim().split(/\s+/);
  if (words.length < 2) {
    return title;
  }
  const regular = words.slice(0, -1).join(' ');
  const lastWord = words[words.length - 1];
  return (
    <>
      {regular}{' '}
      <span className="font-serif italic text-red font-normal">{lastWord}</span>
    </>
  );
}

export function ServiceHero({
  title,
  category,
  groupName,
  summary,
  iconKey,
}: ServiceHeroProps) {
  const Icon = getServiceIcon(iconKey);
  const categoryLabel = category === 'security' ? 'Cybersecurity' : 'AI Solutions';

  return (
    <header className="py-12 sm:py-16 lg:py-20 border-b border-border bg-silver-soft/40">
      <Container>
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Services', href: '/services' },
            { label: groupName },
            { label: title },
          ]}
        />

        <div className="lg:grid lg:grid-cols-12 lg:gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="flex items-center gap-3 mb-4">
              <div
                className="w-10 h-10 rounded-lg bg-white border border-border text-red flex items-center justify-center flex-shrink-0 shadow-xs"
                aria-hidden="true"
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-red">
                Service
              </span>
              <span className="text-slate/40" aria-hidden="true">&bull;</span>
              <Badge variant={category === 'security' ? 'info' : 'success'}>
                {categoryLabel} &bull; {groupName}
              </Badge>
            </div>

            <h1 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink mb-6 leading-tight">
              {renderHeroHeading(title)}
            </h1>

            {summary ? (
              <p className="text-slate text-base sm:text-lg lg:text-xl leading-relaxed mb-8 max-w-2xl">
                {summary}
              </p>
            ) : null}

            <div className="pt-2">
              <a
                href="#inquire"
                className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-btn bg-red text-white text-base font-medium hover:bg-red-hover focus:outline-none focus:ring-2 focus:ring-red focus:ring-offset-2 transition-colors shadow-xs"
              >
                Talk to Our Expert
              </a>
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-5">
            <div className="relative">
              {/* Decorative silver-soft accent shapes behind artwork */}
              <div
                className="absolute -inset-3 bg-silver-soft/60 rounded-3xl -rotate-2 transform pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute -inset-1 bg-white/40 rounded-2xl rotate-1 transform pointer-events-none"
                aria-hidden="true"
              />
              <AngularImageSlot
                variant={category === 'ai' ? 'ai' : 'service'}
                width={640}
                height={440}
                priority={false}
              />
            </div>
          </div>
        </div>
      </Container>
    </header>
  );
}
