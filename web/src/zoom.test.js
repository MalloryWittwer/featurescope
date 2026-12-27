import { changeZoom, getPointSize } from "./zoom";

test("changeZoom zooms in when scrolling down, and back out by the same steps", () => {
  expect(changeZoom(1, 100)).toBeCloseTo(1.2);
  expect(changeZoom(changeZoom(5, 100), -100)).toBeCloseTo(5);
});

test("changeZoom stays between the full plot and 100x", () => {
  expect(changeZoom(1, -100)).toBe(1);
  expect(changeZoom(90, 1000)).toBe(100);
});

test("getPointSize grows more slowly than the zoom", () => {
  expect(getPointSize(18, 1)).toBe(18);
  expect(getPointSize(18, 4)).toBe(36);
  expect(getPointSize(18, 100)).toBe(180);
});
