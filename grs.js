/**
 * IEEE 754 Double-Precision (64-bit) Addition & Multiplication using the GRS Method.
 */

const QNAN = 0x7FF8000000000000n;
const BIT52 = 1n << 52n;
const BIT53 = 1n << 53n;
const BIT55 = 1n << 55n;
const BIT56 = 1n << 56n;
const BIT105 = 1n << 105n;

const _view = new DataView(new ArrayBuffer(8));
const toHex = (n, width = 16) => `0x${n.toString(16).toUpperCase().padStart(width, "0")}`;

function floatToBits(num) {
  _view.setFloat64(0, num, false);
  return _view.getBigUint64(0, false);
}

function bitsToFloat(bits) {
  _view.setBigUint64(0, bits, false);
  return _view.getFloat64(0, false);
}

/**
 * Parses a decimal or 64-bit IEEE hex string into a 64-bit BigInt.
 * @param {string|number} input
 * @param {"auto"|"dec"|"hex"} [format="auto"]
 */
export function parseOperand(input, format = "auto") {
  const s = String(input ?? "").trim().replace(/[\s_]/g, "");
  if (!s) throw new Error("Operand cannot be empty.");

  const lower = s.toLowerCase();
  const isHex =
    format === "hex" ||
    (format === "auto" && (lower.startsWith("0x") || /^[0-9a-f]{16}$/.test(lower)));

  if (isHex) {
    const clean = lower.startsWith("0x") ? lower.slice(2) : lower;
    if (!/^[0-9a-f]{1,16}$/.test(clean)) {
      throw new Error(`Invalid 64-bit IEEE hex input: "${input}"`);
    }
    return BigInt(`0x${clean}`);
  }

  if (lower === "nan" || lower === "+nan" || lower === "-nan") return QNAN;
  if (lower === "inf" || lower === "+inf" || lower === "infinity" || lower === "+infinity") {
    return 0x7FF0000000000000n;
  }
  if (lower === "-inf" || lower === "-infinity") return 0xFFF0000000000000n;

  const num = Number(s);
  if (Number.isNaN(num)) throw new Error(`Invalid decimal input: "${input}"`);
  return floatToBits(num);
}

function unpack(bits) {
  return {
    sign: Number((bits >> 63n) & 1n),
    exp: Number((bits >> 52n) & 0x7FFn),
    frac: bits & (BIT52 - 1n),
  };
}

function pack(sign, exp, frac) {
  return (BigInt(sign & 1) << 63n) | (BigInt(exp & 0x7FF) << 52n) | (frac & (BIT52 - 1n));
}

/** Formats 64-bit IEEE bits into spaced binary, hex, and decimal strings. */
export function formatOutput(bits) {
  const { sign, exp, frac } = unpack(bits);
  const binary = `${sign} ${exp.toString(2).padStart(11, "0")} ${frac.toString(2).padStart(52, "0")}`;

  let decimal;
  if (exp === 0x7FF) {
    decimal = frac !== 0n ? "NaN" : sign ? "-Infinity" : "+Infinity";
  } else if (exp === 0 && frac === 0n) {
    decimal = sign ? "-0.0" : "0.0";
  } else {
    decimal = String(bitsToFloat(bits));
  }

  return { binary, hex: toHex(bits, 16), decimal };
}

/** Right-shifts a BigInt while collapsing all dropped bits into the LSB (sticky bit). */
function shiftRightSticky(value, shift, maxWidth) {
  if (shift <= 0) return value;
  if (shift >= maxWidth) return value !== 0n ? 1n : 0n;
  const s = BigInt(shift);
  const dropped = value & ((1n << s) - 1n);
  return (value >> s) | (dropped !== 0n ? 1n : 0n);
}

