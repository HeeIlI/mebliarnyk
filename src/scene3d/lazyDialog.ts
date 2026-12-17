import { lazy } from 'react';
export const RenderDialog = lazy(async () => ({
  default: (await import('./RenderDialog')).RenderDialog,
}));
