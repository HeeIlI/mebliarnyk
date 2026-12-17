import { useLayoutEffect, useRef } from 'react';
import { extend, useFrame, useThree } from '@react-three/fiber';
import { DirectionalLight, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Bounds } from '@/geometry';
import { fitSunShadow, renderPresets, type RenderQuality } from './model/lighting';

extend({ DirectionalLight });

export function Lighting({
  bounds,
  heightMm,
  quality,
}: {
  bounds: Bounds;
  heightMm: number;
  quality: RenderQuality;
}) {
  const sun = useRef<DirectionalLight>(null);
  const get = useThree((state) => state.get);
  const preset = renderPresets[quality];
  useFrame(({ gl, viewport }) => {
    if (sun.current) sun.current.shadow.radius = gl.getPixelRatio() < viewport.dpr ? 0 : 2;
  });

  useLayoutEffect(() => {
    const { gl, scene, invalidate } = get();
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room);
    room.dispose();
    pmrem.dispose();
    scene.environment = environment.texture;
    invalidate();
    return () => {
      scene.environment = null;
      environment.dispose();
    };
  }, [get]);

  useLayoutEffect(() => {
    const { gl, scene, invalidate } = get();
    gl.toneMappingExposure = preset.exposure;
    scene.environmentIntensity = preset.environment;
    const light = sun.current;
    if (!light) return;
    const { target, position, radius } = fitSunShadow(bounds, heightMm);
    light.position.set(...position);
    light.target.position.set(...target);
    light.target.updateMatrixWorld();
    const { shadow } = light;
    shadow.mapSize.setScalar(preset.shadowSize);
    shadow.normalBias = 0.015;
    shadow.bias = -0.0002;
    shadow.radius = 2;
    const { camera } = shadow;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = 0.05;
    camera.far = radius * 4;
    camera.updateProjectionMatrix();
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [bounds, heightMm, get, preset]);

  return <directionalLight ref={sun} castShadow intensity={2.6} />;
}