/** Applies IEEE 754 round-to-nearest, ties-to-even using G, R, S bits. */
function roundTiesToEven(sig, g, r, s, expUnbiased, steps) {
  const lsb = Number(sig & 1n);
  const roundUp = g === 1 && (r === 1 || s === 1 || lsb === 1);
  steps.push(`  GRS: G=${g}, R=${r}, S=${s} | LSB=${lsb} -> Round Up: ${roundUp}`);

  if (roundUp) {
    sig += 1n;
    if (sig === BIT53) {
      sig >>= 1n;
      expUnbiased += 1;
      steps.push(`  Post-round overflow: shifted right 1, unbiased exp = ${expUnbiased}`);
    }
  }
  return { sig, expUnbiased };
}

/** Packs normalized significand and unbiased exponent, handling overflow and subnormals. */
function finalize(sign, sig, expUnbiased, steps) {
  if (expUnbiased > 1023) {
    steps.push("  Exponent > 1023: Overflow to Infinity.");
    return pack(sign, 0x7FF, 0n);
  }

  const isSubnormalOrZero = expUnbiased === -1022 && (sig & BIT52) === 0n;
  const expBiased = isSubnormalOrZero ? 0 : expUnbiased + 1023;
  const frac = sig & (BIT52 - 1n);
  const label = isSubnormalOrZero ? (frac === 0n ? "Zero" : "Subnormal") : "Normal";

  steps.push(`  Packed (${label}): S=${sign}, E=${expBiased} (${toHex(expBiased, 3)}), F=${toHex(frac, 13)}`);
  return pack(sign, expBiased, frac);
}

