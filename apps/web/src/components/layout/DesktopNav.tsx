'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import AppLink from '../AppLink';
import { ChevronDown } from 'lucide-react';
import { buildNavModel, type NavModel } from '../../lib/navModel';
import type { PublicServiceCard } from '@site/shared';
import { MegaMenuPanel } from './MegaMenuPanel';
import { StandardMegaMenuPanel } from './StandardMegaMenuPanel';
import { companyMenu as defaultCompanyMenu, resourcesMenu as defaultResourcesMenu, type NavMenuDefinition } from '../../lib/navMenus';
import { useMegaMenuState } from '../../hooks/useMegaMenuState';

export interface DesktopNavProps {
  model?: NavModel;
  services?: PublicServiceCard[];
  companyMenu?: NavMenuDefinition;
  resourcesMenu?: NavMenuDefinition;
}

export function DesktopNav({
  model: modelProp,
  services,
  companyMenu: companyMenuProp,
  resourcesMenu: resourcesMenuProp,
}: DesktopNavProps) {
  const pathname = usePathname();
  const model = modelProp || buildNavModel({ services: services || [], groups: [] });
  const companyMenu = companyMenuProp ?? defaultCompanyMenu;
  const resourcesMenu = resourcesMenuProp ?? defaultResourcesMenu;

  const {
    activeMenu,
    navContainerRef,
    servicesTriggerRef,
    companyTriggerRef,
    resourcesTriggerRef,
    servicesPanelRef,
    companyPanelRef,
    resourcesPanelRef,
    handlePointerEnterTrigger,
    handlePointerEnterPanel,
    handlePointerLeave,
    handleTriggerClick,
    handleTriggerKeyDown,
    handleLinkClick,
    handleBlur,
  } = useMegaMenuState();

  const isServicesOpen = activeMenu === 'services';
  const isCompanyOpen = activeMenu === 'company';
  const isResourcesOpen = activeMenu === 'resources';

  return (
    <nav
      ref={navContainerRef}
      aria-label="Main Navigation"
      onBlur={handleBlur}
      className="flex items-center gap-1 sm:gap-2"
    >
      {/* Services Trigger */}
      <button
        ref={servicesTriggerRef}
        type="button"
        id="services-menu-button"
        aria-expanded={isServicesOpen}
        aria-controls="services-mega-menu"
        onClick={() => handleTriggerClick('services')}
        onKeyDown={(e) => handleTriggerKeyDown('services', e)}
        onPointerEnter={(e) => handlePointerEnterTrigger('services', e)}
        onPointerLeave={handlePointerLeave}
        className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon ${isServicesOpen ? 'text-white' : 'text-silver hover:text-white'}`}
      >
        <span>Services</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${isServicesOpen ? 'rotate-180 text-white' : 'text-steel'}`}
          aria-hidden="true"
        />
      </button>

      {/* Services Mega Menu Panel */}
      <MegaMenuPanel
        isOpen={isServicesOpen}
        model={model}
        panelRef={servicesPanelRef}
        onPointerEnter={handlePointerEnterPanel}
        onPointerLeave={handlePointerLeave}
        onLinkClick={handleLinkClick}
      />

      {/* Company Trigger */}
      <button
        ref={companyTriggerRef}
        type="button"
        id="company-menu-button"
        aria-expanded={isCompanyOpen}
        aria-controls="company-mega-menu"
        onClick={() => handleTriggerClick('company')}
        onKeyDown={(e) => handleTriggerKeyDown('company', e)}
        onPointerEnter={(e) => handlePointerEnterTrigger('company', e)}
        onPointerLeave={handlePointerLeave}
        className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon ${isCompanyOpen ? 'text-white' : 'text-silver hover:text-white'}`}
      >
        <span>Company</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${isCompanyOpen ? 'rotate-180 text-white' : 'text-steel'}`}
          aria-hidden="true"
        />
      </button>

      {/* Company Mega Menu Panel */}
      <StandardMegaMenuPanel
        isOpen={isCompanyOpen}
        menu={companyMenu}
        panelRef={companyPanelRef}
        onPointerEnter={handlePointerEnterPanel}
        onPointerLeave={handlePointerLeave}
        onLinkClick={handleLinkClick}
      />

      {/* Resources Trigger */}
      <button
        ref={resourcesTriggerRef}
        type="button"
        id="resources-menu-button"
        aria-expanded={isResourcesOpen}
        aria-controls="resources-mega-menu"
        onClick={() => handleTriggerClick('resources')}
        onKeyDown={(e) => handleTriggerKeyDown('resources', e)}
        onPointerEnter={(e) => handlePointerEnterTrigger('resources', e)}
        onPointerLeave={handlePointerLeave}
        className={`inline-flex items-center gap-1 px-3 py-2 text-sm font-medium transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon ${isResourcesOpen ? 'text-white' : 'text-silver hover:text-white'}`}
      >
        <span>Resources</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${isResourcesOpen ? 'rotate-180 text-white' : 'text-steel'}`}
          aria-hidden="true"
        />
      </button>

      {/* Resources Mega Menu Panel */}
      <StandardMegaMenuPanel
        isOpen={isResourcesOpen}
        menu={resourcesMenu}
        panelRef={resourcesPanelRef}
        onPointerEnter={handlePointerEnterPanel}
        onPointerLeave={handlePointerLeave}
        onLinkClick={handleLinkClick}
      />

      {/* Contact Link */}
      <AppLink
        href="/contact"
        aria-current={pathname === '/contact' ? 'page' : undefined}
        className={`px-3 py-2 text-sm font-medium transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon ${pathname === '/contact' ? 'text-white font-semibold' : 'text-silver hover:text-white'}`}
      >
        Contact
      </AppLink>
    </nav>
  );
}
