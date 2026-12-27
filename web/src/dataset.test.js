import { readEmbeddedData } from "./dataset";

afterEach(() => {
  document.body.innerHTML = "";
});

test("the data that Python writes into the page is read", () => {
  // The same keys as in view(), in python/src/featurescope/viewer.py
  const data = {
    columns: [
      ["area", [100, null]],
      ["species", ["cat", "dog"]],
    ],
    names: ["a.png", "b.png"],
    thumbnails: ["data:thumbnail0", "data:thumbnail1"],
    previews: ["data:preview0", "data:preview1"],
    x: "area",
    y: null,
    color: "species",
  };
  const element = document.createElement("script");
  element.type = "application/json";
  element.id = "featurescope-data";
  element.textContent = JSON.stringify(data);
  document.body.append(element);

  expect(readEmbeddedData()).toEqual({
    columns: [
      ["area", [100, null]],
      ["species", ["cat", "dog"]],
    ],
    images: {
      names: ["a.png", "b.png"],
      thumbnails: ["data:thumbnail0", "data:thumbnail1"],
      previews: ["data:preview0", "data:preview1"],
    },
    selection: { x: "area", y: null, color: "species" },
  });
});

test("a page without data gives null", () => {
  expect(readEmbeddedData()).toBeNull();
});
