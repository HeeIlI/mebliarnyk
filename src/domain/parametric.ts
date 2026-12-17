import * as z from 'zod';
import type { Furniture } from './schema';

function integer(label: string, min: number, max: number, value: number, unit?: 'mm') {
  return {
    type: 'integer' as const,
    label,
    min,
    max,
    unit,
    default: value,
    schema: z.number().int().min(min).max(max).default(value),
  };
}

function toggle(label: string, value: boolean) {
  return { type: 'boolean' as const, label, default: value, schema: z.boolean().default(value) };
}

function choice<const Option extends string>(
  label: string,
  options: Record<Option, string>,
  value: NoInfer<Option>,
) {
  return {
    type: 'enum' as const,
    label,
    options,
    default: value,
    schema: z.enum(Object.keys(options) as Option[]).default(value),
  };
}

function slot(label: string, defaultMaterialId: string) {
  return { label, defaultMaterialId };
}

export type ParametricParameter =
  ReturnType<typeof integer> | ReturnType<typeof toggle> | ReturnType<typeof choice>;

function model<
  const Params extends Record<string, ParametricParameter>,
  const Slots extends Record<string, ReturnType<typeof slot>>,
>(parameters: Params, materialSlots: Slots, mount: Furniture['mount'] = 'floor') {
  const shape = Object.fromEntries(
    Object.entries(parameters).map(([key, { schema }]) => [key, schema]),
  ) as { [Key in keyof Params]: Params[Key]['schema'] };
  return { parameters, materialSlots, mount, paramsSchema: z.strictObject(shape) };
}

