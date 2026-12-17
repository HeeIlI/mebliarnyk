import { parametricGenerators, type ParametricParameter } from '@/domain';
import { models } from '../../../public/assets/manifest.json';
import { thumbnail } from '../thumbs/thumbnail';

const buttons = [...document.querySelectorAll('button')];
const main = document.querySelector('main');
async function show(tab: number) {
  if (!main) return;
  main.replaceChildren();
  for (const [i, b] of buttons.entries()) {
    b.disabled = true;
    b.setAttribute('aria-pressed', String(i === tab));
  }
  const rows =
    tab === 2
      ? models.map(({ id, bboxMm }) => ({
          id,
          input: {
            modelId: id,
            categoryId: 'custom',
            widthMm: bboxMm.w,
            depthMm: bboxMm.d,
            heightMm: bboxMm.h,
          },
        }))
      : Object.entries(parametricGenerators).map(([id, spec]) => {
          const params = Object.fromEntries(
            Object.entries<ParametricParameter>(spec.parameters).map(([key, p]) => [
              key,
              p.type === 'enum'
                ? Object.keys(p.options).find((v) => v !== p.default)
                : p.type === 'integer'
                  ? p.max
                  : !p.default,
            ]),
          );
          const slot = Object.keys(spec.materialSlots)[0] ?? 'body';
          return {
            id,
            input: {
              categoryId: id,
              ...(tab ? { params, materials: { [slot]: 'wood-walnut' } } : {}),
            },
          };
        });
  for (const row of rows) {
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    const img = document.createElement('img');
    img.alt = row.id;
    try {
      img.src = await thumbnail(row.input);
      caption.textContent = row.id;
    } catch {
      caption.textContent = 'Помилка моделі ' + row.id;
    }
    figure.append(img, caption);
    main.append(figure);
  }
  for (const b of buttons) b.disabled = false;
}
buttons.forEach((b, i) => b.addEventListener('click', () => void show(i)));
void show(0);
