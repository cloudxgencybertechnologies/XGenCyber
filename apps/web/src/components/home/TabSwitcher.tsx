'use client';

import React, { useRef } from 'react';

export interface TabSwitcherProps {
  activeTab: 'security' | 'ai';
  onTabChange: (tab: 'security' | 'ai') => void;
}

export function TabSwitcher({ activeTab, onTabChange }: TabSwitcherProps) {
  const securityTabRef = useRef<HTMLButtonElement>(null);
  const aiTabRef = useRef<HTMLButtonElement>(null);

  const tabs: Array<{ id: 'security' | 'ai'; label: string; controls: string; ref: React.RefObject<HTMLButtonElement | null> }> = [
    {
      id: 'security',
      label: 'Cybersecurity Services',
      controls: 'tabpanel-security',
      ref: securityTabRef,
    },
    {
      id: 'ai',
      label: 'AI & Machine Learning',
      controls: 'tabpanel-ai',
      ref: aiTabRef,
    },
  ];

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIndex = tabs.length - 1;
    } else {
      return;
    }

    const nextTab = tabs[nextIndex];
    if (nextTab) {
      onTabChange(nextTab.id);
      nextTab.ref.current?.focus();
    }
  };

  return (
    <div className="flex justify-center mb-10">
      <div
        role="tablist"
        aria-label="Service Categories"
        className="inline-flex p-1 rounded-xl bg-silver-soft/40 border border-border"
      >
        {tabs.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={tab.ref}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={tab.controls}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onTabChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-red focus:ring-offset-2 ${
                isSelected
                  ? 'bg-white text-ink shadow-sm'
                  : 'text-slate hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
