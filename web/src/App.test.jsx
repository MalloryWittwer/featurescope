import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

// The points have no role or label to query by.
// eslint-disable-next-line testing-library/no-node-access
const queryAll = (selector) => [...document.querySelectorAll(selector)];

// Data in the form that readEmbeddedData returns, with one array of values per column
const makeData = (columns, selection = {}) => {
  const rows = Object.values(columns)[0].map((_, i) => i);
  return {
    columns: Object.entries(columns),
    images: {
      names: rows.map((i) => `00${i}.png`),
      thumbnails: rows.map((i) => `data:thumbnail${i}`),
      previews: rows.map((i) => `data:preview${i}`),
    },
    selection: { x: null, y: null, color: null, ...selection },
  };
};

const openDropdown = (index) => {
  fireEvent.keyDown(screen.getAllByRole("combobox")[index], { key: "ArrowDown" });
  return queryAll("[id*=-option-]");
};

const selectFeature = (dropdownIndex, name) => {
  const options = openDropdown(dropdownIndex);
  fireEvent.click(options.find((option) => option.textContent === name));
};

const selectedFeatures = () =>
  queryAll(".range-container")
    .slice(0, 2) // X and Y
    .map((dropdown) => dropdown.textContent.replace(/^.*\([XY]\)/, ""));

const hoverPoint = (index) => fireEvent.mouseEnter(queryAll(".point")[index]);

beforeEach(() => {
  // jsdom has no layout
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockReturnValue({ width: 800, height: 600 });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("without data, a message explains how to open images", () => {
  render(<App embeddedData={null} />);
  expect(screen.getByText(/featurescope\.view\(\)/)).toBeInTheDocument();
  expect(queryAll(".point")).toHaveLength(0);
});

test("hovering a point shows its own image, including the first one", () => {
  render(<App embeddedData={makeData({ area: [1, 2, 3], mean: [1, 2, 3] })} />);
  expect(queryAll(".point")).toHaveLength(3);

  hoverPoint(1);
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "data:preview1");

  hoverPoint(0);
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "data:preview0");
});

test("the plot shows real values and hides images without a value", () => {
  const columns = { area: [100, 200, 900], mean: [5, null, 7], species: ["a", "b", "a"] };
  render(<App embeddedData={makeData(columns)} />);

  expect(openDropdown(0).map((option) => option.textContent)).toEqual(["area", "mean"]);

  // The canvas is 800 pixels wide: 100 is at 10% and 900 at 90%
  expect(queryAll(".point").map((p) => p.style.left)).toEqual(["71px", "711px"]);
  expect(screen.getByText("1 image not shown (no value)")).toBeInTheDocument();
  expect(queryAll(".tick-horizontal").map((t) => t.textContent)).toContain("400");
  expect(screen.getByText("400").style.left).toBe("320px"); // At 40%, by the same rule

  // At 2x zoom, positions are twice as far from the center (400 pixels)
  fireEvent.wheel(queryAll("#canvas")[0], { deltaY: 300 });
  expect(screen.getByText("400").style.left).toBe("240px");
});

test("the first two features are plotted, but not the labels", () => {
  const columns = { label: [1, 2, 3], area: [1, 2, 3], mean: [1, 2, 3] };
  render(<App embeddedData={makeData(columns)} />);

  // Labels identify objects, so they are not selected
  expect(selectedFeatures()).toEqual(["area", "mean"]);
  expect(queryAll(".point")).toHaveLength(3);

  expect(openDropdown(0).map((option) => option.textContent)).toEqual(["label", "area", "mean"]);
});

test.each([
  [[], "No numeric feature found. Two are needed for a plot."],
  [["area"], "Only one numeric feature found (area). Two are needed for a plot."],
  [["label", "area"], "Select a feature for X and Y to see the plot."],
])("a dataset with the features %j shows a message", (features, message) => {
  const columns = { species: ["a", "b", "a"] };
  features.forEach((name) => (columns[name] = [1, 2, 3]));
  render(<App embeddedData={makeData(columns)} />);

  expect(screen.getByText(message)).toBeInTheDocument();
  expect(queryAll(".point")).toHaveLength(0);
});

test("the preview shows the file name and the original values", () => {
  const columns = { label: [7, 8], area: [1234567, 900], mean: [0.123456789, 2.5] };
  render(<App embeddedData={makeData(columns)} />);
  const info = () => queryAll(".tooltip-info > *").map((line) => line.textContent);

  hoverPoint(0);
  expect(info()).toEqual(["000.png", "label7", "area1234567", "mean0.123457"]);

  hoverPoint(1);
  expect(info()).toEqual(["001.png", "label8", "area900", "mean2.5"]);

  selectFeature(0, "label");
  selectFeature(1, "label");
  expect(info()).toEqual(["001.png", "label8"]);
});

test("images are colored by the selected column", () => {
  const columns = {
    file: ["a.png", "b.png", "c.png", "d.png"],
    area: [100, 200, 900, 900],
    mean: [5, 6, 7, 8],
    species: ["cat", "dog", "cat", null],
  };
  const outlines = () => queryAll(".point").map((point) => point.style.outline);
  const legend = () => queryAll(".legend-group").map((group) => group.textContent);
  render(<App embeddedData={makeData(columns)} />);

  expect(outlines()).toEqual(["", "", "", ""]);
  expect(queryAll(".legend")).toHaveLength(0);
  expect(openDropdown(2).map((option) => option.textContent)).toEqual([
    "None",
    "area",
    "mean",
    "species",
  ]);

  selectFeature(2, "species");
  const [cat, dog, cat2, missing] = outlines();
  expect(cat).toBe("3px solid #0072b2");
  expect(cat2).toBe(cat);
  expect(new Set([cat, dog, missing]).size).toBe(3);
  expect(legend()).toEqual(["cat", "dog", "No value"]);
  hoverPoint(1);
  expect(queryAll(".tooltip-value").map((line) => line.textContent)).toContain("speciesdog");

  selectFeature(2, "None");
  expect(outlines()).toEqual(["", "", "", ""]);
  expect(queryAll(".legend")).toHaveLength(0);
});

test("the requested columns are shown", () => {
  const columns = {
    id: [7, 8, 9],
    area: [100, 200, 900],
    mean: [5, null, 7],
    species: ["cat", "dog", "cat"],
  };
  render(<App embeddedData={makeData(columns, { x: "mean", color: "species" })} />);

  expect(selectedFeatures()).toEqual(["mean", "id"]);
  expect(queryAll(".legend-group").map((group) => group.textContent)).toEqual(["cat", "dog"]);
  expect(screen.getByText("1 image not shown (no value)")).toBeInTheDocument();

  hoverPoint(1); // The second image has no value
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "data:preview2");
  expect(queryAll(".tooltip-info > *").map((line) => line.textContent)).toEqual([
    "002.png",
    "mean7",
    "id9",
    "speciescat",
  ]);
});
