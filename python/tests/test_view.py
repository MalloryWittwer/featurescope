import base64
import io
import json
import re
import threading
import urllib.error
import urllib.request

import numpy as np
import pandas as pd
import pytest
from PIL import Image
from skimage.measure import regionprops_table

from featurescope import view, viewer


def _read_data(page: str) -> dict:
    """Return the data that is embedded in a page."""
    data = re.search(r'id="featurescope-data">(.*?)</script>', page, re.DOTALL)[1]
    return json.loads(data)


def _decode(url: str) -> Image.Image:
    return Image.open(io.BytesIO(base64.b64decode(url.split(",")[1])))


def _constant_images(*values, size=8):
    return [np.full((size, size), value, dtype=np.uint8) for value in values]


@pytest.fixture
def df() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "id": [7, 8, 9],
            "area": [100.0, np.nan, np.inf],
            "species": ["cat", None, "cat"],
            "is_valid": [True, False, True],
        },
        index=[5, 6, 7],
    )


def test_page_contains_the_dataframe(df):
    """Test that all columns are kept, with None for missing and infinite values."""
    original = df.copy()

    data = _read_data(view(df, images=_constant_images(10, 20, 30))._page)

    assert data["columns"] == [
        ["id", [7, 8, 9]],
        ["area", [100.0, None, None]],
        ["species", ["cat", None, "cat"]],
        ["is_valid", ["True", "False", "True"]],
    ]
    assert data["names"] == ["row 5", "row 6", "row 7"]
    assert [data["x"], data["y"], data["color"]] == [None, None, None]
    pd.testing.assert_frame_equal(df, original)


def test_images_from_arrays_and_paths(df, tmp_path):
    """Test that arrays and files give the same images, in the order of the rows."""
    arrays = _constant_images(30, 10, 20)
    paths = [tmp_path / name for name in ["c.png", "a.png", "b.png"]]
    for path, array in zip(paths, arrays):
        Image.fromarray(array).save(path)

    from_arrays = _read_data(view(df, images=arrays)._page)
    from_paths = _read_data(view(df, images=paths)._page)
    from_strings = _read_data(view(df, images=pd.Series(map(str, paths)))._page)

    assert from_paths["names"] == from_strings["names"] == ["c.png", "a.png", "b.png"]
    for key in ["thumbnails", "previews"]:
        assert from_arrays[key] == from_paths[key] == from_strings[key]
        values = [np.unique(_decode(url)).tolist() for url in from_arrays[key]]
        assert values == [[30], [10], [20]]


def test_size_of_previews(tmp_path):
    """Test that large images are reduced and rotated like in a browser, and small ones kept."""
    large = Image.new("RGB", (1000, 500))
    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: rotated by 90 degrees
    large.save(tmp_path / "large.jpg", exif=exif)
    small = np.arange(28 * 20, dtype=np.uint16).reshape(20, 28) * 100
    df = pd.DataFrame({"a": [1, 2]})

    data = _read_data(view(df, images=[tmp_path / "large.jpg", small])._page)

    previews = [_decode(url) for url in data["previews"]]
    assert [preview.format for preview in previews] == ["JPEG", "PNG"]
    assert [preview.size for preview in previews] == [(128, 256), (28, 20)]
    assert [_decode(url).size for url in data["thumbnails"]] == [(64, 64), (64, 64)]
    assert previews[1].getextrema() == ((0, 255),) * 3  # 16-bit images use the full range


@pytest.fixture
def low_open_file_limit():
    """Allow at most 100 open files during a test."""
    resource = pytest.importorskip("resource")  # Not available on Windows
    soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
    resource.setrlimit(resource.RLIMIT_NOFILE, (100, hard))
    yield 100
    resource.setrlimit(resource.RLIMIT_NOFILE, (soft, hard))


def test_more_images_than_open_file_limit(tmp_path, low_open_file_limit):
    """Test that image files are not all kept open at the same time."""
    paths = [tmp_path / f"{i:03d}.png" for i in range(low_open_file_limit + 20)]
    for path in paths:
        Image.fromarray(np.zeros((8, 8), dtype=np.uint8)).save(path)

    data = _read_data(view(pd.DataFrame({"a": range(len(paths))}), images=paths)._page)

    assert len(data["previews"]) == len(paths)


