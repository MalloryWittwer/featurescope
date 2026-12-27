# Make the page of the website (demo/index.html), which `npm run deploy` publishes.
# It needs the `featurescope` package and the jellyfish images, which are not in the repository.
from pathlib import Path

import featurescope
import pandas as pd

ROOT = Path(__file__).parents[2]
IMAGES = ROOT / "data" / "mauve_stinger_jellyfish"
OUTPUT = ROOT / "web" / "demo" / "index.html"

df = pd.read_csv(IMAGES / "dataset.csv")
files = [IMAGES / Path(path).name for path in df["image_file"]]

OUTPUT.parent.mkdir(exist_ok=True)
print("Saved:", featurescope.view(df[["PCA-0", "PCA-1"]], images=files).save(OUTPUT))
