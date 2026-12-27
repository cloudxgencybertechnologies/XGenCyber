import React from 'react';
import { ShieldCheck, Activity, Zap, type LucideIcon } from 'lucide-react';
import { Container } from '../ui/Container';
import rawValues from '../../content/values.json';

interface ValueCardItem {
  id: string;
  word: string;
  line: string;
  icon: string;
}

interface ValuesContent {
  eyebrow: string;
  headingRegular: string;
  headingItalic: string;
  paragraph: string;
  items: ValueCardItem[];
}

const valuesData = rawValues as ValuesContent;

const iconMap: Record<string, LucideIcon> = {
  'shield-check': ShieldCheck,
  activity: Activity,
  zap: Zap,
};

export function ValuesSection(): React.JSX.Element {
  return (
    <section
      id="values"
      className="py-20 sm:py-28 bg-white border-y border-border overflow-hidden"
      aria-label="What defines us"
    >
      <Container>
        <div className="lg:grid lg:grid-cols-12 lg:gap-12 lg:items-center">
          {/* Left Column: Eyebrow, Heading, Paragraph, and 3 Pillar Cards */}
          <div className="lg:col-span-7">
            {/* Eyebrow: a short blue horizontal line followed by mono text "OUR PILLARS" */}
            <div data-slot="eyebrow" className="flex items-center gap-2.5 mb-3">
              <span className="w-8 h-0.5 bg-red block" aria-hidden="true" />
              <span className="font-mono text-xs uppercase tracking-[0.08em] text-red font-semibold">
                {valuesData.eyebrow}
              </span>
            </div>

            {/* h2: What Defines Us */}
            <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink leading-tight mb-4">
              {valuesData.headingRegular}{' '}
              <span className="font-serif italic font-normal text-red">
                {valuesData.headingItalic}
              </span>
            </h2>

            {/* Paragraph (exact) */}
            <p className="text-slate text-base sm:text-lg leading-relaxed mb-8 max-w-2xl">
              {valuesData.paragraph}
            </p>

            {/* 3 cards in a row from md and up (1 column on phone) */}
            <div
              data-slot="cards-grid"
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {valuesData.items.map((item) => {
                const IconComponent = iconMap[item.icon] || ShieldCheck;
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-border rounded-xl p-6 sm:p-7 hover:border-red transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="w-12 h-12 rounded-lg bg-silver-soft flex items-center justify-center text-red mb-6 flex-shrink-0">
                        <IconComponent className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <h3 className="font-heading text-xl font-bold text-ink mb-2">
                        {item.word}
                      </h3>
                      <p className="text-slate text-sm sm:text-base leading-relaxed mb-6">
                        {item.line}
                      </p>
                    </div>
                    {/* Short blue rule (about 40px wide, 2px) at the bottom */}
                    <div
                      data-slot="card-bottom-rule"
                      className="w-10 h-0.5 bg-red"
                      aria-hidden="true"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Decorative shield picture inside slanted panel with translucent shapes */}
          <div
            data-slot="values-media"
            className="hidden lg:block lg:col-span-5 relative mt-8 lg:mt-0"
          >
            {/* Two silver-soft translucent parallelogram shapes behind it (using classes, zero inline style) */}
            <div
              data-slot="shape-backdrop"
              className="absolute -top-4 -left-4 w-full h-full bg-silver-soft/40 -skew-x-12 rounded-2xl pointer-events-none -z-10"
              aria-hidden="true"
            />
            <div
              data-slot="shape-backdrop"
              className="absolute -bottom-4 -right-4 w-full h-full bg-silver-soft/30 -skew-x-12 rounded-2xl pointer-events-none -z-10"
              aria-hidden="true"
            />

            {/* Plain <img> with alt="", width=690, height=640, loading="lazy", hidden below lg */}
            <div className="relative flex items-center justify-center">
              <img
                src="/images/values-shield.webp"
                alt=""
                width={690}
                height={640}
                loading="lazy"
                decoding="async"
                className="w-full h-auto max-w-full select-none object-contain"
              />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