@pytest.mark.parametrize("dtype", [np.uint8, np.uint16, np.int64, np.float64])
def test_contrast_of_arrays(dtype):
    """Test that images are rescaled to [0, 255], unless they are uint8."""
    image = np.array([[0, 100], [150, 200]], dtype=dtype)
    data = _read_data(view(pd.DataFrame({"a": [1]}), images=[image])._page)
    preview = np.asarray(_decode(data["previews"][0]).convert("L"))
    expected = image if dtype == np.uint8 else [[0, 127], [191, 255]]
    np.testing.assert_array_equal(preview, expected)


@pytest.mark.parametrize("low, high, dtype", [(500, 4000, np.uint16), (0, 1, np.float32)])
def test_contrast_of_files(tmp_path, low, high, dtype):
    """Test that 16-bit and float files show dark and bright pixels."""
    ramp = np.linspace(low, high, 64 * 64).reshape(64, 64).astype(dtype)
    Image.fromarray(ramp).save(tmp_path / "ramp.TIF")
    data = _read_data(view(pd.DataFrame({"a": [1]}), images=[tmp_path / "ramp.TIF"])._page)
    for key in ["thumbnails", "previews"]:
        pixels = np.asarray(_decode(data[key][0]))
        assert (pixels.min(), pixels.max()) == (0, 255)
        assert 120 < pixels.mean() < 135


def test_selected_columns(df):
    data = _read_data(
        view(df, _constant_images(1, 2, 3), x="area", y="id", color="species")._page
    )
    assert [data["x"], data["y"], data["color"]] == ["area", "id", "species"]


@pytest.mark.parametrize(
    "selection, message",
    [
        ({"x": "Area"}, "`x`: there is no column 'Area'. Available columns: id, area"),
        ({"y": "species"}, "`y`: the column 'species' has no numbers"),
        ({"color": "file"}, "`color`: all values of the column 'file' are different"),
    ],
)
def test_wrong_columns(df, selection, message):
    df["file"] = ["a", "b", "c"]
    with pytest.raises(ValueError, match=re.escape(message)):
        view(df, _constant_images(1, 2, 3), **selection)


def test_wrong_images(df, tmp_path):
    with pytest.raises(ValueError, match="3 rows, but there are 2 images"):
        view(df, images=_constant_images(1, 2))
    with pytest.raises(TypeError, match="not a single path"):
        view(df, images=tmp_path)
    with pytest.raises(FileNotFoundError, match="missing.png"):
        view(df, images=[tmp_path / "missing.png"] * 3)
    with pytest.raises(ValueError, match=r"Image 1 .* shape \(5, 8, 8\)"):
        view(df, images=[np.zeros((8, 8)), np.zeros((5, 8, 8), np.uint8), np.zeros((8, 8))])


def test_columns_of_images_are_left_out(df):
    df["image"] = _constant_images(1, 2, 3)
    names = [name for name, _ in _read_data(view(df, df["image"])._page)["columns"]]
    assert names == ["id", "area", "species", "is_valid"]


@pytest.fixture
def labels() -> np.ndarray:
    """Three objects: a square, a triangle and a rectangle, with the labels 1, 2 and 5."""
    labels = np.zeros((12, 12), dtype=np.int32)
    labels[0:3, 0:3] = 1
    labels[4:8, 0:4] = np.tril(np.full((4, 4), 2))
    labels[4:6, 6:11] = 5
    return labels


