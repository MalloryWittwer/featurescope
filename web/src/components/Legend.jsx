import "./legend.css";
import { SCALE_COLORS } from "../colors";
import { formatValue } from "../scale";

const Legend = ({ coloring: { range, groups } }) => (
  <div className="legend">
    {range && (
      <div className="legend-scale">
        <span>{formatValue(range[0])}</span>
        <div
          className="legend-bar"
          style={{ backgroundImage: `linear-gradient(to right, ${SCALE_COLORS.join(", ")})` }}
        ></div>
        <span>{formatValue(range[1])}</span>
      </div>
    )}
    {groups.map(({ name, color }, i) => (
      <div key={i} className="legend-group" title={name}>
        <div className="legend-swatch" style={{ borderColor: color }}></div>
        <span>{name}</span>
      </div>
    ))}
  </div>
);

export default Legend;
