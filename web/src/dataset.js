import { canColorBy } from "./colors";
import { toNumbers } from "./scale";

// Prepare columns, given as [name, values] pairs, and list those that can be plotted or
// used as a color. Missing values must be null.
export const makeDataSet = (columns) => {
  const converted = columns.map(([name, values]) => [name, toNumbers(values) ?? values]);
  const listOptions = (isOption) =>
    converted
      .filter(([, values]) => isOption(values))
      .map(([name]) => ({ value: name, label: name }));

  return {
    originalDataSet: Object.fromEntries(converted),
    // Only numeric columns can be placed on an axis
    featureOptions: listOptions((values) => toNumbers(values) !== null),
    colorOptions: listOptions(canColorBy),
  };
};

// Data that Python writes into the page (see viewer.py), or null if there is none.
export const readEmbeddedData = () => {
  const element = document.getElementById("featurescope-data");
  if (!element) return null;

  const { columns, names, thumbnails, previews, x, y, color } = JSON.parse(element.textContent);
  return {
    columns,
    images: { names, thumbnails, previews }, // In the order of the rows
    selection: { x, y, color },
  };
};
