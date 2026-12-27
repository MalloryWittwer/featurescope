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

  setToolTipImage = (rowIdx) => {
    const url = this.props.images.getPreviewUrl(rowIdx);

    // Clean up previous blob URL to avoid leaks
    const prev = this.state.toolTipImageUrl;
    if (typeof prev === "string" && prev.startsWith("blob:")) {
      URL.revokeObjectURL(prev);
    }

    this.setState({ toolTipImageUrl: url, hoveredId: rowIdx });
  };

  // File name and original values of the hovered image
  getToolTipInfo = () => {
    const { images, originalDataSet, featureX, featureY, colorColumn } = this.props;
    const rowIdx = this.state.hoveredId;
    // No image was hovered yet, or a dataset with fewer images was loaded since
    if (rowIdx === null || rowIdx >= images.names.length) return { fileName: null, values: [] };

    const names = ["label", featureX, featureY, colorColumn].filter(
      (name, i, all) => name && originalDataSet[name] && all.indexOf(name) === i
    );
    return {
      fileName: images.names[rowIdx],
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
                  actionFnct={this.setToolTipImage}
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
            <span>{featureX}</span>→
          </div>
          <div className="axes axis-vertical">
            <span>{featureY}</span>→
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
