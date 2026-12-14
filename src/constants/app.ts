export const APP_NAME = 'Inkdesk' as const;
export const SCHEMA_VERSION = 2 as const;

// 96 page units = 1 inch; 3.7795275591 page units = 1 mm
export const UNITS_PER_INCH = 96;
export const UNITS_PER_MM = 96 / 25.4;
export const UNITS_PER_CM = UNITS_PER_MM * 10;

export const PAGE_SIZES = {
  A4: { width: Math.round(210 * UNITS_PER_MM), height: Math.round(297 * UNITS_PER_MM), label: 'A4' },
  A3: { width: Math.round(297 * UNITS_PER_MM), height: Math.round(420 * UNITS_PER_MM), label: 'A3' },
  A5: { width: Math.round(148 * UNITS_PER_MM), height: Math.round(210 * UNITS_PER_MM), label: 'A5' },
  Letter: { width: Math.round(8.5 * UNITS_PER_INCH), height: Math.round(11 * UNITS_PER_INCH), label: 'Letter' },
  Legal: { width: Math.round(8.5 * UNITS_PER_INCH), height: Math.round(14 * UNITS_PER_INCH), label: 'Legal' },
  Tabloid: { width: Math.round(11 * UNITS_PER_INCH), height: Math.round(17 * UNITS_PER_INCH), label: 'Tabloid' },
} as const;

export const DAY1_PEN_COLOURS = [
  { id: 'ink-navy', label: 'Ink Navy', value: '#17233F' },
  { id: 'ink-blue', label: 'Ink Blue', value: '#2253C8' },
  { id: 'marking-red', label: 'Marking Red', value: '#C22F2F' },
  { id: 'forest-green', label: 'Forest Green', value: '#1B7A43' },
  { id: 'plum-purple', label: 'Plum', value: '#6E35B8' },
  { id: 'amber-ochre', label: 'Amber', value: '#B45309' },
  { id: 'slate-grey', label: 'Graphite', value: '#475569' },
  { id: 'chalk-white', label: 'Chalk White', value: '#F8FAFC' },
] as const;

export const HIGHLIGHTER_COLOURS = [
  { id: 'hl-yellow', label: 'Yellow', value: '#FFE14D' },
  { id: 'hl-green', label: 'Mint', value: '#6EE7B7' },
  { id: 'hl-cyan', label: 'Sky', value: '#67E8F9' },
  { id: 'hl-pink', label: 'Rose', value: '#F9A8D4' },
  { id: 'hl-orange', label: 'Apricot', value: '#FDBA74' },
] as const;

export const PEN_WIDTH_PRESETS = [
  { id: 'thin', label: 'Thin', units: 1.8 },
  { id: 'medium', label: 'Medium', units: 3.4 },
  { id: 'thick', label: 'Thick', units: 6.2 },
  { id: 'extra-thick', label: 'Extra thick', units: 11.0 },
] as const;

export const DAY1_PEN_WIDTHS = PEN_WIDTH_PRESETS;

export const HIGHLIGHTER_WIDTH_PRESETS = [
  { id: 'narrow', label: 'Narrow', units: 12 },
  { id: 'standard', label: 'Standard', units: 20 },
  { id: 'wide', label: 'Wide', units: 30 },
] as const;

export const ERASER_SIZE_PRESETS = [
  { id: 'small', label: 'Small', units: 10 },
  { id: 'large', label: 'Large', units: 26 },
] as const;

export const PEN_STYLE_OPTIONS = [
  { id: 'ballpoint', label: 'Ballpoint', description: 'Balanced everyday writing pen' },
  { id: 'fountain', label: 'Fountain', description: 'Expressive pressure & subtle nib flare' },
  { id: 'fineliner', label: 'Fineliner', description: 'Uniform crisp technical line' },
  { id: 'brush', label: 'Brush', description: 'Soft dynamic strokes with wide pressure range' },
  { id: 'pencil', label: 'Pencil', description: 'Textured graphite grain' },
  { id: 'calligraphy', label: 'Calligraphy', description: 'Angled chisel nib ribbon' },
  { id: 'custom', label: 'Custom', description: 'Tuned to your custom sliders' },
] as const;

export const SHAPE_TOOL_OPTIONS = [
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'connector', label: 'Connector' },
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'star', label: 'Star' },
  { id: 'curve', label: 'Curve' },
  { id: 'freeform', label: 'Freeform' },
  { id: 'speech-bubble', label: 'Speech bubble' },
  { id: 'callout', label: 'Callout' },
] as const;

export const SHAPE_FILL_COLOURS = [
  { id: 'none', label: 'No fill', value: 'transparent' },
  { id: 'white', label: 'White', value: '#FFFFFF' },
  { id: 'soft-blue', label: 'Sky tint', value: '#DBEAFE' },
  { id: 'soft-amber', label: 'Cream tint', value: '#FEF3C7' },
  { id: 'soft-green', label: 'Mint tint', value: '#D1FAE5' },
  { id: 'soft-rose', label: 'Rose tint', value: '#FCE7F3' },
] as const;

export const PAPER_COLOUR_OPTIONS = [
  { id: 'white', label: 'White', colour: '#FFFFFF', lineColour: '#CBD5E1' },
  { id: 'cream', label: 'Cream', colour: '#FEF9E7', lineColour: '#E2D5B5' },
  { id: 'grey', label: 'Grey', colour: '#ECEFF4', lineColour: '#94A3B8' },
  { id: 'black', label: 'Black', colour: '#111827', lineColour: '#334155' },
  { id: 'transparent', label: 'Transparent', colour: 'transparent', lineColour: '#94A3B8' },
] as const;

export const PAPER_PATTERN_OPTIONS = [
  { id: 'blank', label: 'Blank', defaultSpacingMm: 7.1 },
  { id: 'ruled', label: 'Ruled (7.1 mm)', defaultSpacingMm: 7.1 },
  { id: 'wide-ruled', label: 'Wide ruled (8.7 mm)', defaultSpacingMm: 8.7 },
  { id: 'narrow-ruled', label: 'Narrow ruled (6.35 mm)', defaultSpacingMm: 6.35 },
  { id: 'small-grid', label: 'Small grid (4 mm)', defaultSpacingMm: 4 },
  { id: 'grid', label: 'Grid (5 mm)', defaultSpacingMm: 5 },
  { id: 'large-grid', label: 'Large grid (10 mm)', defaultSpacingMm: 10 },
  { id: 'dotted', label: 'Dotted (5 mm)', defaultSpacingMm: 5 },
  { id: 'isometric', label: 'Isometric', defaultSpacingMm: 8 },
  { id: 'engineering', label: 'Engineering graph', defaultSpacingMm: 2 },
] as const;

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const AUTOSAVE_DELAY_MS = 500;
