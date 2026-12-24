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

export const POINTER_COLOUR_OPTIONS = [
  { id: 'ptr-red', label: 'Laser Red', value: '#EF4444' },
  { id: 'ptr-yellow', label: 'Spotlight Yellow', value: '#FACC15' },
  { id: 'ptr-blue', label: 'Ink Blue', value: '#2563EB' },
  { id: 'ptr-green', label: 'Bright Green', value: '#10B981' },
  { id: 'ptr-purple', label: 'Violet', value: '#8B5CF6' },
] as const;

export const DEFAULT_DRAW_TOOLBAR_GROUPS = {
  write: true,
  edit: true,
  pens: true,
  ink: true,
  measure: true,
  point: true,
  assist: true,
  'pen-settings': true,
  input: true,
} as const;

export const DRAW_TOOLBAR_GROUP_OPTIONS = [
  { id: 'write', label: 'Write (Pen, Highlighter, Eraser)' },
  { id: 'edit', label: 'Edit (Select, Text, Shapes, Hand)' },
  { id: 'pens', label: 'Pen gallery' },
  { id: 'ink', label: 'Ink colour & width' },
  { id: 'measure', label: 'Measure (Ruler, Protractor, Compass)' },
  { id: 'point', label: 'Point (Spotlight, Line pointer, Laser)' },
  { id: 'assist', label: 'Assist (Snap grid, Guides, Auto-shape)' },
  { id: 'pen-settings', label: 'Pen settings (Tip marker, Feel, Style)' },
  { id: 'input', label: 'Input mode (Pen / Finger)' },
] as const;

export const PEN_STYLE_OPTIONS = [
  { id: 'ballpoint', label: 'Ballpoint', description: 'Even everyday writing line with light pressure' },
  { id: 'fountain', label: 'Fountain', description: 'Pressure & speed width with ink bloom and taper' },
  { id: 'fineliner', label: 'Fineliner', description: 'Very thin, uniform, crisp technical line' },
  { id: 'gel', label: 'Gel', description: 'Smooth bold vivid ink with rounded ends' },
  { id: 'brush', label: 'Brush', description: 'Strong pressure range with long pointed taper' },
  { id: 'calligraphy', label: 'Calligraphy', description: 'Flat nib at adjustable angle (default 45°)' },
  { id: 'pencil', label: 'Pencil', description: 'Grainy graphite with pressure opacity and tilt width' },
  { id: 'custom', label: 'Custom', description: 'Tuned to your custom width, taper & texture sliders' },
] as const;

export const PEN_ICON_STYLE_OPTIONS = [
  { id: 'gallery', label: 'Pen gallery', description: 'Illustrated upright pens showing colour & nib size' },
  { id: 'outline', label: 'Outline icons', description: 'Clean compact outline tool icons' },
  { id: 'dots', label: 'Tip-and-colour dots', description: 'Minimal circular colour & tip previews' },
] as const;

export const PRESSURE_FEEL_OPTIONS = [
  { id: 'soft', label: 'Soft', description: 'Light touch reaches thick ink quickly' },
  { id: 'medium', label: 'Medium', description: 'Balanced natural stylus curve' },
  { id: 'firm', label: 'Firm', description: 'Press harder for bold line variation' },
] as const;

export const DEFAULT_CUSTOM_PEN = {
  minWidthFactor: 0.35,
  maxWidthFactor: 1.85,
  pressureResponse: 0.75,
  taper: 0.35,
  opacity: 0.95,
  smoothing: 0.5,
  texture: 'none' as const,
};

export const PEN_TIP_MARKER_OPTIONS = [
  { id: 'dot', label: 'Dot', description: 'Small solid dot with thin contrasting outline' },
  { id: 'ring', label: 'Ring', description: 'Circle outline matching stroke width (min 6 px)' },
  { id: 'dot-in-ring', label: 'Dot in ring', description: 'Precision dot centered inside stroke ring (default)' },
  { id: 'pen-nib', label: 'Pen nib', description: 'Tiny nib silhouette aligned exactly on contact point' },
  { id: 'pencil-tip', label: 'Pencil tip', description: 'Fine tapered pencil tip at contact point' },
  { id: 'fountain-nib', label: 'Fountain nib', description: 'Classic slit fountain nib silhouette' },
  { id: 'crosshair', label: 'Crosshair', description: 'Thin optional crosshair lines' },
  { id: 'system', label: 'System cursor', description: 'Standard operating system pointer' },
  { id: 'none', label: 'None (hidden)', description: 'Hide cursor marker completely over the page' },
] as const;