/** Adds two 64-bit IEEE 754 operands using the GRS method. */
export function addGRS(bitsA, bitsB) {
  const steps = ["=== IEEE 754 Double-Precision Addition (GRS) ==="];
  let a = unpack(bitsA);
  let b = unpack(bitsB);

  steps.push("Step 1: Unpack Operands");
  steps.push(`  A: S=${a.sign}, E=${a.exp} (${toHex(a.exp, 3)}), F=${toHex(a.frac, 13)}`);
  steps.push(`  B: S=${b.sign}, E=${b.exp} (${toHex(b.exp, 3)}), F=${toHex(b.frac, 13)}`);

  // Special cases: NaN, Infinity, Zero
  if ((a.exp === 0x7FF && a.frac !== 0n) || (b.exp === 0x7FF && b.frac !== 0n)) {
    steps.push("Step 2: Special Case -> NaN input. Returning quiet NaN.");
    return { bits: QNAN, steps };
  }

  const aInf = a.exp === 0x7FF && a.frac === 0n;
  const bInf = b.exp === 0x7FF && b.frac === 0n;
  if (aInf && bInf) {
    if (a.sign !== b.sign) {
      steps.push("Step 2: Special Case -> (+Inf) + (-Inf) is indeterminate. Returning NaN.");
      return { bits: QNAN, steps };
    }
    steps.push("Step 2: Special Case -> Same-sign Infinity addition.");
    return { bits: bitsA, steps };
  }
  if (aInf || bInf) {
    steps.push(`Step 2: Special Case -> ${aInf ? "Operand A" : "Operand B"} is Infinity.`);
    return { bits: aInf ? bitsA : bitsB, steps };
  }

  let expA = a.exp === 0 ? -1022 : a.exp - 1023;
  let sigA = a.exp === 0 ? a.frac : BIT52 | a.frac;
  let expB = b.exp === 0 ? -1022 : b.exp - 1023;
  let sigB = b.exp === 0 ? b.frac : BIT52 | b.frac;

  if (sigA === 0n && sigB === 0n) {
    const sign = a.sign === 1 && b.sign === 1 ? 1 : 0;
    steps.push(`Step 2: Special Case -> Both operands are zero. Result sign = ${sign}.`);
    return { bits: pack(sign, 0, 0n), steps };
  }
  if (sigA === 0n || sigB === 0n) {
    steps.push(`Step 2: Special Case -> ${sigA === 0n ? "Operand A" : "Operand B"} is zero.`);
    return { bits: sigA === 0n ? bitsB : bitsA, steps };
  }

  // Order magnitudes so |A| >= |B|
  if (expA < expB || (expA === expB && sigA < sigB)) {
    [a, b] = [b, a];
    [expA, expB] = [expB, expA];
    [sigA, sigB] = [sigB, sigA];
    steps.push("Step 2: Swapped operands so |A| >= |B|.");
  } else {
    steps.push("Step 2: Operand magnitudes ordered (|A| >= |B|).");
  }

  // Align smaller exponent into 56-bit extended significand ([53-bit sig | G | R | S])
  const diff = expA - expB;
  const extA = sigA << 3n;
  const extB = shiftRightSticky(sigB << 3n, diff, 56);
  steps.push(`Step 3: Align Exponents (shift B right by ${diff}, target exp = ${expA})`);
  steps.push(
    `  Aligned B sig: ${toHex(extB >> 3n, 14)} | G=${(extB >> 2n) & 1n}, R=${(extB >> 1n) & 1n}, S=${extB & 1n}`
  );

  // Add or subtract significands
  let expRes = expA;
  let extRes;
  if (a.sign === b.sign) {
    extRes = extA + extB;
    steps.push(`Step 4: Same signs (${a.sign}) -> Sum = ${toHex(extRes, 15)}`);
  } else {
    extRes = extA - extB;
    steps.push(`Step 4: Opposite signs -> Difference = ${toHex(extRes, 15)}`);
    if (extRes === 0n) {
      steps.push("Step 5: Exact cancellation to +0.0.");
      return { bits: pack(0, 0, 0n), steps };
    }
  }

  // Normalize so leading 1 sits at bit 55
  steps.push("Step 5: Normalize");
  if (extRes & BIT56) {
    extRes = (extRes >> 1n) | (extRes & 1n);
    expRes += 1;
    steps.push(`  Carry overflow: shifted right 1, unbiased exp = ${expRes}`);
  } else {
    let shifts = 0;
    while ((extRes & BIT55) === 0n && expRes > -1022) {
      extRes <<= 1n;
      expRes -= 1;
      shifts++;
    }
    steps.push(shifts > 0 ? `  Cancellation: shifted left ${shifts}, unbiased exp = ${expRes}` : "  Already normalized.");
  }

  // Extract GRS and round
  steps.push("Step 6: Round (Ties-to-Even)");
  const g = Number((extRes >> 2n) & 1n);
  const r = Number((extRes >> 1n) & 1n);
  const s = Number(extRes & 1n);
  const rounded = roundTiesToEven(extRes >> 3n, g, r, s, expRes, steps);

  steps.push("Step 7: Final Packing");
  return { bits: finalize(a.sign, rounded.sig, rounded.expUnbiased, steps), steps };
}

