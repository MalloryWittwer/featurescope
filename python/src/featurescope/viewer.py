import base64
import html
import io
import json
import math
import os
import secrets
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import List, Optional, Sequence, Tuple, Union

import numpy as np
import pandas as pd
from PIL import Image, ImageOps
from pandas.api.types import is_bool_dtype, is_integer_dtype, is_numeric_dtype
from skimage.measure import regionprops
from tqdm import tqdm

THUMBNAIL_SIZE = int(os.getenv("THUMBNAIL_SIZE", 64))
PREVIEW_SIZE = 256
NOTEBOOK_HEIGHT = 600

# The web app in a single file, made with `npm run build:viewer` in the web folder
VIEWER_PATH = Path(__file__).parent / "viewer.html"
DATA_PLACEHOLDER = "__FEATURESCOPE_DATA__"


class Viewer:
    """A web page with images and their features. Notebooks display it as the output of a cell."""

    def __init__(self, page: str, n_images: int):
        self._page = page
        self._n_images = n_images

    def save(self, path: Union[Path, str]) -> Path:
        """Save the viewer as an HTML file, which works offline. The file contains the images: anyone you send it to can see them."""
        path = Path(path)
        path.write_text(self._page, encoding="utf-8")
        return path

    def open(self) -> None:
        """Open the viewer in the web browser. To reload the page or open it again later, use `save` instead."""
        if not _open_in_browser(self._page):
            print("⚠️ The browser did not open the viewer. Use `.save(...)` instead.")

    def __repr__(self) -> str:
        return f"<Viewer with {self._n_images} images: use .open() or .save(...)>"

    def _repr_html_(self) -> str:
        """Display the viewer in Jupyter."""
        return (
            f'<iframe srcdoc="{html.escape(self._page)}" '
            f'style="width: 100%; height: {NOTEBOOK_HEIGHT}px; border: 0"></iframe>'
        )

    def _display_(self):
        """Display the viewer in marimo, which limits the size of other outputs."""
        import marimo

        return marimo.iframe(self._page, height=f"{NOTEBOOK_HEIGHT}px")


def _open_in_browser(page: str, timeout: float = 30) -> bool:
    """Send the page to the web browser once, and return whether the browser received it.
    Some browsers cannot read temporary files (e.g. those installed with snap), so we use a local server.
    """
    url_path = f"/{secrets.token_urlsafe()}"  # So that nobody else can request the page
    is_sent = False

    class Handler(BaseHTTPRequestHandler):
        timeout = 1  # Browsers may open connections that they don't use

        def do_GET(self):
            nonlocal is_sent
            if self.path != url_path:
                self.send_error(404)
                return
            content = page.encode("utf-8")
            self.connection.settimeout(timeout)
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            is_sent = True

        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.timeout = 1
        if not webbrowser.open(f"http://127.0.0.1:{server.server_port}{url_path}"):
            return False
        deadline = time.monotonic() + timeout
        while not is_sent and time.monotonic() < deadline:
            server.handle_request()
    return is_sent


def _load_image(image_file: Union[Path, str]) -> Image.Image:
    """Load an image using Pillow."""
    image_path = Path(image_file)
    if not image_path.exists():
        raise FileNotFoundError(f"Image file does not exist: {image_path}")
    try:
        pil_image = Image.open(image_path)
    except Exception as e:
        raise OSError(f"Could not read image file {image_path}: {e}") from e

    return pil_image


def _letterbox_resize(pil_image: Image.Image) -> Image.Image:
    """Resize a PIL image to a square thumbnail in letterbox style (with black margins)."""
    pil_image = pil_image.convert("RGB")
    thumbnail = ImageOps.pad(
        pil_image,
        size=(THUMBNAIL_SIZE, THUMBNAIL_SIZE),
        method=Image.Resampling.LANCZOS,
        color=(0, 0, 0),
        centering=(0.5, 0.5),
    )

    return thumbnail


def _intensity_range(image: np.ndarray) -> Tuple[float, float]:
    """Return the minimum and maximum finite values of an image."""
    finite_values = image[np.isfinite(image)]
    if finite_values.size == 0:
        return 0.0, 0.0
    return float(finite_values.min()), float(finite_values.max())


