import { formatValue, makeScale, makeTicks, toNumbers } from "./scale";

const labels = (low, high) => makeTicks(low, high).map(({ label }) => label);

test("toNumbers keeps numbers and marks missing and infinite values", () => {
  expect(toNumbers([1, null, "inf", "-inf", 2.5])).toEqual([1, null, null, null, 2.5]);
  expect(toNumbers(["1e+20", 3])).toEqual([1e20, 3]); // PapaParse leaves large numbers as text
});

test("toNumbers refuses columns that cannot be placed on an axis", () => {
  expect(toNumbers(["a", "b"])).toBeNull();
  expect(toNumbers([1, "b"])).toBeNull();
  expect(toNumbers([true, false])).toBeNull();
  expect(toNumbers([null, null])).toBeNull();
});

test("makeScale places the lowest value at 10% and the highest at 90%", () => {
  const { toPosition, toValue } = makeScale([100, null, 900, 200]);
  expect(toPosition(100)).toBeCloseTo(0.1);
  expect(toPosition(200)).toBeCloseTo(0.2);
  expect(toPosition(900)).toBeCloseTo(0.9);
  expect(toValue(0.2)).toBeCloseTo(200);
});

test("makeScale accepts a feature with a single value", () => {
  expect(makeScale([5, 5]).toPosition(5)).toBeCloseTo(0.1);
});

test("makeTicks returns round values within the range", () => {
  expect(labels(0, 1000)).toEqual(["0", "200", "400", "600", "800", "1000"]);
  expect(labels(-0.12, 0.27)).toEqual(["-0.1", "0", "0.1", "0.2"]);
  expect(labels(0.301, 0.309)).toEqual(["0.302", "0.304", "0.306", "0.308"]);
  expect(labels(1e6, 5e6)).toEqual(["1e+6", "2e+6", "3e+6", "4e+6", "5e+6"]);
  expect(labels(0, 4e-6)).toEqual(["0", "1e-6", "2e-6", "3e-6", "4e-6"]);
});

test("formatValue rounds decimals, but never whole digits", () => {
  const values = [912, 74.3, 0.1 + 0.2, 549.3564912, 1234567.891, -1.23456789e-7, 0, "cat", null];
  expect(values.map(formatValue)).toEqual([
    "912",
    "74.3",
    "0.3",
    "549.356",
    "1234568",
    "-1.23457e-7",
    "0",
    "cat",
    "no value",
  ]);
});
