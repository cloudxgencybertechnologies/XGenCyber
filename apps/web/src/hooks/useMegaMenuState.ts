'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';

export type MegaMenuKey = 'services' | 'company' | 'resources';

export function useMegaMenuState() {
  const [activeMenu, setActiveMenu] = useState<MegaMenuKey | null>(null);
  const pathname = usePathname();

  const navContainerRef = useRef<HTMLElement>(null);
  const servicesTriggerRef = useRef<HTMLButtonElement>(null);
  const companyTriggerRef = useRef<HTMLButtonElement>(null);
  const resourcesTriggerRef = useRef<HTMLButtonElement>(null);

  const servicesPanelRef = useRef<HTMLDivElement>(null);
  const companyPanelRef = useRef<HTMLDivElement>(null);
  const resourcesPanelRef = useRef<HTMLDivElement>(null);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openedByHoverTimeRef = useRef<number>(0);
  const lastHoveredMenuRef = useRef<MegaMenuKey | null>(null);
  const pendingFocusMenuRef = useRef<MegaMenuKey | null>(null);

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleCloseTimer = useCallback(() => {
    cancelCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  }, [cancelCloseTimer]);

  const handlePointerEnterTrigger = (key: MegaMenuKey, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') {
      cancelCloseTimer();
      if (activeMenu !== key) {
        openedByHoverTimeRef.current = Date.now();
        lastHoveredMenuRef.current = key;
        setActiveMenu(key);
      }
    }
  };

  const handlePointerEnterPanel = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') {
      cancelCloseTimer();
    }
  };

  const handlePointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') {
      scheduleCloseTimer();
    }
  };

  const handleTriggerClick = (key: MegaMenuKey) => {
    if (lastHoveredMenuRef.current === key && Date.now() - openedByHoverTimeRef.current < 300) {
      cancelCloseTimer();
      setActiveMenu(key);
      return;
    }
    cancelCloseTimer();
    setActiveMenu((prev) => (prev === key ? null : key));
  };

  const handleLinkClick = () => {
    cancelCloseTimer();
    setActiveMenu(null);
  };

  const handleBlur = (e: React.FocusEvent) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (navContainerRef.current && nextTarget && !navContainerRef.current.contains(nextTarget)) {
      cancelCloseTimer();
      setActiveMenu(null);
    }
  };

  // Close when pathname changes
  useEffect(() => {
    cancelCloseTimer();
    setActiveMenu(null);
  }, [pathname, cancelCloseTimer]);

  // Escape key closes and returns focus to the active menu trigger
  useEffect(() => {
    if (!activeMenu) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelCloseTimer();
        const current = activeMenu;
        setActiveMenu(null);
        if (current === 'services') servicesTriggerRef.current?.focus();
        else if (current === 'company') companyTriggerRef.current?.focus();
        else if (current === 'resources') resourcesTriggerRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeMenu, cancelCloseTimer]);

  // Outside pointerdown closes
  useEffect(() => {
    if (!activeMenu) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (navContainerRef.current && target && !navContainerRef.current.contains(target)) {
        cancelCloseTimer();
        setActiveMenu(null);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [activeMenu, cancelCloseTimer]);

  const getPanelRef = useCallback((key: MegaMenuKey) => {
    if (key === 'services') return servicesPanelRef;
    if (key === 'company') return companyPanelRef;
    return resourcesPanelRef;
  }, []);

  const focusFirstRealLink = useCallback(
    (key: MegaMenuKey) => {
      const panel = getPanelRef(key).current;
      if (!panel) return;
      const targetLink =
        panel.querySelector<HTMLAnchorElement>('[data-menu-items] a[href]') ||
        panel.querySelector<HTMLAnchorElement>('a[href]');
      targetLink?.focus();
    },
    [getPanelRef]
  );

  // Focus the first real link when opened by ArrowDown
  useEffect(() => {
    if (activeMenu && pendingFocusMenuRef.current === activeMenu) {
      pendingFocusMenuRef.current = null;
      focusFirstRealLink(activeMenu);
    }
  }, [activeMenu, focusFirstRealLink]);

  const handleTriggerKeyDown = (key: MegaMenuKey, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      cancelCloseTimer();
      setActiveMenu((prev) => (prev === key ? null : key));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      cancelCloseTimer();
      if (activeMenu !== key) {
        pendingFocusMenuRef.current = key;
        setActiveMenu(key);
      } else {
        focusFirstRealLink(key);
      }
    }
  };

  return {
    activeMenu,
    setActiveMenu,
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
  };
}