def _to_display_image(
    image: np.ndarray, intensity_range: Optional[Tuple[float, float]] = None
) -> Image.Image:
    """Convert an array to an 8-bit PIL image that can be displayed and saved as PNG.
    Boolean and uint8 images are left unchanged. Other images are rescaled from `intensity_range` (by default, their own range) to [0, 255].
    """
    if image.dtype in (np.uint8, bool):
        return Image.fromarray(image)

    low, high = _intensity_range(image) if intensity_range is None else intensity_range
    scale = (high - low) or 1.0  # to avoid division by zero
    scaled = np.clip((image.astype(np.float64) - low) / scale, 0, 1) * 255
    return Image.fromarray(np.nan_to_num(scaled).astype(np.uint8))


def _contains_images(column: pd.Series) -> bool:
    """Check if a DataFrame column contains images (NumPy arrays or PIL images)."""
    return any(isinstance(value, (np.ndarray, Image.Image)) for value in column)


def _encode_image(pil_image: Image.Image, image_format: str) -> str:
    """Encode an image as a data URL."""
    output = io.BytesIO()
    pil_image.save(output, format=image_format, quality=85)
    encoded = base64.b64encode(output.getvalue()).decode("ascii")
    return f"data:image/{image_format.lower()};base64,{encoded}"


def _make_preview(pil_image: Image.Image) -> Image.Image:
    """Reduce an image to an RGB image of at most PREVIEW_SIZE pixels in width and height."""
    # Pillow clips 16-bit, 32-bit and float images to [0, 255], so rescale them first
    if pil_image.mode.startswith(("I", "F")):
        pil_image = _to_display_image(np.asarray(pil_image))
    elif pil_image.mode not in ("L", "RGB"):
        pil_image = pil_image.convert("RGB")
    pil_image.thumbnail((PREVIEW_SIZE, PREVIEW_SIZE), Image.Resampling.LANCZOS)
    # Photos may have to be rotated, as browsers do
    return ImageOps.exif_transpose(pil_image).convert("RGB")


def _encode_images(images: list) -> Tuple[List[str], List[str]]:
    """Return the encoded thumbnails and previews of images, given as file paths or arrays."""
    thumbnails = []
    previews = []
    for row, image in enumerate(tqdm(images, desc="Reading images")):
        if isinstance(image, np.ndarray):
            try:
                preview = _make_preview(_to_display_image(image))
            except (TypeError, ValueError) as e:
                raise ValueError(
                    f"Image {row} is not a grayscale or RGB image: it has the shape {image.shape} and type {image.dtype}."
                ) from e
        else:
            with _load_image(image) as pil_image:
                preview = _make_preview(pil_image)
        # JPEG files are smaller, but artifacts are visible in very small images
        image_format = "PNG" if max(preview.size) <= THUMBNAIL_SIZE else "JPEG"
        thumbnails.append(_encode_image(_letterbox_resize(preview), image_format))
        previews.append(_encode_image(preview, image_format))
    return thumbnails, previews


def _crop_objects(
    df: pd.DataFrame, labels: np.ndarray, image: Optional[np.ndarray] = None
) -> List[np.ndarray]:
    """Return a crop of the object of each row, on a black background. Without an image, the crops show the masks."""
    if "label" not in df.columns:
        raise ValueError(
            "`df` needs a column named 'label' with the label of each object in `labels`. If you use `regionprops_table`, add \"label\" to its `properties`."
        )
    labels = np.asarray(labels)
    if labels.ndim != 2 or not np.issubdtype(labels.dtype, np.integer):
        raise ValueError(
            f"`labels` must be a 2D array of integers, with a different value for each object. It has the shape {labels.shape} and type {labels.dtype}."
        )

    if image is None:
        display_image = (labels != 0).astype(np.uint8) * 255
    else:
        image = np.asarray(image)
        if image.shape[:2] != labels.shape or image.shape[2:] not in [(), (3,), (4,)]:
            raise ValueError(
                f"With `labels`, `images` must be one grayscale or RGB image of the same size as `labels`. It has the shape {image.shape}, and `labels` has the shape {labels.shape}."
            )
        # Convert the whole image at once, so that all objects have the same contrast
        display_image = np.asarray(_to_display_image(image))

    objects = {
        region.label: region for region in regionprops(labels, intensity_image=display_image)
    }
    missing = [label for label in df["label"].unique() if label not in objects]
    if missing:
        listed = ", ".join(map(str, missing[:5])) + (", ..." if len(missing) > 5 else "")
        raise ValueError(
            f"Some values of the column 'label' are not in `labels` ({len(missing)} in total): {listed}."
        )
    return [objects[label].image_intensity for label in df["label"]]


