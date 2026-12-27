import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Container } from '../ui/Container';
import type { HomeTrustItemsSetting } from '@site/shared';

export interface TrustStripProps {
  trustItems: HomeTrustItemsSetting;
}

export function TrustStrip({ trustItems }: TrustStripProps) {
  return (
    <section className="border-y border-border bg-white/60 py-8" aria-label="Trust Commitments">
      <Container>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {trustItems.map((item, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-silver-soft flex items-center justify-center text-red">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium text-ink leading-snug">
                {item}
              </span>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
