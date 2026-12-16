import * as z from 'zod';

export const EntityId = z
  .string()
  .min(1)
  .max(128)
  .refine((id) => !(id in Object.prototype) && id !== 'prototype');
export type EntityId = z.infer<typeof EntityId>;
export const newId = (): EntityId => crypto.randomUUID();
