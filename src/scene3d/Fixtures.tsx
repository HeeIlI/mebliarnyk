import { useLayoutEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PointLight, SpotLight, Vector3, RectAreaLight, Group } from 'three';
import { metersToMm, mmToMeters as m, type ProjectDocument } from '@/domain';
import { roomCeilingHeightMm, roomAt } from '@/geometry';
import { useTransientStore } from '@/state';
import { track } from './model/ready';

export function Fixtures({ doc, evening }: { doc: ProjectDocument; evening: boolean }) {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const { group, lights, strips, previous } = useMemo(() => {
    const group = new Group();
    const lights = Object.values(doc.furniture)
      .filter((f) => f.categoryId.startsWith('lamp-') && !f.hidden)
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
        if (lamp instanceof SpotLight) {
          lamp.angle = (Number(f.params?.['beam-angle'] ?? 36) * Math.PI) / 360;
          lamp.penumbra = 0.45;
          lamp.target.position.copy(lamp.position).y -= 1;
          group.add(lamp.target);
        }
        group.add(lamp);
        return { lamp, f, dist: 0 };
      });
    const strips: RectAreaLight[] = [];
    for (const zone of Object.values(doc.ceilingZones)) {
      const room = doc.rooms[zone.roomId];
      if (!room || !zone.lightStrip) continue;
      const y = m(
        (doc.levels[room.levelId]?.elevationMm ?? 0) +
          roomCeilingHeightMm(doc, zone.roomId) -
          zone.dropMm,
      );
      for (const [i, p] of zone.points.entries()) {
        if (strips.length >= 4) break;
        const q = zone.points[(i + 1) % zone.points.length] ?? p;
        const lamp = new RectAreaLight(
          '#ffd7a6',
          evening ? 65 : 28,
          m(Math.hypot(q.x - p.x, q.y - p.y)),
          0.01,
        );
        lamp.position.set(m(p.x + q.x) / 2, y - 0.01, m(p.y + q.y) / 2);
        lamp.rotation.set(-Math.PI / 2, -Math.atan2(q.y - p.y, q.x - p.x), 0, 'YXZ');
        strips.push(lamp);
      }
    }
    return { group, lights, strips, previous: new Vector3(Infinity, 0, 0) };
  }, [doc, evening]);
  useLayoutEffect(() => {
    let active = true;
    if (strips.length) {
      const pending = import('three/examples/jsm/lights/RectAreaLightUniformsLib.js')
        .then(({ RectAreaLightUniformsLib }) => {
          if (active) {
            RectAreaLightUniformsLib.init();
            group.add(...strips);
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
      for (const { lamp } of lights) lamp.dispose();
      for (const strip of strips) strip.dispose();
    };
  }, [group, lights, strips, invalidate, scene]);
  useFrame(({ camera, gl }) => {
    if (previous.distanceToSquared(camera.position) < 0.0025) return;
    previous.copy(camera.position);
    const nearest = lights
      .map((light) => ({ ...light, dist: camera.position.distanceToSquared(light.lamp.position) }))
      .sort((a, b) => a.dist - b.dist);
    const chandelier = nearest.find(({ f }) => {
      if (f.categoryId !== 'lamp-chandelier') return false;
      const room = roomAt(doc, f.levelId, f.position);
      return (
        room &&
        room ===
          roomAt(doc, f.levelId, {
            x: metersToMm(camera.position.x),
            y: metersToMm(camera.position.z),
          })
      );
    });
    let count = 0;
    for (const light of nearest) {
      const shadow = light === chandelier;
      if (shadow !== light.lamp.castShadow) gl.shadowMap.needsUpdate = true;
      light.lamp.castShadow = shadow;
      light.lamp.visible = shadow || count++ < 8;
    }
  });
  return <primitive object={group} />;
}