export const INK_TRAIL_MODE_OPTIONS = [
  {
    id: 'off',
    label: 'Off',
    description: 'Draws strictly up to the newest real pen point. No prediction or OS trail.',
  },
  {
    id: 'natural',
    label: 'Natural',
    description: 'Very short predicted tail (max 20 ms) drawn identically as the live ink (default).',
  },
  {
    id: 'os-sync',
    label: 'OS sync (experimental)',
    description: 'Experimental, off by default. Delegated browser ink trail for opaque uniform-width pens matched to pressure.',
  },
  {
    id: 'glow',
    label: 'Glow',
    description: 'Soft lighter glow fading within 300 ms behind the pen tip (visual only, off in Performance mode).',
  },
] as const;

export const INK_TRAIL_STYLE_OPTIONS = [
  {
    id: 'match-ink',
    label: 'Match ink',
    description: 'Short predicted tail matching exact ink colour, width, opacity, and pen style.',
    visualOnly: false,
  },
  {
    id: 'hairline',
    label: 'Hairline',
    description: 'Thin line in pen colour at 50% opacity showing heading (visual only).',
    visualOnly: true,
  },
  {
    id: 'comet',
    label: 'Comet',
    description: 'Tapering tail that fades behind the pen tip in ~300 ms (visual only).',
    visualOnly: true,
  },
  {
    id: 'glow',
    label: 'Glow',
    description: 'Soft lighter glow that fades behind the pen tip in ~300 ms (visual only).',
    visualOnly: true,
  },
  {
    id: 'dots',
    label: 'Dots',
    description: 'Short trail of fading dots behind the pen tip (visual only).',
    visualOnly: true,
  },
  {
    id: 'os-sync',
    label: 'OS sync',
    description: 'Delegated browser ink trail where supported, matched to ink colour and width.',
    visualOnly: false,
  },
] as const;

export const INK_TRAIL_LENGTH_OPTIONS = [
  { id: 'short', label: 'Short', description: 'Subtle tip lead (~180 ms fade / 14 ms max prediction)' },
  { id: 'medium', label: 'Medium', description: 'Balanced trail (~300 ms fade / 20 ms max prediction)' },
  { id: 'long', label: 'Long', description: 'Pronounced trail (~520 ms fade / 32 ms max prediction)' },
] as const;

export const WRITE_FEEL_APPLY_OPTIONS = [
  { id: 'board', label: 'Writing board' },
  { id: 'reference', label: 'Reference annotations' },
  { id: 'both', label: 'Both' },
] as const;

export const DEFAULT_WRITING_FEEL = {
  preset: 'reference' as const,
  cursorStyle: 'system' as const,
  penTipMarker: 'system' as const,
  applyCursorToMouse: false,
  trailMode: 'off' as const,
  trailEnabled: false,
  trailStyle: 'match-ink' as const,
  trailLength: 'short' as const,
  trailColourMode: 'pen' as const,
  trailColour: '#2253C8',
  prediction: 'off' as const,
  smoothing: 'off' as const,
  desynchronized: false,
  delegatedInkTrail: false,
  drawTiming: 'raf' as const,
  performanceMode: false,
};

