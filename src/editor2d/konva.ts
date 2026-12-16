// Register only the shapes the editor uses. Keep filters and other renderers out of the bundle.
import Konva from 'konva/lib/Core';
import 'konva/lib/shapes/Rect';
import 'konva/lib/shapes/Line';
import 'konva/lib/shapes/Text';
import 'konva/lib/shapes/Transformer';
Konva.pixelRatio = Math.min(globalThis.devicePixelRatio || 1, 2);
export {
  Layer,
  Stage,
  Rect,
  Line,
  Shape,
  Text,
  Group,
  Transformer,
} from 'react-konva/lib/ReactKonvaCore';
