import base64
import io
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from PIL import Image

from featurescope import apply_from_images_df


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
    n_images = low_open_file_limit + 20
    file_names = [f"{i:03d}.png" for i in range(n_images)]
    for i, file_name in enumerate(file_names):
        Image.fromarray(np.full((8, 8), i, dtype=np.uint8)).save(tmp_path / file_name)
    df = pd.DataFrame({"file_name": file_names, "feature": range(n_images)})

    csv_path = apply_from_images_df(df, tmp_path, filename_column="file_name")

    result = pd.read_csv(csv_path, index_col=0)
    assert len(result) == n_images
    assert result["thumbnail"].notna().all()


def test_uppercase_extension(tmp_path):
    """Test that an image file with an uppercase extension is found."""
    Image.fromarray(np.zeros((8, 8), dtype=np.uint8)).save(tmp_path / "c.JPG")
    df = pd.DataFrame({"file_name": ["c.JPG"], "feature": [1.0]})

    csv_path = apply_from_images_df(df, tmp_path, filename_column="file_name")

    assert len(pd.read_csv(csv_path)) == 1


@pytest.mark.parametrize("dtype", [np.uint8, np.uint16, np.int64, np.float64])
def test_image_column_dtypes(tmp_path, dtype):
    """Test that images are saved as uint8, and rescaled unless they already are."""
    image = np.array([[0, 100], [150, 200]], dtype=dtype)
    df = pd.DataFrame({"image": [image], "feature": [1.0]})

    apply_from_images_df(df, tmp_path, image_column="image")

    saved = np.asarray(Image.open(tmp_path / "000.png"))
    expected = image if dtype == np.uint8 else [[0, 127], [191, 255]]
    assert saved.dtype == np.uint8
    np.testing.assert_array_equal(saved, expected)


def _thumbnail_value(thumbnail: str) -> int:
    """Return the pixel value of the thumbnail of a constant image."""
    pixels = np.asarray(Image.open(io.BytesIO(base64.b64decode(thumbnail))))
    assert pixels.min() == pixels.max()
    return int(pixels.min())


def test_filename_column_matches_rows_with_images(tmp_path):
    """Test that rows listed in another order than the files keep their own image."""
    for file_name, value in {"a.png": 10, "b.png": 20, "c.png": 30}.items():
        Image.fromarray(np.full((8, 8), value, dtype=np.uint8)).save(tmp_path / file_name)
    df = pd.DataFrame({"file_name": ["c.png", "a.png", "b.png"], "feature": [10, 0, 5]})

    csv_path = apply_from_images_df(df, tmp_path, filename_column="file_name")

    result = pd.read_csv(csv_path, index_col=0)
    assert [Path(f).name for f in result["image_file"]] == ["c.png", "a.png", "b.png"]
    assert [_thumbnail_value(t) for t in result["thumbnail"]] == [30, 10, 20]
    assert result["feature"].tolist() == [10, 0, 5]


def test_image_column_saves_images_in_row_order(tmp_path):
    """Test that each row points to its own saved image."""
    values = [30, 10, 20]
    images = [np.full((8, 8), value, dtype=np.uint8) for value in values]
    df = pd.DataFrame({"image": images, "feature": [10, 0, 5]})

    csv_path = apply_from_images_df(df, tmp_path, image_column="image")

    result = pd.read_csv(csv_path, index_col=0)
    saved = [np.unique(Image.open(f)).tolist() for f in result["image_file"]]
    assert saved == [[30], [10], [20]]
    assert [_thumbnail_value(t) for t in result["thumbnail"]] == values
    assert result["feature"].tolist() == [10, 0, 5]


@pytest.mark.parametrize("index", [[0, 1, 0], ["a", "b", "c"], [7, 3, 5]])
def test_ids_are_unique_for_any_index(tmp_path, index):
    """Test that ids are row numbers, whatever the index of the DataFrame."""
    images = [np.zeros((8, 8), dtype=np.uint8)] * 3
    df = pd.DataFrame({"image": images, "feature": [1, 2, 3]}, index=index)

    csv_path = apply_from_images_df(df, tmp_path, image_column="image")

    assert pd.read_csv(csv_path)["id"].tolist() == [0, 1, 2]


def test_original_values_are_saved(tmp_path):
    """Test that all columns are saved unchanged, except those that contain images."""
    df = pd.DataFrame(
        {
            "image": [np.zeros((8, 8), dtype=np.uint8)] * 3,
            "label": [1, 2, 3],
            "area": [100, 200, 900],
            "mean": [0.5, np.nan, 1.5],
            "species": ["a", "b", "a"],
            "is_valid": [True, False, True],
        }
    )

    csv_path = apply_from_images_df(df.copy(), tmp_path, image_column="image")

    result = pd.read_csv(csv_path, index_col=0)
    features = ["label", "area", "mean", "species", "is_valid"]
    pd.testing.assert_frame_equal(result[features], df[features])
    assert result.columns.tolist() == [*features, "id", "thumbnail", "image_file"]
