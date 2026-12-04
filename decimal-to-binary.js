const CANONICAL_NAN = 0x7FF8000000000000n;
const FRACTION_MASK = (1n << 52n) - 1n;
const view = new DataView(new ArrayBuffer(8));

function parseDecimal(input) {
  if (typeof input === "number") return input;

  const value = String(input ?? "").trim();
  if (!value) throw new Error("Decimal input cannot be empty.");

  const lower = value.toLowerCase();
  if (lower === "nan" || lower === "+nan" || lower === "-nan") return NaN;
  if (lower === "infinity" || lower === "+infinity" || lower === "inf" || lower === "+inf") return Infinity;
  if (lower === "-infinity" || lower === "-inf") return -Infinity;

  if (!/^[+-]?(?:(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)$/i.test(value)) {
    throw new Error(`Invalid decimal input: "${input}"`);
  }

  return Number(value);
}

function numberToBits(value) {
  if (Number.isNaN(value)) return CANONICAL_NAN;
  view.setFloat64(0, value, false);
  return view.getBigUint64(0, false);
}

/**
 * Converts a decimal input to its IEEE 754 binary64 representation.
 * @param {string|number} input Decimal value, including NaN and Infinity.
 * @returns {{ binary: string, hex: string }}
 */
export function convertDecimalToBinary(input) {
  const value = parseDecimal(input);
  const bits = numberToBits(value);
  const sign = Number((bits >> 63n) & 1n);
  const exponent = Number((bits >> 52n) & 0x7FFn);
  const fraction = bits & FRACTION_MASK;

  return {
    binary: `${sign} ${exponent.toString(2).padStart(11, "0")} ${fraction.toString(2).padStart(52, "0")}`,
    hex: `0x${bits.toString(16).toUpperCase().padStart(16, "0")}`,
  };
}
