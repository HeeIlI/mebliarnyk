export const SUPPORTED_SCHEMA_VERSION = 1;
export const MAX_COORDINATE_MM = 1_000_000;
export const MAX_FURNITURE_SIZE_MM = 20_000;
export const MAX_LEVELS = 20;
export const MAX_NODES = 4_000;
export const MAX_WALLS = 4_000;
export const MAX_ROOMS = 500;
export const MAX_ROOM_NODES = 256;
export const MAX_OPENINGS = 2_000;
export const MAX_FURNITURE = 2_000;
export const MAX_CEILING_ZONES = 1_000;
export const MAX_ZONE_NODES = 64;
export const MAX_UNDERLAYS = 20;
// Even if all items use the same currency, summation stays in safe integer range.
export const MAX_LINE_MINOR = Math.floor(Number.MAX_SAFE_INTEGER / MAX_FURNITURE);