function defineParametricGenerators() {
  const wood = slot('Корпус', 'wood-oak');
  const frame = slot('Каркас', 'wood-oak');
  const front = slot('Фасади', 'wood-oak');
  const fabric = slot('Оббивка', 'fabric-neutral');
  const metal = slot('Металеві деталі', 'metal-black');
  const glass = slot('Скло', 'glass-clear');
  const ceramic = slot('Кераміка', 'ceramic-white');
  const white = slot('Корпус', 'plastic-white');
  const tableTop = slot('Стільниця', 'wood-oak');
  const worktop = slot('Робоча поверхня', 'stone-light');
  const light = slot('Світна поверхня', 'light-warm');

  const upholstered = { upholstery: fabric, legs: slot('Ніжки', 'wood-oak') };
  const storage = { body: wood, fronts: front, handles: slot('Ручки', 'metal-black') };
  const bedding = {
    frame,
    mattress: slot('Матрац', 'fabric-white'),
    bedding: slot('Постіль', 'fabric-neutral'),
  };
  const tableSlots = { top: tableTop, legs: upholstered.legs };
  const appliance = { body: white, trim: metal };
  const lamp = { body: metal, diffuser: light };
  const plumbing = { body: ceramic, fittings: metal };

  const arms = choice(
    'Підлокітники',
    { both: 'Обидва', left: 'Лівий', right: 'Правий', none: 'Без підлокітників' },
    'both',
  );
  const legs = choice('Ніжки', { none: 'Без ніжок', wood: 'Дерев’яні', metal: 'Металеві' }, 'wood');
  const cushions = toggle('Подушки', true);
  const upholsteredShape = { arms, legs, cushions };
  const sofa = { seats: integer('Кількість місць', 1, 5, 3), ...upholsteredShape };
  const edge = integer('Радіус заокруглення', 0, 80, 4, 'mm');
  const drawers = integer('Кількість шухляд', 0, 8, 3);
  const doors = integer('Кількість дверцят', 1, 6, 2);
  const shelves = integer('Кількість полиць', 1, 10, 4);
  const panels = integer('Кількість секцій', 1, 6, 2);
  const stools = { 'seat-height-mm': integer('Висота сидіння', 350, 900, 650, 'mm') };
  const tableShape = { 'top-thickness-mm': integer('Товщина стільниці', 20, 60, 30, 'mm'), legs };
  const round = toggle('Кругла форма', false);
  const shade = choice(
    'Форма плафона',
    { dome: 'Купол', cylinder: 'Циліндр', globe: 'Куля' },
    'dome',
  );
  const diningTable = model({ ...tableShape, round }, tableSlots);
  const pendant = model(
    { shade, 'drop-mm': integer('Довжина підвісу', 100, 2000, 400, 'mm') },
    lamp,
    'ceiling',
  );

  return {
    sofa: model(sofa, upholstered),
    'sofa-corner': model(
      { ...sofa, chaise: choice('Сторона шезлонга', { left: 'Ліва', right: 'Права' }, 'left') },
      upholstered,
    ),
    armchair: model(upholsteredShape, upholstered),
    pouf: model({ round: toggle('Кругла форма', true), edge }, { upholstery: fabric }),
    bed: model(
      { headboard: toggle('Узголів’я', true), pillows: integer('Кількість подушок', 0, 4, 2) },
      bedding,
    ),
    'bunk-bed': model(
      { ladder: choice('Сторона драбини', { left: 'Ліва', right: 'Права' }, 'right') },
      bedding,
    ),
    'kids-bed': model({ guard: toggle('Захисний бортик', true) }, bedding),
    crib: model({ slats: integer('Кількість рейок на бік', 4, 24, 10) }, bedding),
    nightstand: model({ drawers: integer('Кількість шухляд', 0, 4, 2), edge }, storage),
    dresser: model({ drawers, edge }, storage),
    wardrobe: model({ doors, drawers }, storage),
    'wardrobe-sliding': model(
      { panels, mirror: toggle('Дзеркальна секція', false) },
      { ...storage, mirror: glass },
    ),
    shelf: model({ shelves, brackets: toggle('Кронштейни', false) }, { body: wood }),
    bookcase: model(
      { shelves, backing: toggle('Задня стінка', true) },
      { body: wood, back: slot('Задня стінка', 'wood-oak') },
    ),
    'tv-stand': model({ doors, drawers }, storage),
    sideboard: model({ doors, drawers }, storage),
    desk: model(
      { ...tableShape, drawers: integer('Кількість шухляд', 0, 4, 1) },
      { ...tableSlots, fronts: front },
    ),
    'office-chair': model(
      { arms, 'seat-height-mm': integer('Висота сидіння', 350, 600, 450, 'mm') },
      { upholstery: fabric, base: metal },
    ),
    'dining-table': diningTable,
    'coffee-table': model(
      { ...tableShape, round, shelf: toggle('Нижня полиця', false) },
      tableSlots,
    ),
    chair: model(
      {
        arms: toggle('Підлокітники', false),
        'seat-height-mm': integer('Висота сидіння', 350, 550, 450, 'mm'),
      },
      upholstered,
    ),
    'bar-stool': model({ ...stools, backrest: toggle('Спинка', true), round }, upholstered),
    'kitchen-base': model({ doors, drawers }, { ...storage, worktop }),
    'kitchen-wall': model({ doors, shelves }, storage, 'wall'),
    'kitchen-tall': model({ doors, shelves, drawers }, storage),
    'kitchen-island': model(
      { drawers, doors, overhang: toggle('Виступ стільниці', true) },
      { ...storage, worktop },
    ),
    fridge: model({ doors: integer('Кількість дверцят', 1, 4, 2) }, appliance),
    stove: model(
      { burners: integer('Кількість конфорок', 2, 6, 4) },
      { ...appliance, door: glass },
    ),
    oven: model({ racks: integer('Кількість решіток', 1, 5, 2) }, { ...appliance, door: glass }),
    dishwasher: model({ integrated: toggle('Вбудований фасад', false) }, { ...appliance, front }),
    washer: model(
      { controls: choice('Розташування панелі', { top: 'Зверху', front: 'Спереду' }, 'front') },
      { ...appliance, door: glass },
    ),
    'sink-vanity': model(
      { drawers, bowls: integer('Кількість чаш', 1, 2, 1) },
      { ...storage, sink: ceramic, fittings: metal },
    ),
    toilet: model(
      { tank: toggle('Видимий бачок', true) },
      { ...plumbing, seat: slot('Сидіння', 'plastic-white') },
    ),
    bathtub: model({ freestanding: toggle('Окремо встановлена ванна', false), edge }, plumbing),
    shower: model({ panels, tray: toggle('Піддон', true) }, { ...plumbing, glass }),
    radiator: model(
      { sections: integer('Кількість секцій', 2, 24, 8) },
      { body: slot('Корпус', 'metal-white') },
      'wall',
    ),
    rug: model(
      { round, fringe: toggle('Бахрома', false) },
      { pile: slot('Ворс', 'fabric-neutral') },
    ),
    curtain: model(
      { panels, folds: integer('Кількість складок на секцію', 2, 24, 8) },
      { fabric: slot('Тканина', 'fabric-neutral'), rail: metal },
      'wall',
    ),
    mirror: model({ round, framed: toggle('Рама', true) }, { frame, mirror: glass }, 'wall'),
    'wall-art': model(
      { framed: toggle('Рама', true) },
      { frame, artwork: slot('Полотно', 'fabric-white') },
      'wall',
    ),
    plant: model(
      { stems: integer('Кількість стебел', 3, 24, 9) },
      { pot: slot('Горщик', 'ceramic-white'), leaves: slot('Листя', 'leaf-green') },
    ),
    'lamp-floor': model({ shade }, lamp),
    'lamp-table': model({ shade }, lamp),
    'lamp-pendant': pendant,
    'lamp-chandelier': pendant,
    'lamp-spot': model(
      { 'beam-angle': integer('Кут світлового пучка', 10, 90, 36) },
      lamp,
      'ceiling',
    ),
    'lamp-track': model({ spots: integer('Кількість спотів', 1, 12, 4) }, lamp, 'ceiling'),
    'lamp-wall': model({ shade, uplight: toggle('Світло вгору', false) }, lamp, 'wall'),
    table: diningTable,
    custom: model({ edge }, { body: wood }),
  } as const;
}

export const parametricGenerators = /* @__PURE__ */ defineParametricGenerators();

export type ParametricGeneratorId = keyof typeof parametricGenerators;

export function getParametricGenerator(id: string) {
  return Object.hasOwn(parametricGenerators, id)
    ? parametricGenerators[id as ParametricGeneratorId]
    : undefined;
}
