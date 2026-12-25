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
  const rows = names.map((name, i) => `${i},0.${i + 1},0.${i + 1},${i},AAAA,images/${name}`);
  const csv = [`,${features.join()},id,thumbnail,image_file`, ...rows].join("\n");
  return [
    ...names.map((name) => new File(["x"], name, { type: `image/${extension}` })),
    new File([csv], "features.csv", { type: "text/csv" }),
  ];
};

const loadFolder = async (files) => {
  fireEvent.change(queryAll("input[type=file]")[0], { target: { files } });
  await screen.findByText(String(files.length - 1)); // Number of images, in the side panel
};

const selectFeature = (dropdownIndex, name) => {
  fireEvent.keyDown(screen.getAllByRole("combobox")[dropdownIndex], { key: "ArrowDown" });
  fireEvent.click(screen.getByText(name));
};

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

test("loading a second folder without the selected features resets the view", async () => {
  render(<App />);
  await loadFolder(makeFolder(3));
  selectFeature(0, "area");
  selectFeature(1, "mean");

  await loadFolder(makeFolder(5, { prefix: "b", features: ["width", "height"] }));

  expect(queryAll(".point")).toHaveLength(0);
  expect(screen.queryByText("area")).not.toBeInTheDocument();
  expect(screen.queryByText("mean")).not.toBeInTheDocument();

  selectFeature(0, "width");
  selectFeature(1, "height");
  expect(queryAll(".point")).toHaveLength(5);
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