export const WRITING_FEEL_PRESETS = {
  reference: {
    label: 'Same as reference panel',
    description: 'Real pen points only, no prediction, no trail, clean system cursor (default).',
    config: { ...DEFAULT_WRITING_FEEL },
  },
  natural: {
    label: 'Natural',
    description: 'Short matched prediction with Match ink trail and gentle smoothing.',
    config: {
      ...DEFAULT_WRITING_FEEL,
      preset: 'natural' as const,
      cursorStyle: 'pen-tip' as const,
      penTipMarker: 'dot-in-ring' as const,
      applyCursorToMouse: true,
      trailMode: 'natural' as const,
      trailEnabled: true,
      trailStyle: 'match-ink' as const,
      trailLength: 'short' as const,
      prediction: 'light' as const,
      smoothing: 'light' as const,
      desynchronized: false,
      delegatedInkTrail: false,
      drawTiming: 'raf' as const,
      performanceMode: false,
    },
  },
  fast: {
    label: 'Fast',
    description: 'Low-latency canvas hint (desynchronized) with OS sync trail where supported.',
    config: {
      ...DEFAULT_WRITING_FEEL,
      preset: 'fast' as const,
      cursorStyle: 'pen-tip' as const,
      penTipMarker: 'dot' as const,
      applyCursorToMouse: false,
      trailMode: 'os-sync' as const,
      trailEnabled: true,
      trailStyle: 'os-sync' as const,
      trailLength: 'short' as const,
      prediction: 'off' as const,
      smoothing: 'off' as const,
      desynchronized: true,
      delegatedInkTrail: true,
      drawTiming: 'raw' as const,
      performanceMode: true,
    },
  },
  smooth: {
    label: 'Smooth',
    description: 'Stronger smoothing for neat curves, no prediction, no trail.',
    config: {
      ...DEFAULT_WRITING_FEEL,
      preset: 'smooth' as const,
      cursorStyle: 'pen-tip' as const,
      penTipMarker: 'dot-in-ring' as const,
      applyCursorToMouse: true,
      trailMode: 'off' as const,
      trailEnabled: false,
      trailStyle: 'match-ink' as const,
      trailLength: 'short' as const,
      prediction: 'off' as const,
      smoothing: 'strong' as const,
      desynchronized: false,
      delegatedInkTrail: false,
      drawTiming: 'raf' as const,
      performanceMode: false,
    },
  },
  // Kept for backwards compatibility with earlier imports/saved presets
  fastest: {
    label: 'Fast',
    description: 'Low-latency canvas hint (desynchronized) with OS sync trail where supported.',
    config: {
      ...DEFAULT_WRITING_FEEL,
      preset: 'fast' as const,
      cursorStyle: 'pen-tip' as const,
      penTipMarker: 'dot' as const,
      applyCursorToMouse: false,
      trailMode: 'os-sync' as const,
      trailEnabled: true,
      trailStyle: 'os-sync' as const,
      trailLength: 'short' as const,
      prediction: 'off' as const,
      smoothing: 'off' as const,
      desynchronized: true,
      delegatedInkTrail: true,
      drawTiming: 'raw' as const,
      performanceMode: true,
    },
  },
} as const;

export const DEFAULT_PEN_SLOTS = [
  {
    id: 'slot-ballpoint',
    name: 'Ballpoint',
    tool: 'ballpoint' as const,
    colour: '#17233F',
    width: 3.0,
    opacity: 1,
    pressureSensitivity: 0.45,
    smoothing: 0.5,
  },
  {
    id: 'slot-fountain',
    name: 'Fountain',
    tool: 'fountain' as const,
    colour: '#2253C8',
    width: 3.8,
    opacity: 1,
    pressureSensitivity: 0.85,
    smoothing: 0.62,
  },
  {
    id: 'slot-fineliner',
    name: 'Fineliner',
    tool: 'fineliner' as const,
    colour: '#C22F2F',
    width: 1.8,
    opacity: 1,
    pressureSensitivity: 0,
    smoothing: 0.35,
  },
  {
    id: 'slot-gel',
    name: 'Gel',
    tool: 'gel' as const,
    colour: '#1B7A43',
    width: 4.0,
    opacity: 1,
    pressureSensitivity: 0.2,
    smoothing: 0.55,
  },
  {
    id: 'slot-brush',
    name: 'Brush',
    tool: 'brush' as const,
    colour: '#6E35B8',
    width: 6.5,
    opacity: 1,
    pressureSensitivity: 0.98,
    smoothing: 0.68,
  },
  {
    id: 'slot-calligraphy',
    name: 'Calligraphy',
    tool: 'calligraphy' as const,
    colour: '#17233F',
    width: 7.0,
    opacity: 1,
    nibAngleDeg: 45,
    pressureSensitivity: 0.5,
    smoothing: 0.58,
  },
  {
    id: 'slot-pencil',
    name: 'Pencil',
    tool: 'pencil' as const,
    colour: '#475569',
    width: 4.2,
    opacity: 0.85,
    pressureSensitivity: 0.9,
    smoothing: 0.3,
  },
  {
    id: 'slot-highlighter',
    name: 'Highlighter',
    tool: 'highlighter' as const,
    colour: '#FFE14D',
    width: 20,
    opacity: 0.38,
    pressureSensitivity: 0,
    smoothing: 0.4,
  },
  {
    id: 'slot-custom',
    name: 'Custom',
    tool: 'custom' as const,
    colour: '#B45309',
    width: 4.4,
    opacity: 0.95,
    pressureSensitivity: 0.75,
    smoothing: 0.5,
    custom: { ...DEFAULT_CUSTOM_PEN },
  },
];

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
export const AUTOSAVE_DELAY_MS = 1500;
