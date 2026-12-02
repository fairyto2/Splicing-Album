/**
 * Plain, serializable data model for Splicing Album.
 *
 * Konva's `stage.toJSON()` drops clipFunc + image content, so the editor never
 * serializes the scene graph. Instead it keeps this plain model and derives
 * Konva nodes (and the export render) from it. This is what gets saved/loaded,
 * imported/exported as templates, and snapshotted for undo/redo.
 *
 * All layer geometry (frames) is expressed in **canvas design pixels** — i.e.
 * millimetres converted at the document's `canvas.dpi`. The editor renders at
 * this resolution scaled by a view zoom; export scales it again to the target
 * export DPI.
 */

export const DOCUMENT_VERSION = 1 as const;
export const TEMPLATE_VERSION = 1 as const;

export type Fit = 'cover' | 'contain';

/** A rectangle in canvas design-pixel space. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Physical print canvas definition. Bleed is added on every side at export. */
export interface CanvasSpec {
  widthMM: number;
  heightMM: number;
  dpi: number;
  bleedMM: number;
  safeMarginMM?: number;
  bindingMarginMM?: number;
  bindingEdge?: 'left' | 'right';
}

/**
 * Where the source image sits inside its frame, in frame-local coordinates.
 * `scale` is applied to the image's natural pixels; (x, y) is the top-left of
 * the scaled image relative to the frame's top-left. This lets the user
 * pan/zoom ("reframe") the photo within its crop window.
 */
export interface ImagePlacement {
  x: number;
  y: number;
  scale: number;
}

export type TextRole = 'title' | 'caption';

export interface TextStyle {
  role: TextRole;
  fontSizePt: number;
  color: string;
}

export interface TextContent extends TextStyle {
  value: string;
}

/**
 * One photo or text box on the canvas. Content is always clipped to the frame.
 */
export interface Layer {
  id: string;
  name: string;
  /** Object URL / data URL. A text layer or an empty photo frame has no image. */
  imageSrc: string;
  /** Natural image dimensions in pixels (0 for an empty placeholder). */
  imageW: number;
  imageH: number;
  /** Visible crop window + mask, in canvas design px. */
  frame: Rect;
  /** Degrees, around the frame centre. */
  rotation: number;
  placement: ImagePlacement;
  opacity: number;
  zIndex: number;
  fit: Fit;
  text?: TextContent;
}

export const MAX_BACKGROUND_BLUR_MM = 30;

export type PageBackground =
  | { kind: 'transparent' }
  | { kind: 'photo-fill'; blurMM: number }
  | { kind: 'image'; imageSrc: string; blurMM: number; name?: string };

export interface Document {
  version: typeof DOCUMENT_VERSION;
  canvas: CanvasSpec;
  layers: Layer[];
  background?: PageBackground;
  /**
   * When true (e.g. after applying a template) frame positions are locked: the
   * user can only fill slots with images and reframe each image within its
   * frame, not move or resize the frames themselves.
   */
  frameLocked: boolean;
}

/** An image in the project's working library. */
export interface LibraryImage {
  id: string;
  src: string;
  name?: string;
  w: number;
  h: number;
}

export interface TemplateTextSlot {
  frame: Rect;
  /** Zero-based position in the combined stack of photo and text frames. */
  order: number;
  rotation: number;
  opacity: number;
  style: TextStyle;
}

/** A layout template stores reusable frames and typography as JSON. */
export interface Template {
  version: typeof TEMPLATE_VERSION;
  name: string;
  canvas: CanvasSpec;
  slots: Rect[];
  textSlots?: TemplateTextSlot[];
}
