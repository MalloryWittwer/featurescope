import "./tooltip.css";
import { Component, createRef } from "react";
import { placePreview } from "../placement";

const ARROW_SHAPES = {
  top: (tip) => `polygon(0 0, 100% 0, ${tip}px 100%)`,
  bottom: (tip) => `polygon(0 100%, 100% 100%, ${tip}px 0)`,
  right: (tip) => `polygon(100% 0, 100% 100%, 0 ${tip}px)`,
  left: (tip) => `polygon(0 0, 0 100%, 100% ${tip}px)`,
};

class Tooltip extends Component {
  tooltip = createRef();
  arrow = createRef();

  // The height depends on the content, so place the tooltip once it is rendered
  componentDidUpdate = () => {
    const { point, pointSize } = this.props;
    if (!point) return;

    const tooltip = this.tooltip.current;
    const { side, left, top, arrow } = placePreview({
      x: point.x,
      y: point.y,
      imageSize: pointSize,
      width: tooltip.offsetWidth,
      height: tooltip.offsetHeight,
      canvasWidth: tooltip.parentElement.clientWidth,
      canvasHeight: tooltip.parentElement.clientHeight,
    });
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    this.arrow.current.className = `arrow-${side}`;
    this.arrow.current.style.clipPath = ARROW_SHAPES[side](arrow);
  };

  render() {
    const { imageURL, fileName, values } = this.props;
    return (
      <div className="tooltip invisible" id="tooltip" ref={this.tooltip}>
        <img src={imageURL ?? undefined} alt="tooltip" />
        <div className="tooltip-info">
          <div className="tooltip-file">{fileName}</div>
          {values.map(({ name, value }) => (
            <div key={name} className="tooltip-value">
              <span>{name}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>
        <div id="triangle" ref={this.arrow}></div>
      </div>
    );
  }
}

export default Tooltip;
