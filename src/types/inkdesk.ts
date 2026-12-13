export type ThemePreset = 'light' | 'dark' | 'blue' | 'purple' | 'neutral' | 'system';

export type PaperPattern =
  | 'blank'
  | 'ruled'
  | 'wide-ruled'
  | 'narrow-ruled'
  | 'grid'
  | 'small-grid'
  | 'large-grid'
  | 'dotted'
  | 'isometric'
  | 'engineering';

export type PageTemplateId =
  | 'blank'
  | 'ruled'
  | 'college-ruled'
  | 'wide-ruled'
  | 'narrow-ruled'
  | 'grid'
  | 'engineering'
  | 'dotted'
  | 'isometric'
  | 'music-manuscript'
  | 'maths-working'
  | 'cornell-notes'
  | 'lesson-plan'
  | 'meeting-notes'
  | 'todo-list'
  | 'weekly-planner'
  | 'daily-planner';

export type PageSortBy = 'custom' | 'created' | 'modified' | 'az';
export type InterfaceDensity = 'comfortable' | 'compact';

export type PageSizePreset = 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal' | 'Tabloid' | 'custom' | 'infinite';

export type PageOrientation = 'portrait' | 'landscape';

export interface PaperConfig {
  colour: string;
  pattern: PaperPattern;
  spacing: number; // in page units (96 units = 1 inch)
  lineColour: string;
  lineOpacity?: number; // 0.2 .. 1.0 contrast control
}

