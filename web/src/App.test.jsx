import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";

// The points and the hidden file input have no role or label to query by.
// eslint-disable-next-line testing-library/no-node-access
const queryAll = (selector) => [...document.querySelectorAll(selector)];

const makeFolder = (
  nImages,
  { prefix = "", features = ["area", "mean"], extension = "png" } = {}
) => {
  const names = Array.from({ length: nImages }, (_, i) => `${prefix}00${i}.${extension}`);
  const rows = names.map((name, i) =>
    [i, ...features.map(() => `0.${i + 1}`), i, "AAAA", `images/${name}`].join()
  );
  const csv = [["", ...features, "id", "thumbnail", "image_file"].join(), ...rows].join("\n");
  return [
    ...names.map((name) => new File(["x"], name, { type: `image/${extension}` })),
    new File([csv], "features.csv", { type: "text/csv" }),
  ];
};

const loadFolder = async (files) => {
  fireEvent.change(queryAll("input[type=file]")[0], { target: { files } });
  await screen.findByText(String(files.length - 1)); // Number of images, in the side panel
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
  // jsdom has no layout and no blob URLs
  jest
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockReturnValue({ width: 800, height: 600 });
  URL.createObjectURL = (file) => `blob:${file.name}`;
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  jest.restoreAllMocks();
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

test("hovering a point shows its own image, including the point with id 0", async () => {
  render(<App />);
  await loadFolder(makeFolder(3));
  selectFeature(0, "area");
  selectFeature(1, "mean");
  await waitFor(() => expect(queryAll(".point")).toHaveLength(3));

  hoverPoint(1);
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "blob:001.png");

  hoverPoint(0);
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "blob:000.png");
});

test("loading a second folder with the same features shows its points", async () => {
  render(<App />);
  await loadFolder(makeFolder(3));
  selectFeature(0, "area");
  selectFeature(1, "mean");

  await loadFolder(makeFolder(5, { prefix: "b" }));

  expect(queryAll(".point")).toHaveLength(5);
  hoverPoint(4);
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "blob:b004.png");
  expect(within(queryAll(".side-pannel")[0]).getByText("area")).toBeInTheDocument();
  expect(within(queryAll(".side-pannel")[0]).getByText("mean")).toBeInTheDocument();
});

test("loading a second folder without the selected features plots its first features", async () => {
  render(<App />);
  await loadFolder(makeFolder(3));
  selectFeature(0, "area");
  selectFeature(1, "mean");

  await loadFolder(makeFolder(5, { prefix: "b", features: ["width", "height"] }));

  expect(selectedFeatures()).toEqual(["width", "height"]);
  expect(queryAll(".point")).toHaveLength(5);
  expect(screen.queryByText("area")).not.toBeInTheDocument();
  expect(screen.queryByText("mean")).not.toBeInTheDocument();
});

test.each(["tif", "tiff", "TIF"])(
  "hovering a point shows the thumbnail of a .%s image",
  async (extension) => {
    render(<App />);
    await loadFolder(makeFolder(3, { extension }));
    selectFeature(0, "area");
    selectFeature(1, "mean");

    hoverPoint(1);

    // Most browsers cannot display TIFF files
    expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "data:image/png;base64,AAAA");
  }
);


