// Values are displayed between 10% and 90% of the canvas width or height.
const MARGIN = 0.1;

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const INFINITE = /^[-+]?inf$/i; // How Pandas writes infinite values

const isNumeric = (value) =>
  typeof value === "number" || NUMBER.test(value) || INFINITE.test(value);

// Convert the values of a CSV column to numbers, or return null if it isn't a numeric column.
// Missing and infinite values become null, because they have no position on an axis.
export const toNumbers = (values) => {
  if (!values.every((value) => value === null || isNumeric(value))) return null;
  const numbers = values.map((value) =>
    value !== null && Number.isFinite(Number(value)) ? Number(value) : null
  );
  return numbers.some((value) => value !== null) ? numbers : null;
};

// Functions to convert the values of a feature to relative positions on the canvas, and back.
export const makeScale = (values) => {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (value === null) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const range = max - min || 1; // to avoid division by zero
  return {
    min,
    max,
    toPosition: (value) => ((value - min) / range) * (1 - 2 * MARGIN) + MARGIN,
    toValue: (position) => ((position - MARGIN) / (1 - 2 * MARGIN)) * range + min,
  };
};

const formatTick = (value, step) => {
  if (value === 0) return "0";
  const stepExponent = Math.floor(Math.log10(step) + 1e-9);
  const valueExponent = Math.floor(Math.log10(Math.abs(value)) + 1e-9);
  if (valueExponent >= 6 || stepExponent < -4) {
    return value.toExponential(Math.min(15, Math.max(0, valueExponent - stepExponent)));
  }
  return value.toFixed(Math.max(0, -stepExponent));
};

// About five round values (multiples of 1, 2 or 5 times a power of 10) between low and high.
export const makeTicks = (low, high) => {
  const roughStep = (high - low) / 5;
  const power = 10 ** Math.floor(Math.log10(roughStep));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= roughStep * 0.65);
  const first = Math.ceil(low / step);
  const count = Math.floor(high / step) - first + 1;
  return Array.from({ length: count }, (_, i) => {
    const value = (first + i) * step;
    return { value, label: formatTick(value, step) };
  });
};

// Show whole numbers in full, and other numbers with at least 6 significant digits.
export const formatValue = (value) => {
  if (value === null) return "no value";
  if (typeof value !== "number" || Number.isInteger(value)) return String(value);
  const integerDigits = Math.floor(Math.log10(Math.abs(value))) + 1;
  return String(Number(value.toPrecision(Math.min(15, Math.max(6, integerDigits)))));
};
