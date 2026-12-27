const GAP = 14; // Between the preview and its image, where the arrow is drawn

const clamp = (value, low, high) => Math.max(low, Math.min(value, high));

// Place the preview (a width x height box) next to an image centered on (x, y), on the first
// side with enough room, and shift it along that side to keep it inside the canvas.
// `arrow` is the position of the arrow tip along the side of the preview.
export const placePreview = ({ x, y, imageSize, width, height, canvasWidth, canvasHeight }) => {
  const offset = imageSize / 2 + GAP;
  const candidates = [
    { side: "top", left: x - width / 2, top: y - offset - height },
    { side: "bottom", left: x - width / 2, top: y + offset },
    { side: "right", left: x + offset, top: y - height / 2 },
    { side: "left", left: x - offset - width, top: y - height / 2 },
  ];
  const hasRoom = {
    top: ({ top }) => top >= 0,
    bottom: ({ top }) => top + height <= canvasHeight,
    right: ({ left }) => left + width <= canvasWidth,
    left: ({ left }) => left >= 0,
  };
  const { side, left, top } = candidates.find((c) => hasRoom[c.side](c)) ?? candidates[0];

  const insideLeft = clamp(left, 0, Math.max(0, canvasWidth - width));
  const insideTop = clamp(top, 0, Math.max(0, canvasHeight - height));
  const isVertical = side === "top" || side === "bottom";
  return {
    side,
    left: insideLeft,
    top: insideTop,
    arrow: isVertical ? clamp(x - insideLeft, 0, width) : clamp(y - insideTop, 0, height),
  };
};
