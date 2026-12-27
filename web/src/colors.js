import { makeScale } from "./scale";

// Okabe-Ito colors, which can be told apart with common forms of color blindness.
// Any two groups can be neighbors in the plot, and more colors would look too similar.
export const GROUP_COLORS = ["#0072b2", "#e69f00", "#009e73", "#cc79a7", "#56b4e9", "#d55e00"];
export const OTHER_COLOR = "#444444";
export const NO_VALUE_COLOR = "#c8c8c8";
export const SCALE_COLORS = ["#84b9f3", "#519ced", "#2370cd", "#1757ac", "#0e3d7e"]; // Low to high

const hasValue = (value) => value !== null;

const compareGroups = (a, b) => a.localeCompare(b, "en", { numeric: true });

const countGroups = (values) => {
  const counts = new Map();
  for (const value of values.filter(hasValue)) {
    counts.set(String(value), (counts.get(String(value)) ?? 0) + 1);
  }
  return counts;
};

const isNumber = (value) => typeof value === "number";

// Numeric columns form a scale, except whole numbers with few different values (e.g. clusters)
const isScale = (values) => {
  const present = values.filter(hasValue);
  if (!present.every(isNumber)) return false;
  return !present.every(Number.isInteger) || new Set(present).size > GROUP_COLORS.length;
};

// Columns without values, and text columns in which all values differ, have no groups to show.
export const canColorBy = (values) => {
  const present = values.filter(hasValue);
  if (present.length === 0) return false;
  return present.every(isNumber) || countGroups(values).size < present.length;
};

const interpolateColor = (position) => {
  const scaled = position * (SCALE_COLORS.length - 1);
  const i = Math.min(Math.floor(scaled), SCALE_COLORS.length - 2);
  const channel = (hex, c) => Number.parseInt(hex.slice(1 + 2 * c, 3 + 2 * c), 16);
  const rgb = [0, 1, 2].map((c) => {
    const [low, high] = [channel(SCALE_COLORS[i], c), channel(SCALE_COLORS[i + 1], c)];
    return Math.round(low + (high - low) * (scaled - i));
  });
  return `rgb(${rgb.join(", ")})`;
};

const makeScaleColoring = (values) => {
  const { min, max } = makeScale(values);
  return {
    getColor: (value) =>
      hasValue(value) ? interpolateColor((value - min) / (max - min || 1)) : NO_VALUE_COLOR,
    range: [min, max],
    groups: [],
  };
};

const makeGroupColoring = (values) => {
  const counts = countGroups(values);
  // The most frequent groups get a color
  const names = [...counts.keys()]
    .sort((a, b) => counts.get(b) - counts.get(a) || compareGroups(a, b))
    .slice(0, GROUP_COLORS.length)
    .sort(compareGroups);
  const colors = new Map(names.map((name, i) => [name, GROUP_COLORS[i]]));

  const groups = names.map((name) => ({ name, color: colors.get(name) }));
  const nOther = counts.size - names.length;
  if (nOther > 0) {
    const name = `Other (${nOther} ${nOther === 1 ? "value" : "values"})`;
    groups.push({ name, color: OTHER_COLOR });
  }
  return {
    getColor: (value) =>
      hasValue(value) ? colors.get(String(value)) ?? OTHER_COLOR : NO_VALUE_COLOR,
    range: null,
    groups,
  };
};

// The colors of a column, and what the legend shows: the range of a scale, and named groups.
export const makeColoring = (values) => {
  const coloring = isScale(values) ? makeScaleColoring(values) : makeGroupColoring(values);
  if (!values.every(hasValue)) coloring.groups.push({ name: "No value", color: NO_VALUE_COLOR });
  return coloring;
};
