import numpy as np
import pandas as pd
import pytest
from PIL import Image

from featurescope import apply_from_label_image_df


def test_rows_are_matched_with_objects_by_label(tmp_path):
    """Test that rows listed in another order than the labels keep their own object."""
    label_image = np.zeros((10, 10), dtype=int)
    label_image[0:3, 0:3] = 1
    label_image[4:7, 0:3] = 2
    label_image[4:7, 5:8] = 3
    image = (label_image * 10).astype(np.uint8)  # Intensities 10, 20 and 30
    df = pd.DataFrame({"label": [3, 1, 2], "feature": [10, 0, 5]})

    csv_path = apply_from_label_image_df(df, tmp_path, label_image, image)

    result = pd.read_csv(csv_path, index_col=0)
    crops = [np.unique(Image.open(f)).tolist() for f in result["image_file"]]
    assert crops == [[30], [10], [20]]
    assert result["feature"].tolist() == [10, 0, 5]
    assert result["label"].tolist() == [3, 1, 2]
    assert "image_intensity" not in result.columns


def test_labels_must_match(tmp_path):
    """Test that a DataFrame with an unknown label is refused."""
    label_image = np.array([[1, 0], [0, 2]])
    df = pd.DataFrame({"label": [1, 3], "feature": [0, 1]})

    with pytest.raises(RuntimeError, match="don't match"):
        apply_from_label_image_df(df, tmp_path, label_image)
