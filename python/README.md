# 🫧 Featurescope: Image Feature Visualization

[![DOI](https://zenodo.org/badge/465379841.svg)](https://doi.org/10.5281/zenodo.18154793)

https://github.com/user-attachments/assets/d14add7f-7124-4bd7-b960-313e480738c3
> 👆🏼 Jellyfish dataset from [Kaggle](https://www.kaggle.com/datasets/anshtanwar/jellyfish-types); features extracted with [DinoV2](https://github.com/facebookresearch/dinov2) and projected using PCA. [Try this example in your browser!](https://mallorywittwer.github.io/featurescope/)

The **Featurescope** is a viewer that helps you understand how numerical features are distributed in a dataset of images, or among the objects of a segmented image.

- Open it from Python, in a notebook or in your web browser.
- Choose which features to plot in X and Y, and a column to color by.
- Explore the data by zooming in and out of the canvas, and hover over an image to see its values.

Image features can be measurements, embedding values, or other numerical outputs from image analysis.

> [!NOTE]
> Looking for the initial project, *Spheriscope*? You can find it on the [spheriscope](https://github.com/MalloryWittwer/spheriscope/tree/spheriscope) branch. However, we're not planning to develop this project further at the moment.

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

`featurescope.view()` shows a Pandas dataframe of features together with the images. Each row of the dataframe is one image, or one object in a segmented image.

### Images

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

### Objects in a segmented image

Pass the image and the label image, in which each object has its own integer value. The rows are matched with the objects by the `label` column, so you can filter or sort the dataframe first.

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
df = df[df["area"].between(50, 5000)]  # Leave out specks and merged objects

viewer = featurescope.view(df, images=image, labels=labels)
```

Without `images`, the viewer shows the masks of the objects. To compute your own features, use the `extra_properties` of [regionprops_table](https://scikit-image.org/docs/stable/api/skimage.measure.html#skimage.measure.regionprops_table).

### Open or save the viewer

```python
viewer                      # In a notebook (Jupyter, marimo): displays the viewer
viewer.open()               # In a script: opens the viewer in your web browser
viewer.save("viewer.html")  # Saves the viewer as a file that works offline
```

Use `x`, `y` and `color` to choose the columns to display first, for example `featurescope.view(df, images=files, x="mean", y="std")`.

## FAQ

### Does the data remain local?

Yes! Your images are *not* uploaded to a remote server. However, the viewer contains small copies of them (up to 256 pixels wide or high). If you share the saved file, or a notebook that displays the viewer, you also share these images.

### How many images can I view?

A few thousand images work well. The viewer takes up space in the notebook or in the saved file: about 45 MB for 3,000 photos.

## Development

The viewer in the Python package is a build of the `web` folder. After changing the web application, run these commands in that folder:

```sh
npm ci                       # Installs the dependencies
npm run build:viewer         # Updates the viewer in the Python package
python scripts/make-demo.py  # Updates the demo page (needs the jellyfish images in the data folder)
npm run deploy               # Publishes the demo page
```

## License

This software is distributed under the terms of the [BSD-3](http://opensource.org/licenses/BSD-3-Clause) license.

## Issues

If you encounter any problems, please file an issue along with a detailed description.
