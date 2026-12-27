import React from 'react';
import { RequireStage } from './RequireStage.js';

export function RequireAuth(): React.JSX.Element | null {
  return <RequireStage stage="authenticated" redirectTo="/login" />;
}
