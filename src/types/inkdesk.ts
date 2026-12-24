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
  | 'gel'
  | 'brush'
  | 'pencil'
  | 'calligraphy'
  | 'highlighter'
  | 'custom';

export type PenIconStyle = 'gallery' | 'outline' | 'dots';
export type PressureFeel = 'soft' | 'medium' | 'firm';
export type CustomPenTexture = 'none' | 'grain' | 'soft';
export type InkCursorStyle = 'pen-tip' | 'crosshair' | 'system';
export type PenTipMarkerStyle =
  | 'dot'
  | 'ring'
  | 'dot-in-ring'
  | 'pen-nib'
  | 'pencil-tip'
  | 'fountain-nib'
  | 'crosshair'
  | 'system'
  | 'none';
export type InkPredictionLevel = 'off' | 'light' | 'strong';
export type InkSmoothingLevel = 'off' | 'light' | 'medium' | 'strong';
export type InkDrawTiming = 'raf' | 'raw';
export type InkTrailMode = 'off' | 'natural' | 'os-sync' | 'glow';
export type InkTrailStyle = 'match-ink' | 'hairline' | 'comet' | 'glow' | 'dots' | 'os-sync';
export type InkTrailLength = 'short' | 'medium' | 'long';
export type InkTrailColourMode = 'pen' | 'custom';
export type WriteFeelApplyTo = 'board' | 'reference' | 'both';
export type WritingFeelPreset =
  | 'reference'
  | 'natural'
  | 'fast'
  | 'smooth'
  | 'custom'
  | 'fastest';

export interface WritingFeelConfig {
  preset: WritingFeelPreset;
  cursorStyle: InkCursorStyle;
  penTipMarker?: PenTipMarkerStyle;
  applyCursorToMouse: boolean;
  trailMode?: InkTrailMode;
  trailEnabled?: boolean;
  trailStyle?: InkTrailStyle;
  trailLength?: InkTrailLength;
  trailColourMode?: InkTrailColourMode;
  trailColour?: string;
  prediction: InkPredictionLevel;
  smoothing: InkSmoothingLevel;
  desynchronized: boolean;
  delegatedInkTrail: boolean;
  drawTiming: InkDrawTiming;
  performanceMode: boolean;
}

export interface CustomPenSettings {
  minWidthFactor: number; // 0.1 .. 1.0
  maxWidthFactor: number; // 1.0 .. 2.8
  pressureResponse: number; // 0 .. 1
  taper: number; // 0 .. 1
  opacity: number; // 0.1 .. 1
  smoothing: number; // 0 .. 1
  texture: CustomPenTexture;
}

export interface PenSlot {
  id: string;
  name: string;
  tool: PenToolKind;
  colour: string;
  width: number;
  opacity: number;
  nibAngleDeg?: number;
  pressureSensitivity?: number;
  smoothing?: number;
  custom?: CustomPenSettings;
}

export type ActiveCanvasTool =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'hand'
  | 'select'
  | 'text'
  | 'shape'
  | 'pointer'
  | 'line-pointer'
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
  nibAngleDeg?: number;
  customParams?: CustomPenSettings;
  pressureFeel?: PressureFeel;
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
  naturalWidth?: number;
  naturalHeight?: number;
  title?: string;
}

export interface MediaElement extends BaseElement {
  type: 'media';
  assetId: string;
  mediaKind: 'audio' | 'video';
  title: string;
  mimeType?: string;
  byteSize?: number;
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
  pdfPageWidth?: number;
  pdfPageHeight?: number;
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
  hash?: string;
}

export interface PdfDocument {
  id: string;
  assetId: string;
  name: string;
  pageCount: number;
  viewerRotation?: number; // 0 | 90 | 180 | 270
  pageRotations?: Record<number, number>; // per-page rotation offset (0 | 90 | 180 | 270)
  viewerZoom?: number;
  lastPage?: number;
  createdAt: number;
  updatedAt: number;
}

export type PdfAnnotationKind =
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'pen'
  | 'highlighter'
  | 'shape'
  | 'sticky-note'
  | 'comment';

