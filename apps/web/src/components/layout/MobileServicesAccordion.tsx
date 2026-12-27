'use client';

import React from 'react';
import { MobileNavAccordion } from './MobileNavAccordion';
import type { NavModel } from '../../lib/navModel';

export interface MobileServicesAccordionProps {
  model: NavModel;
  onLinkClick?: () => void;
}

export function MobileServicesAccordion({
  model,
  onLinkClick,
}: MobileServicesAccordionProps) {
  return <MobileNavAccordion servicesModel={model} onLinkClick={onLinkClick} />;
}