test("the plot shows real values and hides images without a value", async () => {
  const csv = [
    ",area,mean,species,id,thumbnail,image_file",
    "0,100,5,a,0,AAAA,000.png",
    "1,200,,b,1,AAAA,001.png",
    "2,900,7,a,2,AAAA,002.png",
  ].join("\n");
  const images = [0, 1, 2].map((i) => new File(["x"], `00${i}.png`, { type: "image/png" }));
  render(<App />);
  await loadFolder([...images, new File([csv], "features.csv", { type: "text/csv" })]);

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

test("loading a folder shows a plot of its first two features", async () => {
  render(<App />);
  await loadFolder(makeFolder(3, { features: ["label", "area", "mean"] }));

  // Labels identify objects, so they are not selected
  expect(selectedFeatures()).toEqual(["area", "mean"]);
  expect(queryAll(".point")).toHaveLength(3);

  expect(openDropdown(0).map((option) => option.textContent)).toEqual(["label", "area", "mean"]);
});

test("a selected feature is kept, and not selected twice, in a folder without the other", async () => {
  render(<App />);
  await loadFolder(makeFolder(3));
  selectFeature(0, "mean");
  selectFeature(1, "area");

  await loadFolder(makeFolder(5, { prefix: "b", features: ["mean", "width"] }));

  expect(selectedFeatures()).toEqual(["mean", "width"]);
  expect(queryAll(".point")).toHaveLength(5);
});

test.each([
  [[], "No numeric feature found. Two are needed for a plot."],
  [["area"], "Only one numeric feature found (area). Two are needed for a plot."],
  [["label", "area"], "Select a feature for X and Y to see the plot."],
])("a folder with the features %j shows a message", async (features, message) => {
  render(<App />);
  expect(screen.queryByText(/plot/)).not.toBeInTheDocument();

  await loadFolder(makeFolder(3, { features }));

  expect(screen.getByText(message)).toBeInTheDocument();
  expect(queryAll(".point")).toHaveLength(0);
});

test("the preview shows the file name and the original values", async () => {
  const csv = [
    ",label,area,mean,id,thumbnail,image_file",
    "0,7,1234567,0.123456789,0,AAAA,C:\\data\\000.png",
    "1,8,900,2.5,1,AAAA,/data/001.png",
  ].join("\n");
  const images = [0, 1].map((i) => new File(["x"], `00${i}.png`, { type: "image/png" }));
  render(<App />);
  await loadFolder([...images, new File([csv], "features.csv", { type: "text/csv" })]);
  const info = () => queryAll(".tooltip-info > *").map((line) => line.textContent);

  hoverPoint(0);
  expect(info()).toEqual(["000.png", "label7", "area1234567", "mean0.123457"]);

  hoverPoint(1);
  expect(info()).toEqual(["001.png", "label8", "area900", "mean2.5"]);

  selectFeature(0, "label");
  selectFeature(1, "label");
  expect(info()).toEqual(["001.png", "label8"]);
});

test("the preview shows the thumbnail of an image without a file", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  render(<App />);
  const [image0, , ...others] = makeFolder(3);
  await loadFolder([image0, ...others]); // Without 001.png

  hoverPoint(0);
  hoverPoint(1);

  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "data:image/png;base64,AAAA");
  expect(screen.getByText("001.png")).toBeInTheDocument();
  expect(warn).toHaveBeenCalled();
});

test("images are colored by the selected column", async () => {
  const csv = [
    ",file,area,mean,species,id,thumbnail,image_file",
    "0,a.png,100,5,cat,0,AAAA,000.png",
    "1,b.png,200,6,dog,1,AAAA,001.png",
    "2,c.png,900,7,cat,2,AAAA,002.png",
    "3,d.png,900,8,,3,AAAA,003.png",
  ].join("\n");
  const images = [0, 1, 2, 3].map((i) => new File(["x"], `00${i}.png`, { type: "image/png" }));
  const outlines = () => queryAll(".point").map((point) => point.style.outline);
  const legend = () => queryAll(".legend-group").map((group) => group.textContent);
  render(<App />);
  await loadFolder([...images, new File([csv], "features.csv", { type: "text/csv" })]);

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

  // A folder without this column is shown without colors
  await loadFolder(makeFolder(5, { prefix: "b" }));
  expect(outlines()).toEqual(["", "", "", "", ""]);
  expect(queryAll(".legend")).toHaveLength(0);
});

test("embedded data is shown without a folder, with the requested columns", () => {
  const embeddedData = {
    columns: [
      ["id", [7, 8, 9]],
      ["area", [100, 200, 900]],
      ["mean", [5, null, 7]],
      ["species", ["cat", "dog", "cat"]],
    ],
    images: {
      names: ["a.png", "b.png", "c.png"],
      thumbnails: ["data:a", "data:b", "data:c"],
      getPreviewUrl: (i) => `data:preview${i}`,
    },
    selection: { x: "mean", y: null, color: "species" },
  };
  render(<App embeddedData={embeddedData} />);

  expect(screen.queryByText(/Drop an image folder/)).not.toBeInTheDocument();
  expect(selectedFeatures()).toEqual(["mean", "id"]);
  expect(queryAll(".legend-group").map((group) => group.textContent)).toEqual(["cat", "dog"]);
  expect(screen.getByText("1 image not shown (no value)")).toBeInTheDocument();

  hoverPoint(1); // The second image has no value
  expect(screen.getByAltText("tooltip")).toHaveAttribute("src", "data:preview2");
  expect(queryAll(".tooltip-info > *").map((line) => line.textContent)).toEqual([
    "c.png",
    "mean7",
    "id9",
    "speciescat",
  ]);
});
