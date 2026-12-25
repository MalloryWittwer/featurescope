import numpy as np
import pandas as pd
import pytest
from PIL import Image

from featurescope import apply_from_label_image_df, apply_to_label_image


def test_folder_with_uppercase_image_is_not_empty(tmp_path):
    """Test that existing images with an uppercase extension are detected."""
    Image.fromarray(np.zeros((8, 8), dtype=np.uint8)).save(tmp_path / "a.PNG")
    label_image = np.ones((8, 8), dtype=int)

    with pytest.raises(RuntimeError, match="not empty"):
        apply_to_label_image(tmp_path, label_image)


@pytest.fixture
def label_image():
    """Two square objects."""
    label_image = np.zeros((10, 10), dtype=int)
    label_image[1:4, 1:4] = 1
    label_image[5:9, 5:9] = 2
    return label_image


@pytest.mark.parametrize("dtype", [np.uint16, np.int32, np.int64, np.float32, np.float64])
@pytest.mark.parametrize("from_df", [False, True])
def test_crops_share_the_intensity_range_of_the_image(
    tmp_path, label_image, dtype, from_df
):
    """Test that non-uint8 images are rescaled over the whole image, so crops are comparable."""
    image = np.zeros((10, 10), dtype=dtype)
    image[label_image == 1] = 1000
    image[label_image == 2] = 2000
    image[0, 9] = 4000  # The maximum is outside of the objects

    if from_df:
        df = pd.DataFrame({"label": [1, 2], "feature": [1.0, 2.0]})
        apply_from_label_image_df(df, tmp_path, label_image, image)
    else:
        apply_to_label_image(tmp_path, label_image, image=image)

    assert np.unique(Image.open(tmp_path / "000.png")).tolist() == [63]
    assert np.unique(Image.open(tmp_path / "001.png")).tolist() == [127]


def test_uint8_crops_are_unchanged_and_featurizer_gets_original_values(
    tmp_path, label_image
):
    """Test that only the saved images are rescaled."""
    image_uint8 = np.where(label_image == 1, 10, 20).astype(np.uint8)
    apply_to_label_image(tmp_path / "uint8", label_image, image=image_uint8)
    assert np.unique(Image.open(tmp_path / "uint8" / "000.png")).tolist() == [10]

    means = []

    def featurizer(image):
        means.append(float(image.mean()))
        return {"mean": means[-1]}

    image_float = np.where(label_image == 1, 0.25, 0.75)
    apply_to_label_image(
        tmp_path / "float", label_image, image=image_float, featurizer_func=featurizer
    )
    assert means == [0.25, 0.75]


def test_features_belong_to_their_object(tmp_path):
    """Test the properties, featurizer values and crops of two rectangles."""
    label_image = np.zeros((10, 10), dtype=int)
    label_image[0:2, 0:3] = 1  # 6 pixels
    label_image[4:8, 2:7] = 2  # 20 pixels
    image = np.zeros((10, 10), dtype=np.uint8)
    image[label_image == 1] = 100
    image[label_image == 2] = 50

    csv_path = apply_to_label_image(
        tmp_path,
        label_image,
        image=image,
        properties=["area"],
        featurizer_func=lambda image: {"mean": float(image.mean())},
    )

    result = pd.read_csv(csv_path, index_col=0)
    # Two values are normalized to 0.1 (lowest) and 0.9 (highest)
    assert result["area"].tolist() == pytest.approx([0.1, 0.9])
    assert result["mean"].tolist() == pytest.approx([0.9, 0.1])
    crops = [np.asarray(Image.open(f)) for f in result["image_file"]]
    assert [crop.shape for crop in crops] == [(2, 3), (4, 5)]
    assert [np.unique(crop).tolist() for crop in crops] == [[100], [50]]
