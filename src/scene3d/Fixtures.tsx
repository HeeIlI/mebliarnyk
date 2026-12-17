import { viewPosition } from './renderStill';
import { useLayoutEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PointLight, SpotLight, Vector3, RectAreaLight, Group } from 'three';
import { mmToMeters as m, type ProjectDocument } from '@/domain';
import { ceilingZonePolygon, roomCeilingHeightMm, roomAt } from '@/geometry';
import { useTransientStore } from '@/state';
import { budgetFixtureLights, nearestFixtures } from './model/fixtureLights';
import { cameraRoom, hideUpper, type visibleLevels } from './model/levels';
import { track } from './model/ready';

function switchLamp(lamp: PointLight | SpotLight, enabled: boolean, visible: boolean) {
  lamp.visible = visible;
  if (lamp.castShadow === enabled) return;
  if (!enabled) {
    lamp.shadow.dispose();
    lamp.shadow.map = null;
    lamp.shadow.mapPass = null;
  }
  lamp.castShadow = enabled;
}

function switchStrip(group: Group, lamp: RectAreaLight, visible: boolean, ready: boolean) {
  if (lamp.visible === visible) return;
  lamp.visible = visible;
  if (visible && ready) group.add(lamp);
  else group.remove(lamp);
}

export function Fixtures({
  doc,
  levels,
  activeLevelId,
  evening,
}: {
  doc: ProjectDocument;
  levels: ReturnType<typeof visibleLevels>;
  activeLevelId: string | null;
  evening: boolean;
}) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const shown = useMemo(() => levels.filter((level) => !level.ghost), [levels]);
  const { group, lights, strips, stripState, previous } = useMemo(() => {
    const group = new Group();
    const eligible = new Set(shown.map(({ level }) => level.id));
    const lights = Object.values(doc.furniture)
      .filter((f) => eligible.has(f.levelId) && f.categoryId.startsWith('lamp-') && !f.hidden)
      .map((f) => {
        const spot = f.categoryId === 'lamp-spot' || f.categoryId === 'lamp-track';
        const lamp = spot ? new SpotLight() : new PointLight();
        const level = doc.levels[f.levelId];
        lamp.position.set(
          m(f.position.x),
          m(
            (level?.elevationMm ?? 0) +
              f.elevationMm +
              (f.mount === 'ceiling' ? -15 : f.heightMm * 0.8),
          ),
          m(f.position.y),
        );
        lamp.color.set(evening ? '#ffb570' : '#fff1de');
        lamp.intensity = (evening ? 8 : 4) * (spot ? 3 : 1);
        lamp.distance = 6;
        lamp.visible = false;
        if (lamp instanceof SpotLight) {
          lamp.angle = (Number(f.params?.['beam-angle'] ?? 36) * Math.PI) / 360;
          lamp.penumbra = 0.45;
          lamp.target.position.copy(lamp.position).y -= 1;
          group.add(lamp.target);
        }
        group.add(lamp);
        const roomId =
          f.categoryId === 'lamp-chandelier' ? roomAt(doc, f.levelId, f.position) : undefined;
        return { lamp, position: lamp.position, levelId: f.levelId, roomId };
      });
    const strips: { lamp: RectAreaLight; levelId: string; position: Vector3 }[] = [];
    for (const zone of Object.values(doc.ceilingZones)) {
      const room = doc.rooms[zone.roomId];
      if (!room || !zone.lightStrip || !eligible.has(room.levelId)) continue;
      const y = m(
        (doc.levels[room.levelId]?.elevationMm ?? 0) +
          roomCeilingHeightMm(doc, zone.roomId) -
          zone.dropMm,
      );
      const points = ceilingZonePolygon(doc, zone.id);
      for (const [i, p] of points.entries()) {
        const q = points[(i + 1) % points.length] ?? p;
        const lamp = new RectAreaLight(
          '#ffd7a6',
          evening ? 65 : 28,
          m(Math.hypot(q.x - p.x, q.y - p.y)),
          0.01,
        );
        lamp.position.set(m(p.x + q.x) / 2, y - 0.01, m(p.y + q.y) / 2);
        lamp.rotation.set(-Math.PI / 2, -Math.atan2(q.y - p.y, q.x - p.x), 0, 'YXZ');
        lamp.visible = false;
        strips.push({ lamp, levelId: room.levelId, position: lamp.position });
      }
    }
    return {
      group,
      lights,
      strips,
      stripState: { ready: false },
      previous: new Vector3(Infinity, 0, 0),
    };
  }, [doc, evening, shown]);
  useLayoutEffect(() => {
    let active = true;
    if (strips.length) {
      const pending = import('three/examples/jsm/lights/RectAreaLightUniformsLib.js')
        .then(({ RectAreaLightUniformsLib }) => {
          if (active) {
            RectAreaLightUniformsLib.init();
            stripState.ready = true;
            for (const { lamp } of strips) if (lamp.visible) group.add(lamp);
            invalidate();
          }
        })
        .catch(() => {
          if (active)
            useTransientStore.getState().notify('Не вдалося завантажити освітлення LED-стрічок.');
        });
      track(scene, pending);
    }
    return () => {
      active = false;
      stripState.ready = false;
      for (const { lamp } of lights) lamp.dispose();
      for (const { lamp } of strips) {
        group.remove(lamp);
        lamp.dispose();
      }
    };
  }, [group, lights, strips, stripState, invalidate, scene]);
  useFrame(({ camera, gl, scene: frameScene }) => {
    const eye = viewPosition(frameScene, camera);
    if (previous.equals(eye)) return;
    previous.copy(eye);
    const hide = hideUpper(doc, activeLevelId, eye);
    const visible = new Set<string>();
    let room: string | undefined;
    for (const { level, upper } of shown) {
      if (upper && hide) continue;
      visible.add(level.id);
      room = cameraRoom(doc, level.id, eye) ?? room;
    }
    const { regular, shadow } = budgetFixtureLights(lights, eye, visible, room);
    const activeLamps = new Set(regular);
    for (const light of lights) {
      const castsShadow = light === shadow;
      const { lamp } = light;
      if (castsShadow !== lamp.castShadow) gl.shadowMap.needsUpdate = true;
      switchLamp(lamp, castsShadow, castsShadow || activeLamps.has(light));
    }
    const activeStrips = new Set(nearestFixtures(strips, eye, visible).slice(0, 4));
    for (const strip of strips) {
      switchStrip(group, strip.lamp, activeStrips.has(strip), stripState.ready);
    }
  });
  return <primitive object={group} />;
}
