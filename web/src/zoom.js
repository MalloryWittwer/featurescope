const MAX_ZOOM = 100;
const ZOOM_PER_PIXEL = 1.2 ** (1 / 100); // Most mice scroll by 100 pixels per step

export const DEFAULT_IMAGE_SIZE = 18;

// Scrolling down zooms in. A zoom of 1 shows the full plot.
export const changeZoom = (zoom, deltaY) =>
  Math.min(MAX_ZOOM, Math.max(1, zoom * ZOOM_PER_PIXEL ** deltaY));

// Images grow more slowly than the distances between them, so that zooming in separates them.
export const getPointSize = (imageSize, zoom) => Math.round(imageSize * Math.sqrt(zoom));
