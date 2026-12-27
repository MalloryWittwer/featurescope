import "./dropdown.css";
import React, { Component } from "react";
import Select from "react-select";

const TEXT = "aliceblue";
const BACKGROUND = "#1e2127";
const BORDER = "#5c6470";
const HIGHLIGHT = "#434c56";

const customStyles = {
  control: (provided, state) => ({
    ...provided,
    minHeight: 34,
    background: BACKGROUND,
    borderColor: state.isFocused ? TEXT : BORDER,
    boxShadow: "none",
    cursor: "pointer",
    "&:hover": { borderColor: TEXT },
  }),
  singleValue: (provided) => ({ ...provided, color: TEXT }),
  input: (provided) => ({ ...provided, color: TEXT }),
  indicatorSeparator: () => ({ display: "none" }),
  dropdownIndicator: (provided) => ({
    ...provided,
    padding: 6,
    color: TEXT,
    "&:hover": { color: TEXT },
  }),
  menu: (provided) => ({
    ...provided,
    // As wide as the longest name, growing to the left
    right: 0,
    width: "max-content",
    minWidth: "100%",
    maxWidth: 320,
    marginTop: 4,
    background: BACKGROUND,
    border: `1px solid ${BORDER}`,
    boxShadow: "none",
  }),
  option: (provided, state) => ({
    ...provided,
    padding: "6px 10px",
    color: TEXT,
    background: state.isFocused ? HIGHLIGHT : "none",
    fontWeight: state.isSelected ? 600 : 400,
    cursor: "pointer",
    overflowWrap: "anywhere",
    "&:active": { background: HIGHLIGHT },
  }),
  menuPortal: (provided) => ({ ...provided, zIndex: 9999 }),
};

class Dropdown extends Component {
  handleUpdate = (option) => {
    this.props.actionFnct(option.value);
  };

  render() {
    const { options, value } = this.props;
    return (
      <div className="range-container">
        <label htmlFor="selector">{this.props.label}</label>
        <Select
          options={options}
          value={options.find((option) => option.value === value) ?? null}
          styles={customStyles}
          onChange={this.handleUpdate}
          id="selector"
          name="selector"
          // defaultValue={this.props.defaultValue}
          menuPortalTarget={document.body} 
        />
      </div>
    );
  }
}

export default Dropdown;
