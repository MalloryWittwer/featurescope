import { Component } from "react";
import Canvas from "./components/Canvas";
import Dropdown from "./components/Dropdown";
import ImageSizeSlider from "./components/ImageSizeSlider";
import Legend from "./components/Legend";
import { makeColoring } from "./colors";
import { makeDataSet } from "./dataset";
import { makeScale, makeTicks } from "./scale";
import { changeZoom, DEFAULT_IMAGE_SIZE, getPointSize } from "./zoom";

// Keep the requested features, and fill in the others with the first features of
// the dataset, so that a plot is visible right after loading.
const selectFeatures = (selected, featureOptions) => {
  const available = featureOptions.map((option) => option.value);
  const kept = selected.map((feature) => (available.includes(feature) ? feature : null));
  // Labels identify objects, so they are only plotted if the user selects them
  const unused = available.filter((feature) => feature !== "label" && !kept.includes(feature));
  return kept.map((feature) => feature ?? unused.shift() ?? null);
};

const getMissingPlotMessage = (featureOptions) => {
  if (featureOptions.length === 0) {
    return "No numeric feature found. Two are needed for a plot.";
  }
  if (featureOptions.length === 1) {
    return `Only one numeric feature found (${featureOptions[0].label}). Two are needed for a plot.`;
  }
  return "Select a feature for X and Y to see the plot.";
};

const NO_DATA_MESSAGE = "No data to show. In Python, use featurescope.view() to open your images.";

const NO_COLOR = "";

class App extends Component {
  constructor(props) {
    super(props);
    this.state = {
      zoomRel: 1.0,
      imageSize: DEFAULT_IMAGE_SIZE, // In pixels, before zooming in
      canvasSizeX: null,
      canvasSizeY: null,
      originX: 0,
      originY: 0,
      featureX: null,
      featureY: null,
      featureOptions: [],
      colorColumn: NO_COLOR,
      colorOptions: [],
      coloring: null,
      originalDataSet: null,
      displayDataSet: null,
      nHidden: 0,
      ticksX: [],
      ticksY: [],
      images: null,
      xyClick01: [],
    };
  }

  loadDataSet = ({ images, columns, selection }) => {
    const { originalDataSet, featureOptions, colorOptions } = makeDataSet(columns);
    const [featureX, featureY] = selectFeatures([selection.x, selection.y], featureOptions);
    const colorColumn = colorOptions.some((option) => option.value === selection.color)
      ? selection.color
      : NO_COLOR;
    this.setState({
      images,
      originalDataSet,
      featureOptions,
      featureX,
      featureY,
      colorOptions,
      colorColumn,
      coloring: colorColumn ? makeColoring(originalDataSet[colorColumn]) : null,
    }, this.updateDataDisplay);
  }

  setFeatureX = (featureX) => {
    this.setState({ featureX }, this.updateDataDisplay);
  };

  setFeatureY = (featureY) => {
    this.setState({ featureY }, this.updateDataDisplay);
  };

  setColorColumn = (colorColumn) => {
    this.setState(
      ({ originalDataSet }) => ({
        colorColumn,
        coloring: colorColumn ? makeColoring(originalDataSet[colorColumn]) : null,
      }),
      this.updateDataDisplay
    );
  };

  originToDisplay = (originalPosX, originalPosY) => {
    const { zoomRel, originX, originY, canvasSizeX, canvasSizeY } = this.state;
    const displayArr = [
      ((originalPosX + originX) * canvasSizeX - canvasSizeX / 2) * zoomRel + canvasSizeX / 2,
      (((1-originalPosY) + originY) * canvasSizeY - canvasSizeY / 2) * zoomRel + canvasSizeY / 2
    ];
    return displayArr;
  }

  displayToOrigin = (displayPosX, displayPosY) => {
    const { zoomRel, canvasSizeX, canvasSizeY } = this.state;
    const originXYArr = [
      ((displayPosX - canvasSizeX / 2) / zoomRel + canvasSizeX / 2) / canvasSizeX,
      ((displayPosY - canvasSizeY / 2) / zoomRel + canvasSizeY / 2) / canvasSizeY,
    ];
    return originXYArr;
  }