export interface Notebook {
  id: string;
  title: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Section {
  id: string;
  notebookId: string;
  title: string;
  order: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Page {
  id: string;
  sectionId: string;
  title: string;
  description: string;
  order: number;
  favourite: boolean;
  size: PageSizePreset;
  customWidth?: number;
  customHeight?: number;
  orientation: PageOrientation;
  paper: PaperConfig;
  template: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Size2D {
  width: number;
  height: number;
}

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist?: number;
  time: number;
}

export type ElementType =
  | 'stroke'
  | 'shape'
  | 'text'
  | 'equation'
  | 'table'
  | 'bookmark'
  | 'page-break'
  | 'image'
  | 'media'
  | 'attachment'
  | 'printout';

export interface BaseElement {
  id: string;
  pageId: string;
  type: ElementType;
  position: Point2D;
  size: Size2D;
  rotation: number;
  layerOrder: number;
  groupId: string | null;
  createdAt: number;
  updatedAt: number;
}

export type PenToolKind =
  | 'ballpoint'
  | 'fountain'
  | 'fineliner'
  | 'brush'
  | 'pencil'
  | 'calligraphy'
  | 'highlighter'
  | 'custom';

export type ActiveCanvasTool =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'hand'
  | 'select'
  | 'text'
  | 'shape'
  | 'pointer'
  | 'laser';

export type SelectionMode = 'lasso' | 'rect';
export type EraserMode = 'stroke' | 'partial' | 'object';
export type EraserTarget = 'all' | 'highlighter';
export type FingerAction = 'draw' | 'erase' | 'pan' | 'select';
export type StrokeInputType = 'pen' | 'mouse' | 'touch';

export type ShapeKind =
  | 'line'
  | 'arrow'
  | 'connector'
  | 'rectangle'
  | 'square'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'polygon'
  | 'star'
  | 'curve'
  | 'freeform'
  | 'speech-bubble'
  | 'callout'
  | 'arc';

export type ShapePortName = 'center' | 'top' | 'right' | 'bottom' | 'left';

export interface ConnectorEndpointAnchor {
  elementId: string;
  port: ShapePortName;
}

export interface ShapeDataPayload {
  // Normalized or page-unit relative points depending on shapeKind:
  // For line/arrow/connector/curve: start & end in page units { x1, y1, x2, y2, cx?, cy? }
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  // For freeform: points relative to position (0..width, 0..height) or page points
  points?: Point2D[];
  // For polygon
  sides?: number;
  // For arc (compass)
  startAngleDeg?: number;
  endAngleDeg?: number;
  // For connector attachments
  startAnchor?: ConnectorEndpointAnchor | null;
  endAnchor?: ConnectorEndpointAnchor | null;
  // For callout / speech-bubble text
  label?: string;
}

export interface StrokeElement extends BaseElement {
  type: 'stroke';
  tool: PenToolKind;
  colour: string;
  width: number; // in page units
  opacity: number;
  points: StrokePoint[];
  smoothing?: number;
  pressureSensitivity?: number;
  inputType?: StrokeInputType;
}

export interface FavouritePenPreset {
  id: string;
  label: string;
  tool: Exclude<PenToolKind, 'highlighter'>;
  colour: string;
  width: number;
  opacity: number;
  pressureSensitivity: number;
  smoothing: number;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shapeKind: ShapeKind;
  strokeColour: string;
  fillColour: string;
  strokeWidth: number;
  opacity: number;
  data: ShapeDataPayload;
}

export interface TextElement extends BaseElement {
  type: 'text';
  contentJson: Record<string, unknown>;
  plainText: string;
  backgroundColour: string;
  direction?: 'ltr' | 'rtl';
  lineSpacing?: number;
  paragraphSpacing?: number;
}

export interface EquationElement extends BaseElement {
  type: 'equation';
  latex: string;
  colour: string;
  fontSize?: number;
  backgroundColour?: string;
}

export interface TableElement extends BaseElement {
  type: 'table';
  rows: string[][];
  borderColour: string;
}

export interface BookmarkElement extends BaseElement {
  type: 'bookmark';
  label: string;
  colour: string;
}

export interface PageBreakElement extends BaseElement {
  type: 'page-break';
  label: string;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  assetId: string;
  crop?: { x: number; y: number; width: number; height: number };
}

export interface MediaElement extends BaseElement {
  type: 'media';
  assetId: string;
  mediaKind: 'audio' | 'video';
  title: string;
}

export interface AttachmentElement extends BaseElement {
  type: 'attachment';
  assetId: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
}

export interface PrintoutElement extends BaseElement {
  type: 'printout';
  assetId: string;
  pageNumber: number;
  label: string;
}

export type PageElement =
  | StrokeElement
  | ShapeElement
  | TextElement
  | EquationElement
  | TableElement
  | BookmarkElement
  | PageBreakElement
  | ImageElement
  | MediaElement
  | AttachmentElement
  | PrintoutElement;

export interface Asset {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data: Blob;
  createdAt: number;
}

export interface PdfDocument {
  id: string;
  assetId: string;
  name: string;
  pageCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface PdfAnnotation {
  id: string;
  pdfDocumentId: string;
  pageNumber: number;
  kind: string;
  colour: string;
  opacity: number;
  bounds: { x: number; y: number; width: number; height: number }; // PDF page units
  payload: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface RulerState {
  visible: boolean;
  x: number; // center X in page units
  y: number; // center Y in page units
  angleDeg: number;
  lengthCm: number;
}

export interface ProtractorState {
  visible: boolean;
  x: number; // origin X in page units
  y: number; // origin Y in page units
  angleDeg: number;
  radiusCm: number;
}

export interface CompassState {
  visible: boolean;
  x: number; // center X in page units
  y: number; // center Y in page units
  radiusCm: number;
  armAngleDeg: number;
}

export interface AppSettings {
  id: 'app-settings';
  schemaVersion: number;
  theme: ThemePreset;
  customAccent: string;
  defaultPenColour: string;
  defaultPenWidth: number;
  activeTool?: ActiveCanvasTool;
  activePenStyle?: Exclude<PenToolKind, 'highlighter'>;
  penOpacity?: number;
  penPressureSensitivity?: number;
  penSmoothing?: number;
  highlighterColour?: string;
  highlighterWidth?: number;
  highlighterOpacity?: number;
  eraserMode?: EraserMode;
  eraserSize?: number;
  eraserTarget?: EraserTarget;
  selectionMode?: SelectionMode;
  activeShapeKind?: ShapeKind;
  shapeStrokeColour?: string;
  shapeFillColour?: string;
  shapeStrokeWidth?: number;
  shapeOpacity?: number;
  snapToGrid?: boolean;
  alignmentGuides?: boolean;
  shapeRecognition?: boolean;
  fingerAction?: FingerAction;
  penOnlyMode?: boolean;
  favouritePens?: FavouritePenPreset[];
  sidebarOpen: boolean;
  tabStripVisible: boolean;
  ribbonVisible?: boolean;
  drawingBarVisible?: boolean;
  propertiesBarVisible?: boolean;
  thumbnailsVisible?: boolean;
  statusBarVisible?: boolean;
  interfaceDensity?: InterfaceDensity;
  pageSortBy?: PageSortBy;
  recentPageIds?: string[];
  activeNotebookId: string | null;
  activeSectionId: string | null;
  activePageId: string | null;
}

export type SaveStateKind = 'saved' | 'saving' | 'error' | 'readonly';

export interface SaveStatus {
  kind: SaveStateKind;
  message: string;
  lastSavedAt: number | null;
}

export interface PageViewportState {
  scrollLeft: number;
  scrollTop: number;
  zoom: number;
}

export type ActiveMenu = 'home' | 'insert' | 'draw' | 'view' | 'page' | 'history' | 'settings';
