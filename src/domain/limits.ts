export const SUPPORTED_SCHEMA_VERSION = 0;
export const MAX_COORDINATE_MM = 1_000_000;
export const MAX_FURNITURE_SIZE_MM = 20_000;
export const MAX_FURNITURE = 2_000;
export const MAX_ROOMS = 500;
export const MAX_WALLS = MAX_ROOMS * 4;
// Even if all items use the same currency, summation stays in safe integer range.
export const MAX_LINE_MINOR = Math.floor(Number.MAX_SAFE_INTEGER / MAX_FURNITURE);