  updateDataDisplay = () => {
    const {
      images,
      originalDataSet,
      featureX,
      featureY,
      colorColumn,
      coloring,
    } = this.state;

    if (!originalDataSet || !featureX || !featureY) {
      return;
    }

    const originalXPos = originalDataSet[featureX];
    const originalYPos = originalDataSet[featureY];

    if (!Array.isArray(originalXPos) || !Array.isArray(originalYPos)) {
      return;
    }

    const scaleX = makeScale(originalXPos);
    const scaleY = makeScale(originalYPos);

    const displayDataSet = [];
    const len = Math.min(originalXPos.length, originalYPos.length);

    for (let idx = 0; idx < len; idx++) {
      // Images without a value have no position
      if (originalXPos[idx] === null || originalYPos[idx] === null) continue;

      const [displayXPos, displayYPos] = this.originToDisplay(
        scaleX.toPosition(originalXPos[idx]),
        scaleY.toPosition(originalYPos[idx])
      );
      const color = coloring?.getColor(originalDataSet[colorColumn][idx]);
      displayDataSet.push({
        id: idx,
        x: displayXPos,
        y: displayYPos,
        thumbnail: images.thumbnails[idx],
        color,
      });
    }

    this.setState({
      displayDataSet,
      nHidden: len - displayDataSet.length,
      ...(displayDataSet.length > 0 ? this.getTicks(scaleX, scaleY) : { ticksX: [], ticksY: [] }),
    });
  };

  // Axis values in the visible part of the plot, with their display positions
  getTicks = (scaleX, scaleY) => {
    const { originX, originY, canvasSizeX, canvasSizeY } = this.state;
    const [left, top] = this.displayToOrigin(0, 0);
    const [right, bottom] = this.displayToOrigin(canvasSizeX, canvasSizeY);

    const ticksX = makeTicks(scaleX.toValue(left - originX), scaleX.toValue(right - originX));
    const ticksY = makeTicks(
      scaleY.toValue(1 - (bottom - originY)),
      scaleY.toValue(1 - (top - originY))
    );
    return {
      ticksX: ticksX.map(({ value, label }) => ({
        label,
        position: this.originToDisplay(scaleX.toPosition(value), 0)[0],
      })),
      ticksY: ticksY.map(({ value, label }) => ({
        label,
        position: this.originToDisplay(0, scaleY.toPosition(value))[1],
      })),
    };
  };

  resetDisplayBounds = () => {
    const { originX, originY, canvasSizeX, canvasSizeY } = this.state;

    const [canvasLimitX0, canvasLimitY0] = this.displayToOrigin(0, 0);
    const [canvasLimitX1, canvasLimitY1] = this.displayToOrigin(canvasSizeX, canvasSizeY);
    const clX0 = canvasLimitX0 - originX;
    const clY0 = canvasLimitY0 - originY;
    const clX1 = canvasLimitX1 - originX;
    const clY1 = canvasLimitY1 - originY;

    let noX = originX;
    let noY = originY;
    if (clX0 <= 0) {
      noX = canvasLimitX0;
    }
    if (clY0 <= 0) {
      noY = canvasLimitY0;
    }
    if (clX1 > 1) {
      noX = canvasLimitX1 - 1;
    }
    if (clY1 > 1) {
      noY = canvasLimitY1 - 1;
    }
    this.setState({ originX: noX, originY: noY }, this.updateDataDisplay)
  };

  onMouseWheel = (e) => {
    e.preventDefault(); // In a notebook, zoom without scrolling the page
    const { originX, originY } = this.state;
    const { left, top } = e.currentTarget.getBoundingClientRect();
    const pointer = [e.clientX - left, e.clientY - top];
    const [oldX, oldY] = this.displayToOrigin(...pointer);

    this.setState({ zoomRel: changeZoom(this.state.zoomRel, e.deltaY) }, () => {
      // Move the plot so that the same place stays under the pointer
      const [newX, newY] = this.displayToOrigin(...pointer);
      this.setState(
        { originX: originX + newX - oldX, originY: originY + newY - oldY },
        this.resetDisplayBounds
      );
    });
  };

