import { placePreview } from "./placement";

const place = (x, y, canvas = {}) =>
  placePreview({
    x,
    y,
    imageSize: 20,
    width: 200,
    height: 300,
    canvasWidth: 1000,
    canvasHeight: 800,
    ...canvas,
  });

test("the preview opens above the image if there is room", () => {
  expect(place(500, 400)).toEqual({ side: "top", left: 400, top: 76, arrow: 100 });
});

test("the preview opens below an image at the top", () => {
  expect(place(500, 100)).toEqual({ side: "bottom", left: 400, top: 124, arrow: 100 });
});

test("the preview opens on the side in a canvas that is not high enough", () => {
  const canvas = { canvasHeight: 500 };
  expect(place(500, 250, canvas)).toEqual({ side: "right", left: 524, top: 100, arrow: 150 });
  expect(place(900, 250, canvas)).toEqual({ side: "left", left: 676, top: 100, arrow: 150 });
});

test("the preview stays inside the canvas, with its arrow on the image", () => {
  for (const x of [0, 30, 970, 1000]) {
    for (const y of [0, 30, 400, 770, 800]) {
      const { left, top, arrow } = place(x, y);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + 200).toBeLessThanOrEqual(1000);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top + 300).toBeLessThanOrEqual(800);
      expect(left + arrow).toBe(x);
    }
  }
});
