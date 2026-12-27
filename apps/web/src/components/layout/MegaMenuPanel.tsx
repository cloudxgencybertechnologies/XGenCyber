'use client';

import React from 'react';
import AppLink from '../AppLink';
import { Container } from '../ui/Container';
import { getServiceIcon } from '../../lib/serviceIcons';
import type { NavModel, NavServiceItem } from '../../lib/navModel';

export interface MegaMenuPanelProps {
  isOpen: boolean;
  model: NavModel;
  panelRef: React.RefObject<HTMLDivElement | null>;
  onPointerEnter: (e: React.PointerEvent) => void;
  onPointerLeave: (e: React.PointerEvent) => void;
  onLinkClick: () => void;
}

export function MegaMenuPanel({
  isOpen,
  model,
  panelRef,
  onPointerEnter,
  onPointerLeave,
  onLinkClick,
}: MegaMenuPanelProps) {
  const securityCategory = model.categories.find((c) => c.key === 'security');
  const aiCategory = model.categories.find((c) => c.key === 'ai');
  const securityCols = securityCategory?.columns || [];
  const aiCols = aiCategory?.columns || [];
  const hasServices = model.categories.length > 0 || model.featured.length > 0;

  const renderServiceEntry = (svc: NavServiceItem) => {
    const IconComp = getServiceIcon(svc.iconKey);
    return (
      <div key={svc.slug} className="border-b border-line-dark/40 pb-2">
        <AppLink
          href={`/services/${svc.slug}`}
          onClick={onLinkClick}
          className="group flex items-start gap-3 p-1.5 -mx-1.5 rounded-md hover:bg-charcoal/80 focus:bg-charcoal/80 focus:outline-none focus:ring-2 focus:ring-silver transition-colors"
        >
          <div className="w-8 h-8 rounded-full bg-charcoal border border-line-dark flex items-center justify-center text-red flex-shrink-0 mt-0.5">
            <IconComp className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs sm:text-sm font-medium text-silver group-hover:text-white transition-colors">
              {svc.title}
            </div>
            <div className="text-xs text-steel truncate line-clamp-1 mt-0.5">
              {svc.summary}
            </div>
          </div>
        </AppLink>
      </div>
    );
  };

  return (
    <div
      ref={panelRef}
      id="services-mega-menu"
      hidden={!isOpen}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className={`absolute top-full inset-x-0 bg-carbon border-b border-line-dark shadow-2xl z-50 max-h-[calc(100vh-4rem)] sm:max-h-[calc(100vh-5rem)] overflow-y-auto ${!isOpen ? 'hidden' : ''}`}
    >
      <Container className="py-8">
        {!hasServices ? (
          <div className="flex justify-end">
            <AppLink
              href="/services"
              onClick={onLinkClick}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-silver hover:text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 rounded"
            >
              <span>View all services</span>
              <span aria-hidden="true">&rarr;</span>
            </AppLink>
          </div>
        ) : (
          <div className="grid grid-cols-12 gap-8">
            {/* Left column (about 3/12): dark (bg-charcoal) "Featured services" */}
            <div className="col-span-12 lg:col-span-3 bg-charcoal/80 rounded-lg p-5 border border-line-dark flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono font-semibold uppercase tracking-wider text-steel mb-3 pb-2 border-b border-line-dark">
                  Featured services
                </div>
                <div className="divide-y divide-line-dark">
                  {model.featured.map((svc) => (
                    <AppLink
                      key={svc.slug}
                      href={`/services/${svc.slug}`}
                      onClick={onLinkClick}
                      className="block py-2 text-xs sm:text-sm font-medium text-silver hover:text-white hover:bg-carbon/50 focus:bg-carbon/50 focus:outline-none focus:ring-2 focus:ring-silver transition-colors rounded px-2 -mx-2"
                    >
                      {svc.title}
                    </AppLink>
                  ))}
                </div>
              </div>
            </div>

            {/* Right area (about 9/12): three columns */}
            <div className="col-span-12 lg:col-span-9 flex flex-col justify-between">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
                {/* Cybersecurity Services (2 cols) */}
                <div className="md:col-span-2">
                  <div className="text-xs font-mono font-semibold uppercase tracking-wider text-steel mb-4 pb-2 border-b border-line-dark">
                    {securityCategory?.title || 'Cybersecurity Services'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-6">
                    <div className="space-y-3">
                      {securityCols[0]?.map((svc) => renderServiceEntry(svc))}
                    </div>
                    <div className="space-y-3">
                      {securityCols[1]?.map((svc) => renderServiceEntry(svc))}
                    </div>
                  </div>
                </div>

                {/* AI Solutions (1 col) */}
                <div className="md:col-span-1">
                  <div className="text-xs font-mono font-semibold uppercase tracking-wider text-steel mb-4 pb-2 border-b border-line-dark">
                    {aiCategory?.title || 'AI Solutions'}
                  </div>
                  <div className="space-y-3">
                    {aiCols[0]?.map((svc) => renderServiceEntry(svc))}
                  </div>
                </div>
              </div>

              {/* Bottom-right: "View all services" link */}
              <div className="mt-8 pt-4 border-t border-line-dark flex justify-end">
                <AppLink
                  href="/services"
                  onClick={onLinkClick}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-silver hover:text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 rounded"
                >
                  <span>View all services</span>
                  <span aria-hidden="true">&rarr;</span>
                </AppLink>
              </div>
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
