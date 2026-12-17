import { create } from 'zustand';
import type { Point, ProjectDocument } from '@/domain';
export type SaveStatus = 'saved' | 'saving' | 'error' | 'unavailable';
type ViewMode = '2d' | '3d' | 'split';
type Tool =
  | 'select'
  | 'pan'
  | 'wall'
  | 'room'
  | 'door'
  | 'window'
  | 'passage'
  | 'measure'
  | 'ceiling-zone'
  | 'calibrate';
type Mode = 'build' | 'furnish' | 'ceiling';
type Display = 'active' | 'ghost-below' | 'all';
type Preview = { id: string; position: Point } | null;
type Transient = {
  selection: string[];
  activeLevelId: string | null;
  levelDisplay: Display;
  mode: Mode;
  setActiveLevelId: (id: string) => void;
  setLevelDisplay: (display: Display) => void;
  setMode: (mode: Mode) => void;
  toggleSelect: (id: string) => void;
  hoverId: string | null;
  tool: Tool;
  viewMode: ViewMode;
  saveStatus: SaveStatus;
  dragPreview: Preview;
  scale: number;
  viewCenter: Point;
  message: string;
  select: (ids: string[]) => void;
  clearSelection: () => void;
  setHover: (id: string | null) => void;
  setTool: (tool: Tool) => void;
  setViewMode: (viewMode: ViewMode) => void;
  setSaveStatus: (saveStatus: SaveStatus) => void;
  setDragPreview: (dragPreview: Preview) => void;
  setScale: (scale: number) => void;
  setViewCenter: (viewCenter: Point) => void;
  notify: (message: string) => void;
};
export const useTransientStore = create<Transient>((set) => ({
  selection: [],
  activeLevelId: null,
  levelDisplay: 'active',
  mode: 'build',
  setActiveLevelId: (activeLevelId) =>
    set({ activeLevelId, selection: [], hoverId: null, dragPreview: null, tool: 'select' }),
  setLevelDisplay: (levelDisplay) => set({ levelDisplay }),
  setMode: (mode) => set({ mode, selection: [], tool: 'select' }),
  toggleSelect: (id) =>
    set(({ selection }) => ({
      selection: selection.includes(id)
        ? selection.filter((key) => key !== id)
        : [...selection, id],
    })),
  hoverId: null,
  tool: 'select',
  viewMode: '2d',
  dragPreview: null,
  saveStatus: 'saving',
  scale: 0.1,
  viewCenter: { x: 2100, y: 2250 },
  message: '',
  select: (ids) => set({ selection: [...new Set(ids)] }),
  clearSelection: () => set({ selection: [] }),
  setHover: (hoverId) => set({ hoverId }),
  setTool: (tool) => set({ tool }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSaveStatus: (saveStatus) => set({ saveStatus }),
  setDragPreview: (dragPreview) => set({ dragPreview }),
  setScale: (scale) => set({ scale }),
  setViewCenter: (viewCenter) => set({ viewCenter }),
  notify: (message) => set({ message }),
}));
export function reconcile(doc: ProjectDocument, reset: boolean) {
  const { selection, hoverId, dragPreview } = useTransientStore.getState();
  const level = useTransientStore.getState().activeLevelId;
  if (reset || !level || !doc.levels[level])
    useTransientStore.setState({
      activeLevelId: Object.values(doc.levels).sort((a, b) => a.order - b.order)[0]?.id ?? null,
    });
  const exists = (id: string) =>
    [
      doc.furniture,
      doc.rooms,
      doc.nodes,
      doc.walls,
      doc.openings,
      doc.ceilingZones,
      doc.underlays,
    ].some((table) => Object.hasOwn(table, id));
  if (reset) {
    useTransientStore.setState({
      selection: [],
      hoverId: null,
      tool: 'select',
      dragPreview: null,
      message: '',
    });
    return;
  }
  if (selection.some((id) => !exists(id)))
    useTransientStore.setState({ selection: selection.filter(exists) });
  if (hoverId && !exists(hoverId)) useTransientStore.setState({ hoverId: null });
  if (dragPreview && !exists(dragPreview.id)) useTransientStore.setState({ dragPreview: null });
}
