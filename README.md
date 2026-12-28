# 🫧 Featurescope: Image Feature Visualization

[![DOI](https://zenodo.org/badge/465379841.svg)](https://doi.org/10.5281/zenodo.18154793)

https://github.com/user-attachments/assets/0ef54f8d-98fb-4a15-abdc-2d62902fecd1
> 👆🏼 Jellyfish dataset from [Kaggle](https://www.kaggle.com/datasets/anshtanwar/jellyfish-types); features extracted with [DinoV2](https://github.com/facebookresearch/dinov2) and projected using PCA.

The **Featurescope** is a viewer that helps you understand how numerical features are distributed in a dataset of images, or among the objects of a segmented image.

- Open it from Python, in a notebook or in your web browser.
- Choose which features to plot in X and Y, and a column to color by.
- Explore the data by zooming in and out and hovering over images.

Image features can be measurements, embedding values, or other numerical outputs from image analysis.

## Installation

You can install the `featurescope` Python package using `pip`:

```sh
pip install featurescope
```

or clone this repository and install the development version:

```sh
git clone https://github.com/MalloryWittwer/featurescope.git
cd featurescope
pip install -e python
```

## Usage

`featurescope.view()` shows a Pandas dataframe of features together with the images. The rows in the dataframe either represent images, objects in a segmented image.

### Images

![image-workflow](./assets/image-workflow.png )

Pass a list of image files, or of NumPy arrays, in the same order as the rows.

```python
from pathlib import Path

import pandas as pd
from skimage.io import imread
import featurescope

def compute_features(image):  # Replace this with your own features
    return {"mean": image.mean(), "std": image.std()}

files = sorted(Path("images").glob("*.png"))
df = pd.DataFrame([compute_features(imread(file)) for file in files])

viewer = featurescope.view(df, images=files)
```

➡️ For more details, see our notebook tutorial: [image_dataset_features.ipynb](./notebooks/image_dataset_features.ipynb)

### Objects in a segmented image

![labels-workflow](./assets/labels-workflow.png)

Pass the image and the label image, in which each object has its own integer value.

```python
import pandas as pd
import skimage.data
from skimage.measure import label, regionprops_table
import featurescope

image = skimage.data.coins()
labels = label(image > 100)

df = pd.DataFrame(
    regionprops_table(labels, image, properties=["label", "area", "eccentricity"])
)

viewer = featurescope.view(df, images=image, labels=labels)
```

➡️ For more details, see our notebook tutorial: [segmentation_mask_features.ipynb](./notebooks/segmentation_mask_features.ipynb)

### Open or save the viewer

```python
viewer                      # In a notebook (Jupyter, marimo): displays the viewer
viewer.open()               # In a script: opens the viewer in your web browser
viewer.save("viewer.html")  # Saves the viewer as a file that works offline
```

Use `x`, `y` and `color` to choose the columns to display first, for example `featurescope.view(df, images=files, x="mean", y="std")`.

## Development

The viewer in the Python package is a build of the `web` folder. After changing the web application, run these commands in that folder:

```sh
npm ci                # Installs the dependencies
npm run build:viewer  # Updates the viewer in the Python package
```

To run the tests, use these commands in the root folder:

```sh
npm test --prefix web             # Tests the web application (after `npm ci`)
uv run --directory python pytest  # Tests the Python package
```

## License

This software is distributed under the terms of the [BSD-3](http://opensource.org/licenses/BSD-3-Clause) license.

## Issues

If you encounter any problems, please file an issue along with a detailed description.
