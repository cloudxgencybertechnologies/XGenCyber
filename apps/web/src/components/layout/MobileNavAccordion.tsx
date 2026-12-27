'use client';

import React, { useState } from 'react';
import AppLink from '../AppLink';
import { ChevronDown } from 'lucide-react';
import { Badge } from '../ui/Badge';
import type { NavMenuDefinition } from '../../lib/navMenus';
import type { NavModel } from '../../lib/navModel';

export interface MobileNavAccordionProps {
  menu?: NavMenuDefinition;
  servicesModel?: NavModel;
  onLinkClick?: () => void;
}

export function MobileNavAccordion({
  menu,
  servicesModel,
  onLinkClick,
}: MobileNavAccordionProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const title = menu ? menu.label : 'Services';
  const buttonId = menu ? `mobile-${menu.key}-button` : 'mobile-services-button';
  const panelId = menu ? `mobile-${menu.key}-panel` : 'mobile-services-panel';

  return (
    <div className="w-full">
      <button
        type="button"
        id={buttonId}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between min-h-[44px] py-3 text-lg font-medium text-silver hover:text-white transition-colors border-b border-line-dark/40 focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon rounded"
      >
        <span>{title}</span>
        <ChevronDown
          className={`w-5 h-5 transition-transform duration-150 ${isExpanded ? 'rotate-180 text-white' : 'text-steel'}`}
          aria-hidden="true"
        />
      </button>

      <div
        id={panelId}
        hidden={!isExpanded}
        className={`pl-3 pt-2 pb-4 space-y-4 ${!isExpanded ? 'hidden' : ''}`}
      >
        {servicesModel && (
          <>
            {servicesModel.categories.map((category) => {
              const allServices = category.columns.flat();
              return (
                <div key={category.key} className="space-y-1">
                  <div className="text-xs font-mono font-semibold uppercase tracking-wider text-steel py-1">
                    {category.title}
                  </div>
                  <div className="space-y-1">
                    {allServices.map((svc) => (
                      <AppLink
                        key={svc.slug}
                        href={`/services/${svc.slug}`}
                        onClick={onLinkClick}
                        className="flex items-center min-h-[44px] py-2 text-sm text-silver hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon rounded"
                      >
                        {svc.title}
                      </AppLink>
                    ))}
                  </div>
                </div>
              );
            })}

            <div className={servicesModel.categories.length > 0 ? "pt-2 border-t border-line-dark/40" : ""}>
              <AppLink
                href="/services"
                onClick={onLinkClick}
                className="inline-flex items-center min-h-[44px] py-2 text-sm font-semibold text-silver hover:text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 rounded"
              >
                <span>View all services</span>
                <span aria-hidden="true" className="ml-1">
                  &rarr;
                </span>
              </AppLink>
            </div>
          </>
        )}

        {menu && (
          <>
            <div className="space-y-1">
              {menu.items.map((item) =>
                item.href ? (
                  <AppLink
                    key={item.label}
                    href={item.href}
                    onClick={onLinkClick}
                    className="flex items-center min-h-[44px] py-2 text-sm text-silver hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon rounded"
                  >
                    {item.label}
                  </AppLink>
                ) : (
                  <div
                    key={item.label}
                    data-coming-soon="true"
                    className="flex items-center justify-between min-h-[44px] py-2 text-sm text-steel"
                  >
                    <span>{item.label}</span>
                    <Badge variant="silver-soft">Coming soon</Badge>
                  </div>
                )
              )}
            </div>

            {menu.footerLink && (
              <div className="pt-2 border-t border-line-dark/40">
                <AppLink
                  href={menu.footerLink.href}
                  onClick={onLinkClick}
                  className="inline-flex items-center min-h-[44px] py-2 text-sm font-semibold text-silver hover:text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 rounded"
                >
                  <span>{menu.footerLink.text}</span>
                </AppLink>
              </div>
            )}

            {!menu.footerLink && menu.featured && (
              <div className="pt-2 border-t border-line-dark/40">
                <AppLink
                  href={menu.featured.ctaHref}
                  onClick={onLinkClick}
                  className="inline-flex items-center min-h-[44px] py-2 text-sm font-semibold text-silver hover:text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 rounded"
                >
                  <span>{menu.featured.ctaText}</span>
                </AppLink>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