def _to_json_values(column: pd.Series) -> list:
    """Convert a column to numbers or text. Missing and infinite values become None."""
    column = column.infer_objects()
    if not is_numeric_dtype(column) or is_bool_dtype(column):
        return [
            None if is_missing else str(value)
            for value, is_missing in zip(column, column.isna())
        ]
    convert = int if is_integer_dtype(column) else float
    return [
        convert(value) if not is_missing and math.isfinite(value) else None
        for value, is_missing in zip(column, column.isna())
    ]


def _check_selection(columns: dict, x, y, color) -> None:
    """Check that the columns to display exist and can be used."""
    for argument, name in {"x": x, "y": y, "color": color}.items():
        if name is None:
            continue
        if str(name) not in columns:
            raise ValueError(
                f"`{argument}`: there is no column {name!r}. Available columns: {', '.join(columns)}."
            )
        values = [value for value in columns[str(name)] if value is not None]
        is_text = any(isinstance(value, str) for value in values)
        if argument != "color" and (is_text or not values):
            raise ValueError(f"`{argument}`: the column {name!r} has no numbers to plot.")
        if argument == "color" and (
            not values or (is_text and len(set(values)) == len(values))
        ):
            raise ValueError(
                f"`color`: all values of the column {name!r} are different or missing, so there are no groups to color."
            )


def view(
    df: pd.DataFrame,
    images: Union[Sequence[Union[Path, str, np.ndarray]], np.ndarray, None] = None,
    *,
    labels: Optional[np.ndarray] = None,
    x: Optional[str] = None,
    y: Optional[str] = None,
    color: Optional[str] = None,
) -> Viewer:
    """
    View images, or objects in a segmented image, arranged by their features. Each row of the DataFrame is one image or one object.

    In a notebook, the viewer is displayed as the output of the cell. In a script, use `view(...).open()` to open it in the web browser. Use `view(...).save("file.html")` to save it as a file, which contains the images.

    Examples
    ========

    Images:

    df = pd.DataFrame({"area": [100, 200, 900], "mean": [5.1, 7.3, 6.2]})
    featurescope.view(df, images=["a.png", "b.png", "c.png"])

    Objects in a segmented image:

    df = pd.DataFrame(regionprops_table(labels, image, properties=["label", "area", "eccentricity"]))
    featurescope.view(df, images=image, labels=labels)

    Parameters
    ==========
    - df: A Pandas DataFrame of features. It is not modified.
    - images: The images, in the same order as the rows of `df`: a list of file paths (readable by Pillow's Image.open function) or NumPy arrays. With `labels`, the image that was segmented, as a NumPy array; without it, the viewer shows the masks of the objects.
    - labels: To view objects, a 2D array in which each object has its own integer value. The column `label` of `df` says which object each row describes. Objects without a row are not shown.
    - x, y: The numeric columns to display first. By default, the first two are used.
    - color: The column used to color the images.

    Returns
    ==========
    - A Viewer.
    """
    if labels is not None:
        images = _crop_objects(df, labels, images)
    elif images is None:
        raise TypeError("Pass `images`, or `labels` to view the objects of a segmented image.")
    elif isinstance(images, (str, Path)):
        raise TypeError(
            "`images` must be a list with one image per row, not a single path. For a folder, use for example `sorted(Path(folder).glob('*.png'))`."
        )
    images = list(images)
    if len(images) != len(df):
        raise ValueError(
            f"`df` has {len(df)} rows, but there are {len(images)} images. Each row must have one image."
        )

    kept = [(str(name), col) for name, col in df.items() if not _contains_images(col)]
    columns = {name: _to_json_values(column) for name, column in kept}
    if len(columns) != len(kept):
        raise ValueError("The columns of `df` must have different names.")
    _check_selection(columns, x, y, color)

    thumbnails, previews = _encode_images(images)
    data = {
        "columns": list(columns.items()),
        "names": [
            f"row {index}" if isinstance(image, np.ndarray) else Path(image).name
            for index, image in zip(df.index, images)
        ],
        "thumbnails": thumbnails,
        "previews": previews,
        "x": None if x is None else str(x),
        "y": None if y is None else str(y),
        "color": None if color is None else str(color),
    }
    # "<" could end the script element that contains the data
    data_json = json.dumps(data).replace("<", "\\u003c")
    page = VIEWER_PATH.read_text(encoding="utf-8").replace(DATA_PLACEHOLDER, data_json)
    return Viewer(page, n_images=len(images))
