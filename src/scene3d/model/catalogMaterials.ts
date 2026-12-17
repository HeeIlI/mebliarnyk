import { z } from 'zod';
import { textures } from '../../../public/assets/manifest.json';

const files = new Set(textures.flatMap(({ files }) => Object.values(files)));
const path = z
  .string()
  .transform((file) => (file.startsWith('textures/') ? file : 'textures/' + file))
  .refine((file) => files.has(file))
  .optional();
const factor = z.number().min(0).max(1);
const size = z.number().positive();
const material = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  colorHex: z.string().regex(/^#[0-9a-f]{6}$/i),
  roughness: factor,
  metalness: factor,
  tileMm: z.object({ w: size, h: size }).optional(),
  maps: z.object({ base: path, normal: path, orm: path }).optional(),
});
export type MaterialLoader = () => Promise<unknown>;

export async function readMaterials(load: MaterialLoader, notify: (message: string) => void) {
  const index = new Map<string, z.infer<typeof material>>();
  try {
    for (const row of z.array(z.unknown()).parse(await load())) {
      const parsed = material.safeParse(row);
      if (parsed.success) index.set(parsed.data.id, parsed.data);
    }
  } catch {
    notify('Каталог матеріалів недоступний. Використано вбудовані матеріали.');
  }
  return index;
}