  setImageSize = (imageSize) => {
    this.setState({ imageSize });
  };

  onPanView = (e) => {
    const { moving, xyClick01, originX, originY } = this.state;
    if (moving) {
      const micro = document.getElementById("tooltip");
      if (micro != null) {
        micro.classList.add("invisible");
      }
      const xyClickNew01 = this.displayToOrigin(e.clientX, e.clientY);
      const [X1, Y1] = xyClickNew01;
      const [X0, Y0] = xyClick01;

      const newOriginX = originX + (X1 - X0);
      const newOriginY = originY + (Y1 - Y0);

      this.setState({ originX: newOriginX, originY: newOriginY, xyClick01: xyClickNew01 }, this.resetDisplayBounds);
    }
  };

  onPointerDown = (e) => {
    document.getElementById("canvas").style.cursor = "grabbing";
    const xyClickNew01 = this.displayToOrigin(e.clientX, e.clientY);
    this.setState({ moving: true, xyClick01: xyClickNew01 });
    // The button may be released outside the canvas
    window.addEventListener("pointerup", this.onPointerUp, { once: true });
  };

  onPointerUp = (e) => {
    e.preventDefault();
    document.getElementById("canvas").style.cursor = "grab";
    this.setState({ moving: false });
  };

  onCanvasResize = () => {
    const canvas = document.getElementById("canvas");
    const rect = canvas.getBoundingClientRect();
    const canvasSizeX = rect.width;
    const canvasSizeY = rect.height;
    this.setState({ canvasSizeX, canvasSizeY }, this.updateDataDisplay);
  };

  setupEventListeners = () => {
    window.addEventListener("resize", this.onCanvasResize);

    document
      .getElementById("canvas")
      .addEventListener("wheel", this.onMouseWheel, { passive: false });

    document
      .getElementById("canvas")
      .addEventListener("pointerdown", this.onPointerDown);

    document
      .getElementById("canvas")
      .addEventListener("pointermove", this.onPanView);
  };

  componentDidMount = () => {
    this.onCanvasResize();
    this.setupEventListeners();

    const { embeddedData } = this.props;
    if (embeddedData) this.loadDataSet(embeddedData);
  };

  render = () => {
    const {
      zoomRel,
      imageSize,
      displayDataSet,
      originalDataSet,
      featureOptions,
      images,
      featureX,
      featureY,
      nHidden,
      ticksX,
      ticksY,
      colorColumn,
      colorOptions,
      coloring,
    } = this.state;

    return (
      <div className="App">
        <Canvas
          pointSize={getPointSize(imageSize, zoomRel)}
          displayDataSet={displayDataSet}
          originalDataSet={originalDataSet}
          images={images}
          featureX={featureX}
          featureY={featureY}
          colorColumn={colorColumn}
          nHidden={nHidden}
          ticksX={ticksX}
          ticksY={ticksY}
          missingPlotMessage={originalDataSet ? getMissingPlotMessage(featureOptions) : NO_DATA_MESSAGE}
        />
        <div className="side-pannel">
          <div className="dropdown-wrapper">
            <Dropdown
              label={"Feature 1 (X)"}
              options={featureOptions}
              value={featureX}
              actionFnct={this.setFeatureX}
            />
            <Dropdown
              label={"Feature 2 (Y)"}
              options={featureOptions}
              value={featureY}
              actionFnct={this.setFeatureY}
            />
            <Dropdown
              label={"Color"}
              options={[{ value: NO_COLOR, label: "None" }, ...colorOptions]}
              value={colorColumn}
              actionFnct={this.setColorColumn}
            />
            {coloring && <Legend coloring={coloring} />}
            <ImageSizeSlider imageSize={imageSize} setImageSize={this.setImageSize} />
          </div>
        </div>
      </div>
    );
  };
}

export default App;