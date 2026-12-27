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

// The images of the plot are { names, thumbnails, getPreviewUrl }, in the order of the rows.

const getFileName = (path) => String(path ?? "").split(/[\\/]/).pop();

// Images from a folder: previews show the original files.
export const makeFolderImages = (paths, encodedThumbnails, imageFileMap) => {
  const thumbnails = encodedThumbnails.map((encoded) => `data:image/png;base64,${encoded}`);

  const getPreviewUrl = (rowIdx) => {
    // IMPORTANT: CSV path must match how you keyed files.
    // Best practice: store relative paths in CSV (e.g. "images/cat.png"), not absolute OS paths.
    const normalized = String(paths[rowIdx]).replaceAll("\\", "/");

    const file =
      imageFileMap.get(normalized) ||
      imageFileMap.get(getFileName(normalized)); // basename fallback

    if (!file) {
      console.warn("No matching uploaded file for path:", normalized);
    }

    // Most browsers cannot display TIFF files, so show the thumbnail instead (also if there is no file)
    return !file || /\.tiff?$/i.test(file.name)
      ? thumbnails[rowIdx]
      : URL.createObjectURL(file);
  };

  return { names: paths.map(getFileName), thumbnails, getPreviewUrl };
};

// Data that Python writes into the page (see viewer.py), or null on the website.
export const readEmbeddedData = () => {
  const element = document.getElementById("featurescope-data");
  if (!element) return null;

  const { columns, names, thumbnails, previews, x, y, color } = JSON.parse(element.textContent);
  return {
    columns,
    images: { names, thumbnails, getPreviewUrl: (rowIdx) => previews[rowIdx] },
    selection: { x, y, color },
  };
};
