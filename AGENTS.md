# Featurescope

## Audit decisions

Design choices made by the maintainer. Do not propose to change them again unless something changed materially.

**Python package**

- design-audit: `view()` is the only public function, chosen over separate functions for images and objects because users should not have to choose between them.
- design-audit: the package does not compute features, because users can do that with pandas and scikit-image.
- design-audit: the viewer is a single HTML page that contains the data, chosen over a local server or a notebook widget because it works offline, in scripts and in notebooks, and can be shared.
- design-audit: previews are 256 px (JPEG, or PNG for very small images), chosen over full-size images to keep the page small. The target is up to about 3,000 images.
- design-audit: objects are cropped on a black background and share the contrast of the whole image, so that they can be compared.
- design-audit: the built `viewer.html` is committed, and the release workflow rebuilds it.

**Viewer**

- design-audit: axes and previews show the original values; images without a value are hidden and counted.
- design-audit: images stay at their real position, even if they overlap, chosen over snapping them to a grid.
- design-audit: images grow with the square root of the zoom, chosen over slower growth because they must stay large enough to recognize.
- design-audit: scrolling down zooms in, as the maintainer prefers, although most maps do the opposite.
- design-audit: there is no "Reset view" button, because zooming out is quick.
- design-audit: colors show at most 6 groups plus "Other", and a column with few whole numbers is shown as groups, not as a scale.

**Website**

- design-audit: the website is a demo without folder upload, chosen over keeping the upload because it would be a second way to load data.
- design-audit: the demo page is made with `web/scripts/make-demo.py` and is not committed, to keep the photos out of the repository.
