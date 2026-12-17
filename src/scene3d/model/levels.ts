import { metersToMm, mmToMeters, type ProjectDocument } from '@/domain';
import { insidePolygon, roomCeilingHeightMm, roomFloorPolygon } from '@/geometry';
import type { Preset } from './camera';
export function visibleLevels(
  doc: ProjectDocument,
  id: string | null,
  mode: 'all' | 'active' | 'ghost-below',
) {
  const levels = Object.values(doc.levels).sort((a, b) => a.order - b.order);
  const index = Math.max(
    0,
    levels.findIndex((level) => level.id === id),
  );
  return levels.flatMap((level, i) => {
    const ghost = mode === 'ghost-below' && i === index - 1;
    return mode === 'all' || index === i || ghost ? [{ level, ghost, upper: i > index }] : [];
  });
}
export function showCeiling(y: number, elevation: number, heightMm: number, preset: Preset) {
  return preset !== 'top' && y < elevation + mmToMeters(heightMm);
}

type CameraPosition = { x: number; y: number; z: number };
const roomFootprints = new WeakMap<ProjectDocument, ReturnType<typeof buildFootprints>>();

function buildFootprints(doc: ProjectDocument) {
  return Object.values(doc.rooms).map((room) => ({
    id: room.id,
    levelId: room.levelId,
    height: mmToMeters(roomCeilingHeightMm(doc, room.id)),
    polygon: roomFloorPolygon(doc, room.id),
  }));
}

export function cameraRoom(doc: ProjectDocument, levelId: string, camera: CameraPosition) {
  const level = doc.levels[levelId];
  if (!level) return undefined;
  const height = camera.y - mmToMeters(level.elevationMm);
  if (height < 0) return undefined;
  const point = { x: metersToMm(camera.x), y: metersToMm(camera.z) };
  const footprints = roomFootprints.get(doc) ?? buildFootprints(doc);
  roomFootprints.set(doc, footprints);
  return footprints.find(
    (room) =>
      room.levelId === levelId && height < room.height && insidePolygon(room.polygon, point),
  )?.id;
}

export function hideUpper(
  doc: ProjectDocument,
  activeLevelId: string | null,
  camera: CameraPosition,
) {
  return activeLevelId !== null && cameraRoom(doc, activeLevelId, camera) !== undefined;
}
