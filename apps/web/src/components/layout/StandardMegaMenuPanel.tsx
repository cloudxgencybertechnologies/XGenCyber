import React from 'react';
import AppLink from '../AppLink';
import { Container } from '../ui/Container';
import { Badge } from '../ui/Badge';
import { getServiceIcon } from '../../lib/serviceIcons';
import type { NavMenuDefinition, NavMenuItem } from '../../lib/navMenus';

export interface StandardMegaMenuPanelProps {
  isOpen: boolean;
  menu: NavMenuDefinition;
  panelRef?: React.RefObject<HTMLDivElement | null>;
  onPointerEnter?: (e: React.PointerEvent) => void;
  onPointerLeave?: (e: React.PointerEvent) => void;
  onLinkClick?: () => void;
}

export function StandardMegaMenuPanel({
  isOpen,
  menu,
  panelRef,
  onPointerEnter,
  onPointerLeave,
  onLinkClick,
}: StandardMegaMenuPanelProps) {
  const renderItem = (item: NavMenuItem) => {
    const IconComp = getServiceIcon(item.iconKey);
    const iconElement = (
      <div className="w-8 h-8 rounded-full bg-charcoal border border-line-dark flex items-center justify-center text-red flex-shrink-0 mt-0.5">
        <IconComp className="w-4 h-4" aria-hidden="true" />
      </div>
    );

    if (item.href) {
      return (
        <div key={item.label} className="border-b border-line-dark/40 pb-2">
          <AppLink
            href={item.href}
            onClick={onLinkClick}
            className="group flex items-start gap-3 p-1.5 -mx-1.5 rounded-md hover:bg-charcoal/80 focus:bg-charcoal/80 focus:outline-none focus:ring-2 focus:ring-silver transition-colors"
          >
            {iconElement}
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-medium text-silver group-hover:text-white transition-colors">
                {item.label}
              </div>
              <div className="text-xs text-steel line-clamp-2 mt-0.5">{item.description}</div>
            </div>
          </AppLink>
        </div>
      );
    }

    return (
      <div key={item.label} className="border-b border-line-dark/40 pb-2">
        <div
          data-coming-soon="true"
          className="flex items-start gap-3 p-1.5 -mx-1.5 rounded-md"
        >
          {iconElement}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-medium text-steel">{item.label}</span>
              <Badge variant="silver-soft">Coming soon</Badge>
            </div>
            <div className="text-xs text-steel line-clamp-2 mt-0.5">{item.description}</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      ref={panelRef}
      id={menu.panelId}
      hidden={!isOpen}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className={`absolute top-full inset-x-0 bg-carbon border-b border-line-dark shadow-2xl z-50 max-h-[calc(100vh-4rem)] sm:max-h-[calc(100vh-5rem)] overflow-y-auto ${!isOpen ? 'hidden' : ''}`}
    >
      <Container className="py-8">
        <div className="grid grid-cols-12 gap-8">
          {/* Left column (3 cols): charcoal featured block */}
          <div className="col-span-12 lg:col-span-3 bg-charcoal/80 rounded-lg p-5 border border-line-dark flex flex-col justify-between">
            <div>
              <div className="text-xs font-mono font-semibold uppercase tracking-wider text-steel mb-3 pb-2 border-b border-line-dark">
                {menu.featured.title}
              </div>
              <p className="text-xs sm:text-sm text-silver leading-relaxed">{menu.featured.text}</p>
            </div>
            <div className="mt-6 pt-4 border-t border-line-dark">
              <AppLink
                href={menu.featured.ctaHref}
                onClick={onLinkClick}
                className="inline-flex items-center justify-center font-medium bg-red text-white hover:bg-red-hover text-xs px-3 py-1.5 rounded-btn min-h-[36px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-silver focus-visible:ring-offset-2 focus-visible:ring-offset-carbon"
              >
                {menu.featured.ctaText}
              </AppLink>
            </div>
          </div>

          {/* Right area (9 cols): 2 cols x 3 rows */}
          <div className="col-span-12 lg:col-span-9 flex flex-col justify-between">
            <div data-menu-items className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
              {menu.items.map((item) => renderItem(item))}
            </div>

            {menu.footerLink && (
              <div className="mt-8 pt-4 border-t border-line-dark flex justify-end">
                <AppLink
                  href={menu.footerLink.href}
                  onClick={onLinkClick}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-silver hover:text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 rounded"
                >
                  <span>{menu.footerLink.text}</span>
                </AppLink>
              </div>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}