/** Multiplies two 64-bit IEEE 754 operands using the GRS method. */
export function mulGRS(bitsA, bitsB) {
  const steps = ["=== IEEE 754 Double-Precision Multiplication (GRS) ==="];
  const a = unpack(bitsA);
  const b = unpack(bitsB);
  const signRes = a.sign ^ b.sign;

  steps.push("Step 1: Unpack Operands & Compute Sign");
  steps.push(`  A: S=${a.sign}, E=${a.exp} (${toHex(a.exp, 3)}), F=${toHex(a.frac, 13)}`);
  steps.push(`  B: S=${b.sign}, E=${b.exp} (${toHex(b.exp, 3)}), F=${toHex(b.frac, 13)}`);
  steps.push(`  Result Sign: ${a.sign} XOR ${b.sign} = ${signRes}`);

  // Special cases: NaN, Infinity, Zero
  if ((a.exp === 0x7FF && a.frac !== 0n) || (b.exp === 0x7FF && b.frac !== 0n)) {
    steps.push("Step 2: Special Case -> NaN input. Returning quiet NaN.");
    return { bits: QNAN, steps };
  }

  const aInf = a.exp === 0x7FF && a.frac === 0n;
  const bInf = b.exp === 0x7FF && b.frac === 0n;
  const aZero = a.exp === 0 && a.frac === 0n;
  const bZero = b.exp === 0 && b.frac === 0n;

  if ((aInf && bZero) || (bInf && aZero)) {
    steps.push("Step 2: Special Case -> Infinity * Zero is indeterminate. Returning NaN.");
    return { bits: QNAN, steps };
  }
  if (aInf || bInf) {
    steps.push(`Step 2: Special Case -> Infinity multiplication. Returning ${signRes ? "-Infinity" : "+Infinity"}.`);
    return { bits: pack(signRes, 0x7FF, 0n), steps };
  }
  if (aZero || bZero) {
    steps.push(`Step 2: Special Case -> Zero multiplication. Returning ${signRes ? "-0.0" : "+0.0"}.`);
    return { bits: pack(signRes, 0, 0n), steps };
  }

  // Normalize subnormal operands so leading 1 sits at bit 52
  const normalizeInput = ({ exp, frac }) => {
    if (exp !== 0) return { exp: exp - 1023, sig: BIT52 | frac };
    let e = -1022;
    let sig = frac;
    while ((sig & BIT52) === 0n) {
      sig <<= 1n;
      e -= 1;
    }
    return { exp: e, sig };
  };

  const normA = normalizeInput(a);
  const normB = normalizeInput(b);

  // Add exponents & multiply 53-bit significands -> 106-bit product
  let expRes = normA.exp + normB.exp;
  let prod = normA.sig * normB.sig;
  steps.push(`Step 2: Add Unbiased Exponents -> (${normA.exp}) + (${normB.exp}) = ${expRes}`);
  steps.push(`Step 3: Multiply Significands -> ${toHex(normA.sig, 14)} * ${toHex(normB.sig, 14)} = ${toHex(prod, 27)}`);

  // Normalize product so leading 1 sits at bit 104
  steps.push("Step 4: Normalize Product");
  if (prod & BIT105) {
    prod = (prod >> 1n) | (prod & 1n);
    expRes += 1;
    steps.push(`  Product >= 2.0 (bit 105 = 1): shifted right 1, unbiased exp = ${expRes}`);
  } else {
    steps.push("  Product in [1.0, 2.0): no shift required.");
  }

  // Handle subnormal underflow before extracting GRS
  if (expRes < -1022) {
    const subShift = -1022 - expRes;
    prod = shiftRightSticky(prod, subShift, 105);
    expRes = -1022;
    steps.push(`  Subnormal underflow: shifted right ${subShift}, unbiased exp = -1022`);
  }

  // Extract 53-bit significand + G (bit 51), R (bit 50), S (bits 49..0)
  steps.push("Step 5: Extract GRS & Round (Ties-to-Even)");
  const sig = prod >> 52n;
  const g = Number((prod >> 51n) & 1n);
  const r = Number((prod >> 50n) & 1n);
  const s = (prod & ((1n << 50n) - 1n)) !== 0n ? 1 : 0;
  const rounded = roundTiesToEven(sig, g, r, s, expRes, steps);

  steps.push("Step 6: Final Packing");
  return { bits: finalize(signRes, rounded.sig, rounded.expUnbiased, steps), steps };
}

/**
 * Runs addition or multiplication and returns formatted outputs + trace steps.
 */
export function runOperation(op1, op2, operation, fmt1 = "auto", fmt2 = "auto") {
  const bitsA = parseOperand(op1, fmt1);
  const bitsB = parseOperand(op2, fmt2);
  const op = String(operation).trim().toLowerCase();

  let result;
  if (op === "add" || op === "addition" || op === "+") {
    result = addGRS(bitsA, bitsB);
  } else if (op === "mul" || op === "multiplication" || op === "*") {
    result = mulGRS(bitsA, bitsB);
  } else {
    throw new Error("Operation must be 'addition' or 'multiplication'.");
  }

  return {
    ...formatOutput(result.bits),
    steps: result.steps,
  };
}