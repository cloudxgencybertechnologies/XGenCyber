'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from '../AppLink';
import { Menu, X } from 'lucide-react';
import { MobileNavAccordion } from './MobileNavAccordion';
import { companyMenu as defaultCompanyMenu, resourcesMenu as defaultResourcesMenu, type NavMenuDefinition } from '../../lib/navMenus';
import { buildNavModel, type NavModel } from '../../lib/navModel';
import type { PublicServiceCard } from '@site/shared';

export interface MobileMenuProps {
  model?: NavModel;
  services?: PublicServiceCard[];
  companyMenu?: NavMenuDefinition;
  resourcesMenu?: NavMenuDefinition;
}

export function MobileMenu({
  model: modelProp,
  services,
  companyMenu: companyMenuProp,
  resourcesMenu: resourcesMenuProp,
}: MobileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const model = modelProp || buildNavModel({ services: services || [], groups: [] });
  const companyMenu = companyMenuProp ?? defaultCompanyMenu;
  const resourcesMenu = resourcesMenuProp ?? defaultResourcesMenu;

  const closeMenu = useCallback((restoreFocus = true) => {
    setIsOpen(false);
    if (restoreFocus && triggerRef.current) {
      triggerRef.current.focus();
    }
  }, []);

  // Manage body scroll lock and unmount cleanup
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Handle Escape key and focus trap
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      if (event.key === 'Tab') {
        if (!dialogRef.current) return;
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        if (event.shiftKey) {
          if (document.activeElement === first) {
            event.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closeMenu]);

  return (
    <div className="lg:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls="mobile-menu-dialog"
        aria-label={isOpen ? 'Close menu' : 'Open menu'}
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center justify-center w-11 h-11 p-2 rounded-md text-silver hover:text-white hover:bg-charcoal focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon transition-colors"
      >
        {isOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
      </button>

      {isOpen &&
        mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dialogRef}
            id="mobile-menu-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation Menu"
            className="fixed inset-0 top-[65px] sm:top-[81px] z-50 bg-carbon flex flex-col p-6 overflow-y-auto border-t border-line-dark animate-in fade-in duration-200 overflow-x-hidden"
          >
            <div className="flex flex-col gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-steel py-1">
                Navigation
              </div>

              {/* Services Accordion */}
              <MobileNavAccordion
                servicesModel={model}
                onLinkClick={() => closeMenu(false)}
              />

              {/* Company Accordion */}
              <MobileNavAccordion
                menu={companyMenu}
                onLinkClick={() => closeMenu(false)}
              />

              {/* Resources Accordion */}
              <MobileNavAccordion
                menu={resourcesMenu}
                onLinkClick={() => closeMenu(false)}
              />

              <Link
                href="/contact"
                onClick={() => closeMenu(false)}
                className="flex items-center min-h-[44px] text-lg font-medium text-silver hover:text-white transition-colors py-3 border-b border-line-dark/40 focus:outline-none focus:ring-2 focus:ring-silver rounded"
              >
                Contact
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-line-dark">
              <Link
                href="/contact"
                onClick={() => closeMenu(false)}
                className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-3 rounded-md bg-red text-white text-base font-medium hover:bg-red-hover focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon transition-colors"
              >
                Get in Touch
              </Link>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
