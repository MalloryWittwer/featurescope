import '@fortawesome/fontawesome-free/css/all.min.css'
import "./canvas.css"
import { Component } from "react";
import Point from "./Point";
import Tooltip from "./Tooltip";
import { formatValue } from "../scale";

class Canvas extends Component {
  constructor(props) {
    super(props);
    this.state = {
      toolTipImageUrl: null,
      hoveredId: null,
    };
  }

  keyPressListener = (e) => {
    if (e.code === "ControlLeft") {
      document.getElementById("canvas").style.cursor = "crosshair";
    }
  };

  keyUpListener = (e) => {
    document.getElementById("canvas").style.cursor = "grab";
  };

  handleMouseEnter = (e) => {
    document.addEventListener("keydown", this.keyPressListener);
    document.addEventListener("keyup", this.keyUpListener);
  };

  handleMouseLeave = (e) => {
    document.removeEventListener("keydown", this.keyPressListener);
    document.removeEventListener("keyup", this.keyUpListener);
  };

  getRowIndexById = (id) => {
    const { originalDataSet } = this.props;
    const ids = originalDataSet?.id;
    if (!ids) return -1;
    // Ensure number comparison if ids are numbers
    return ids.findIndex((x) => Number(x) === Number(id));
  };

  setToolTipImageFromLocalFiles = async (imageID) => {
    if (imageID == null) return; // 0 is a valid ID

    // const { imageFileMap } = this.state;
    const { originalDataSet, imageFileMap } = this.props;

    if (!originalDataSet || !imageFileMap) return;

    const rowIdx = this.getRowIndexById(imageID);
    if (rowIdx < 0) {
      console.warn("Image ID not found in dataset:", imageID);
      return;
    }

    const imagePathFromCsv = originalDataSet.image_file?.[rowIdx];
    if (!imagePathFromCsv) return;

    // IMPORTANT: CSV path must match how you keyed files.
    // Best practice: store relative paths in CSV (e.g. "images/cat.png"), not absolute OS paths.
    const normalized = String(imagePathFromCsv).replaceAll("\\", "/");

    const file =
      imageFileMap.get(normalized) ||
      imageFileMap.get(normalized.split("/").pop()); // basename fallback

    if (!file) {
      console.warn("No matching uploaded file for path:", normalized);
    }

    // Most browsers cannot display TIFF files, so show the thumbnail instead (also if there is no file)
    const url = !file || /\.tiff?$/i.test(file.name)
      ? `data:image/png;base64,${originalDataSet.thumbnail?.[rowIdx]}`
      : URL.createObjectURL(file);

    // Clean up previous blob URL to avoid leaks
    const prev = this.state.toolTipImageUrl;
    if (typeof prev === "string" && prev.startsWith("blob:")) {
      URL.revokeObjectURL(prev);
    }

    this.setState({ toolTipImageUrl: url, hoveredId: imageID });
  };

  // File name and original values of the hovered image
  getToolTipInfo = () => {
    const { originalDataSet, featureX, featureY, colorColumn } = this.props;
    const rowIdx = this.getRowIndexById(this.state.hoveredId);
    if (rowIdx < 0) return { fileName: null, values: [] };

    const names = ["label", featureX, featureY, colorColumn].filter(
      (name, i, all) => name && originalDataSet[name] && all.indexOf(name) === i
    );
    return {
      fileName: String(originalDataSet.image_file?.[rowIdx]).split(/[\\/]/).pop(),
      values: names.map((name) => ({ name, value: formatValue(originalDataSet[name][rowIdx]) })),
    };
  };

  render() {
    const { pointSize, displayDataSet, featureX, featureY, nHidden, ticksX, ticksY } = this.props;
    const { toolTipImageUrl, hoveredId } = this.state;
    if (displayDataSet) {
      const { fileName, values } = this.getToolTipInfo();
      return (
        <div
          id="canvas"
          onMouseEnter={this.handleMouseEnter}
          onMouseLeave={this.handleMouseLeave}
        >
          <div className="no-overflow">
            {displayDataSet.map((pointData) => {
              const { id, x, y, thumbnail, color } = pointData;
              return (
                <Point
                  actionFnct={this.setToolTipImageFromLocalFiles}
                  key={id}
                  xPos={x}
                  yPos={y}
                  size={pointSize}
                  id={id}
                  thumbnail={thumbnail}
                  color={color}
                />
              );
            })}
          </div>
          {ticksX.map(({ label, position }) => (
            <div key={label} className="tick tick-horizontal" style={{ left: `${position}px` }}>
              {label}
            </div>
          ))}
          {ticksY.map(({ label, position }) => (
            <div key={label} className="tick tick-vertical" style={{ top: `${position}px` }}>
              {label}
            </div>
          ))}
          {nHidden > 0 && (
            <div className="hidden-note">
              {nHidden} {nHidden === 1 ? "image" : "images"} not shown (no value)
            </div>
          )}
          <div className="axes axis-horizontal">
            <span>{featureX}</span><i class="fa-solid fa-right-long"></i>
          </div>
          <div className="axes axis-vertical">
            <span>{featureY}</span><i class="fa-solid fa-right-long"></i>
          </div>
          <Tooltip
            imageURL={toolTipImageUrl}
            fileName={fileName}
            values={values}
            point={displayDataSet.find(({ id }) => id === hoveredId)}
            pointSize={pointSize}
          />
        </div>
      );
    } else {
      const { missingPlotMessage } = this.props;
      return (
        <div id="canvas">
          {missingPlotMessage && <p className="canvas-message">{missingPlotMessage}</p>}
        </div>
      );
    }
  }
}

export default Canvas;