@pytest.mark.parametrize("dtype", [np.uint8, np.uint16, np.float32])
def test_objects_are_matched_by_label(labels, dtype):
    """Test that filtered and reordered rows show their own object, with the same contrast."""
    image = np.full(labels.shape, 255, dtype=dtype)  # Around the objects
    image[labels == 1] = 0
    image[labels == 2] = 51
    image[labels == 5] = 102
    df = pd.DataFrame(regionprops_table(labels, image, properties=["label", "area"]))
    df = df[df["label"] != 1].sort_values("label", ascending=False)
    original = df.copy()

    for _ in range(2):
        data = _read_data(view(df, images=image, labels=labels)._page)

    assert dict(data["columns"]) == {"label": [5, 2], "area": [10, 10]}
    crops = [np.asarray(_decode(url).convert("L")) for url in data["previews"]]
    np.testing.assert_array_equal(crops[0], np.full((2, 5), 102))
    np.testing.assert_array_equal(crops[1], np.tril(np.full((4, 4), 51)))
    pd.testing.assert_frame_equal(df, original)


def test_objects_without_an_image(labels):
    """Test that the masks are shown."""
    data = _read_data(view(pd.DataFrame({"label": [2, 1]}), labels=labels)._page)

    masks = [np.asarray(_decode(url).convert("L")) for url in data["previews"]]
    np.testing.assert_array_equal(masks[0], np.tril(np.full((4, 4), 255)))
    np.testing.assert_array_equal(masks[1], np.full((3, 3), 255))


def test_objects_in_an_rgb_image(labels):
    image = np.zeros((*labels.shape, 3), dtype=np.uint8)
    image[labels == 5] = [10, 20, 30]
    data = _read_data(view(pd.DataFrame({"label": [5]}), image, labels=labels)._page)
    assert _decode(data["previews"][0]).getcolors() == [(10, (10, 20, 30))]


def test_wrong_objects(labels):
    df = pd.DataFrame({"label": [1, 7, 2, 0]})
    with pytest.raises(ValueError, match=r"not in `labels` \(2 in total\): 7, 0\."):
        view(df, labels=labels)
    with pytest.raises(ValueError, match="needs a column named 'label'"):
        view(pd.DataFrame({"area": [1]}), labels=labels)
    with pytest.raises(ValueError, match="2D array of integers.* type bool"):
        view(df, labels=labels > 0)
    with pytest.raises(ValueError, match=r"same size as `labels`.*\(5, 12\).*\(12, 12\)"):
        view(df, images=labels[:5], labels=labels)
    with pytest.raises(TypeError, match="Pass `images`, or `labels`"):
        view(df)


def test_text_cannot_end_the_data(df):
    """Test that text that looks like HTML does not break the page."""
    df["species"] = ["</script><script>alert(1)</script>", "<!--", "é"]
    data = _read_data(view(df, _constant_images(1, 2, 3))._page)
    assert dict(data["columns"])["species"] == df["species"].tolist()


def test_save_and_notebook_output(df, tmp_path):
    """Test that saving twice works, and that the notebook output contains the same page."""
    result = view(df, images=_constant_images(1, 2, 3))

    for _ in range(2):
        path = result.save(tmp_path / "view.html")
    page = path.read_text(encoding="utf-8")

    assert _read_data(page)["columns"][0] == ["id", [7, 8, 9]]
    assert '<div id="root"></div>' in page
    assert result._repr_html_().startswith('<iframe srcdoc="&lt;!DOCTYPE html&gt;')
    assert "3 images" in repr(result)


def test_open_sends_the_page_to_the_browser(df, monkeypatch):
    """Test that the browser gets the page, also if it requests something else first."""
    received = []

    def request(url):
        with pytest.raises(urllib.error.HTTPError):
            urllib.request.urlopen(url.rsplit("/", 1)[0] + "/favicon.ico")
        received.append(urllib.request.urlopen(url).read().decode("utf-8"))

    threads = []

    def open_browser(url):
        threads.append(threading.Thread(target=request, args=(url,)))
        threads[0].start()
        return True

    monkeypatch.setattr(viewer.webbrowser, "open", open_browser)
    result = view(df, images=_constant_images(1, 2, 3))

    result.open()
    threads[0].join()

    assert received == [result._page]


@pytest.mark.parametrize("is_opened", [True, False])
def test_open_without_a_browser(monkeypatch, is_opened):
    """Test that a script does not wait forever if the page is not requested."""
    monkeypatch.setattr(viewer.webbrowser, "open", lambda url: is_opened)
    assert not viewer._open_in_browser("page", timeout=0.1)
