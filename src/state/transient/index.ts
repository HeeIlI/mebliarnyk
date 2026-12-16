import { create } from 'zustand';
import type { Point, ProjectDocument } from '@/domain';
export type SaveStatus = 'saved' | 'saving' | 'error' | 'unavailable';
type ViewMode = '2d' | '3d' | 'split';
type Tool = 'select' | 'room';
type Preview = { id: string; position: Point } | null;
type Transient = {
  selection: string[];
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
  hoverId: null,
  tool: 'select',
  viewMode: '2d',
  dragPreview: null,
  saveStatus: 'saving',
  scale: 0.1,
  viewCenter: { x: 2100, y: 2250 },
  message: '',
  select: (ids) => set({ selection: ids.slice(0, 1) }),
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
  const exists = (id: string) => Object.hasOwn(doc.furniture, id) || Object.hasOwn(doc.rooms, id);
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
  const id = selection[0];
  if (id && !exists(id)) useTransientStore.setState({ selection: [] });
  if (hoverId && !exists(hoverId)) useTransientStore.setState({ hoverId: null });
  if (dragPreview && !exists(dragPreview.id)) useTransientStore.setState({ dragPreview: null });
}