export interface PdfAnnotation {
  id: string;
  pdfDocumentId: string;
  pageNumber: number;
  kind: PdfAnnotationKind | string;
  colour: string;
  opacity: number;
  bounds: { x: number; y: number; width: number; height: number }; // PDF page units (72 pt/in)
  payload: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export type ReferenceFileKind = 'pdf' | 'image' | 'docx' | 'xlsx';

export interface ReferenceTab {
  id: string; // matches assetId for deduplicated open tabs
  assetId: string;
  fileName: string;
  mimeType: string;
  kind: ReferenceFileKind;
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

export type SplitViewMode = 'board' | 'reference' | 'split';
export type SplitOrientation = 'horizontal' | 'vertical';
export type ActiveSplitPane = 'board' | 'reference';
export type ReferencePageLayout = 'continuous' | 'single';

export interface ReferenceVisibleGroups {
  fileTabs: boolean;
  pageBar: boolean;
  annotationTools: boolean;
  searchBar: boolean;
  thumbnails: boolean;
}

export interface SplitLayoutConfig {
  viewMode: SplitViewMode;
  orientation: SplitOrientation;
  swapped: boolean;
  dividerRatio: number; // 0.2 .. 0.8 fraction allocated to the first pane
  activePane: ActiveSplitPane;
  collapsedPane: 'none' | 'board' | 'reference';
  referenceToolsCollapsed?: boolean;
  referenceVisibleGroups?: ReferenceVisibleGroups;
  referencePageLayout?: ReferencePageLayout;
}

export interface LessonWorkspaceSnapshot {
  pages: Page[];
  elements: PageElement[];
}

export interface LessonWorkspace {
  id: string;
  name: string;
  notebookId: string;
  sectionId: string;
  activePageId: string | null;
  boardPageIds: string[];
  referenceTabs: ReferenceTab[];
  activeReferenceTabId: string | null;
  referencePageStates?: Record<
    string,
    { pageNumber: number; zoom: number; rotation: number }
  >;
  boardViewports?: Record<string, PageViewportState>;
  splitLayout: SplitLayoutConfig;
  snapshot?: LessonWorkspaceSnapshot;
  createdAt: number;
  updatedAt: number;
}

export type FloatingToolbarDock = 'float' | 'left' | 'right' | 'top' | 'bottom';

export interface FloatingToolbarConfig {
  visible: boolean;
  dock: FloatingToolbarDock;
  x: number;
  y: number;
  collapsed: boolean;
  autoHide: boolean;
}

export type ShortcutActionId =
  | 'undo'
  | 'redo'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'duplicate'
  | 'group'
  | 'ungroup'
  | 'deleteSelection'
  | 'toggleFloatingToolbar'
  | 'toggleSidebar'
  | 'toolPen'
  | 'toolHighlighter'
  | 'toolEraser'
  | 'toolSelect'
  | 'toolText'
  | 'toolShape'
  | 'toolLaser'
  | 'newPage'
  | 'exportModal'
  | 'printPage'
  | 'openSettings'
  | 'teachingMode'
  | 'toggleReferenceTools'
  | 'toggleToolsBar';

export type KeyboardShortcutsMap = Record<ShortcutActionId, string>;

export type InterfaceFontSize = 14 | 15 | 16 | 18;
export type ToolbarStyle = 'compact' | 'labelled';
export type RibbonCollapseMode = 'expanded' | 'compact' | 'hidden';
export type DrawToolbarGroupId =
  | 'write'
  | 'edit'
  | 'pens'
  | 'ink'
  | 'measure'
  | 'point'
  | 'assist'
  | 'pen-settings'
  | 'input';

export interface WorkspaceDefaultsConfig {
  pageSize: PageSizePreset;
  orientation: PageOrientation;
  customWidth?: number;
  customHeight?: number;
  paper: PaperConfig;
  defaultZoom: number;
  splitOrientation: SplitOrientation;
  splitDividerRatio: number;
}

export interface TeachingDefaultsConfig {
  autoFitOnEnter: boolean;
  showFloatingToolbarOnEnter: boolean;
  defaultBoardPaper: 'keep' | 'whiteboard' | 'graph';
  defaultPointerTool: 'laser' | 'pointer' | 'pen';
}

export interface AppSettings {
  id: 'app-settings';
  schemaVersion: number;
  theme: ThemePreset;
  customAccent: string;
  displayName?: string;
  interfaceFontSizePx?: InterfaceFontSize;
  toolbarStyle?: ToolbarStyle;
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
  penIconStyle?: PenIconStyle;
  pressureFeel?: PressureFeel;
  performanceMode?: boolean;
  writingFeel?: WritingFeelConfig;
  referenceWritingFeel?: WritingFeelConfig;
  writeFeelApplyTo?: WriteFeelApplyTo;
  calligraphyNibAngleDeg?: number;
  customPen?: CustomPenSettings;
  penSlots?: PenSlot[];
  activePenSlotId?: string | null;
  favouritePens?: FavouritePenPreset[];
  sidebarOpen: boolean;
  tabStripVisible: boolean;
  ribbonVisible?: boolean;
  ribbonCollapseMode?: RibbonCollapseMode;
  ribbonAutoCollapse?: boolean;
  drawToolbarGroups?: Record<DrawToolbarGroupId, boolean>;
  recentPenColours?: string[];
  pointerColour?: string;
  pointerSize?: number;
  drawingBarVisible?: boolean;
  propertiesBarVisible?: boolean;
  thumbnailsVisible?: boolean;
  statusBarVisible?: boolean;
  interfaceDensity?: InterfaceDensity;
  pageSortBy?: PageSortBy;
  recentPageIds?: string[];
  referenceTabs?: ReferenceTab[];
  activeReferenceTabId?: string | null;
  referenceViewerOpen?: boolean;
  splitLayout?: SplitLayoutConfig;
  activeLessonId?: string | null;
  floatingToolbar?: FloatingToolbarConfig;
  workspaceDefaults?: WorkspaceDefaultsConfig;
  teachingDefaults?: TeachingDefaultsConfig;
  shortcuts?: Partial<KeyboardShortcutsMap>;
  lastBackupAt?: number | null;
  backupReminderDismissedAt?: number | null;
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
