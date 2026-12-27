import {
  canColorBy,
  GROUP_COLORS,
  makeColoring,
  NO_VALUE_COLOR,
  OTHER_COLOR,
} from "./colors";

const names = ({ groups }) => groups.map(({ name }) => name);

test("text values get one color each, listed in the legend", () => {
  const coloring = makeColoring(["b", "a", "b", "c"]);
  expect(coloring.range).toBeNull();
  expect(names(coloring)).toEqual(["a", "b", "c"]);
  expect(coloring.groups.map(({ color }) => color)).toEqual(GROUP_COLORS.slice(0, 3));
  for (const { name, color } of coloring.groups) expect(coloring.getColor(name)).toBe(color);
});

test("the least frequent of more than six groups are shown as other", () => {
  const coloring = makeColoring([..."aabbccddeeffgh", ..."gg"]); // a-f twice, g three times, h once
  expect(names(coloring)).toEqual(["a", "b", "c", "d", "e", "g", "Other (2 values)"]);
  expect(coloring.getColor("h")).toBe(OTHER_COLOR);
  expect(coloring.getColor("f")).toBe(OTHER_COLOR);
  expect(coloring.getColor("g")).toBe(GROUP_COLORS[5]);
});

test("numbers get a scale from their minimum to their maximum", () => {
  const { range, groups, getColor } = makeColoring([0.5, 100, 912.5]);
  expect(range).toEqual([0.5, 912.5]);
  expect(groups).toEqual([]);
  expect(getColor(0.5)).toBe("rgb(132, 185, 243)"); // Light
  expect(getColor(912.5)).toBe("rgb(14, 61, 126)"); // Dark
});

test("whole numbers are groups up to six different values, in numeric order", () => {
  expect(names(makeColoring([10, 2, -1, 2]))).toEqual(["-1", "2", "10"]);
  expect(makeColoring([0, 1, 2, 3, 4, 5]).range).toBeNull();
  expect(makeColoring([0, 1, 2, 3, 4, 5, 6]).range).toEqual([0, 6]);
});

test.each([[["a", null, "a"]], [[0.5, null, 1.5]]])("missing values in %j are gray", (values) => {
  const coloring = makeColoring(values);
  expect(coloring.getColor(null)).toBe(NO_VALUE_COLOR);
  expect(names(coloring)).toContain("No value");
});

test("a column with a single number has a color", () => {
  expect(makeColoring([1.5, 1.5]).getColor(1.5)).toBe("rgb(132, 185, 243)");
});

test("columns without groups are not offered", () => {
  expect(canColorBy(["a.png", "b.png"])).toBe(false);
  expect(canColorBy([null, null])).toBe(false);
  expect(canColorBy(["a", "b", "a"])).toBe(true);
  expect(canColorBy([1, 2, 3])).toBe(true);
});
