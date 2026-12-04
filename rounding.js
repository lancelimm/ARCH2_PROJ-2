const FRACTION_BITS = 52;
const MAX_INPUT_EXP = 5000;
const BIT52 = 1n << 52n;
const QNAN = 0x7FF8000000000000n;
const POS_INF = 0x7FF0000000000000n;

const _view = new DataView(new ArrayBuffer(8));
const bitLength = (n) => (n === 0n ? 0 : n.toString(2).length);
const shift = (n, by) => (by >= 0 ? n << BigInt(by) : n >> BigInt(-by));

function bitsToFloat(bits)
{
    _view.setBigUint64(0, bits, false);
    return _view.getFloat64(0, false);

}
/*
    Reads a decimal or binary string and returns it as an exact fraction num / den.
    Decimal: 12.375, -0.1, 6.02e23    Binary: 0b1.0101 or 1.0101b
    Example: "1.25" -> num = 125n, den = 100n
             "1.01b" -> num = 101 (binary) = 5n, den = 2^2 = 4n
*/
export function parseNumber(input, format = "auto")
{
    // input ?? "" means "use input, but if it is null/undefined use an empty string".
    // The regex /[\s_]/g removes all spaces and underscores, so "1.0110 1010" is allowed.
    const s = String(input ?? "").trim().replace(/[\s_]/g, "")
    if (!s) throw new Error("Number cannot be empty");

    const lower = s.toLowerCase();
    const negative = lower.startsWith("-");
    if (/^[+-]?nan$/.test(lower)) return { special: "NaN", negative: false};
    // Regex guide: ^ = start, $ = end, [+-]? = optional sign, (inity)? = optional "inity"
    if (/^[+-]?inf(inity)?$/.test(lower)) return { special: "Infinity", negative};

    let body = lower.replace(/^[+-]/, "");
    // Binary if the user picked "bin", or if "auto" and the number is marked with 0b... or ...b
    const isBinary = format === "bin" || (format === "auto" && (body.startsWith("0b") || body.endsWith("b")));

    if (isBinary)
    {
        body = body.replace(/^0b/, "").replace(/b$/, "");
        // ([01]*) = whole part, (?:\.([01]*))? = optional "." and fraction part
        // match[1] = whole part, match[2] = fraction part (undefined if there is no ".")
        const match = /^([01]*)(?:\.([01]*))?$/.exec(body);
        if (!match || !(match[1] || match[2])) throw new Error(`Invalid binary input: "${input}"`);
        const frac = match[2] || "";
        return {
            negative,
            base: 2,
            num: BigInt(`0b${match[1] + frac || "0"}`),
            den: 1n << BigInt(frac.length),
        };
    }

    // Same idea for decimal, plus an optional exponent: (?:e([+-]?\d+))? matches "e-3", "e23", ...
    const match = /^(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/.exec(body);
    if (!match || !(match[1] || match[2])) throw new Error(`Invalid decimal input: "${input}"`);
    const frac = match[2] || "";
    const exp = Number(match[3] || 0);
    if (Math.abs(exp) > MAX_INPUT_EXP) throw new Error(`Exponent must be between -${MAX_INPUT_EXP} and ${MAX_INPUT_EXP}.`);

    let num = BigInt(match[1] + frac || "0");
    let den = 10n ** BigInt(frac.length);
    if (exp >= 0) num *= 10n ** BigInt(exp);
    else den *= 10n ** BigInt(-exp);
    return { negative, base: 10, num, den };

}

/* 
   Formats 64-bit IEEE bits into spaced binary and decimal strings. 
   Layout of a double: [1 sign bit] [11 exponent bits] [52 fraction bits] 
*/

export function formatOutput(bits)
{
    // ">>" shifts the wanted field down to the right end, "&" keeps only that field's bits.
    // & 1n keeps 1 bit, & 0x7FFn keeps 11 bits (0x7FF = 11111111111 in binary).
    const sign = Number ((bits >> 63n) & 1n);
    const exp = Number((bits >> 52n) & 0x7FFn);
    const frac = bits & (BIT52 - 1n);

     // padStart adds leading zeros so the exponent is always 11 bits and the fraction 52 bits
    const binary = `${sign} ${exp.toString(2).padStart(11, "0")} ${frac.toString(2).padStart(52, "0")}`;

    let decimal;
    if (exp === 0x7FF) decimal = frac !== 0n ? "NaN" : sign ? "-Infinity" : "+Infinity";
    else if (exp === 0 && frac === 0n) decimal = sign ? "-0.0" : "0.0";
    else decimal = String(bitsToFloat(bits));

    return {binary, decimal};

}

/* Largest e with 2^e <= num/den (num/den > 0). */
function floorLog2(num, den) {
    // atLeast(e) checks "num/den >= 2^e" without dividing (division would lose the fraction).
    // For negative e we multiply num by 2^-e instead of dividing den.
    const atLeast = (e) => (e >= 0 ? num >= den << BigInt(e) : num << BigInt(-e) >= den);
    // Comparing bit lengths gives a guess that is either correct or 1 too high
    const e = bitLength(num) - bitLength(den);
    return atLeast(e) ? e : e - 1;
}

/* Packs the value q * 2^lsb (q >= 0, at most 53 significant bits) into 64-bit double bits. */
function packValue(sign, q, lsb) {
  const signBits = BigInt(sign) << 63n; // sign goes in the leftmost bit (bit 63)
  if (q === 0n) return signBits;  // zero: exponent and fraction are all 0

  const exp = bitLength(q) - 1 + lsb; // value = 1.f x 2^exp
  if (exp >= -1022) {
    // Normal number. Line the bits up so the leading 1 sits at bit 52,
    // then subtract BIT52 to remove it: that 1 is "hidden" and not stored.
    const frac = shift(q, 52 - (bitLength(q) - 1)) - BIT52; // drop the hidden 1
    return signBits | (BigInt(exp + 1023) << 52n) | frac;
  }
    // Stored exponent = real exponent + bias 1023, placed in bits 52 to 62.
    // "|" (bitwise OR) combines the three fields into one 64-bit pattern.
  return signBits | shift(q, lsb + 1074); // subnormal: value = 0.f x 2^-1022
}

/* Writes q * 2^lsb as 1.f x 2^e (or 0.f x 2^-1022 for subnormals) with n fraction bits. */
function normalizedText(sign, q, lsb, n) {
  const minus = sign ? "-" : "";
  if (q === 0n) return `${minus}0${n ? "." + "0".repeat(n) : ""} x 2^-1022`;
  const exp = Math.max(bitLength(q) - 1 + lsb, -1022);
  const digits = shift(q, lsb - (exp - n)).toString(2).padStart(n + 1, "0");
  return `${minus}${digits[0]}${n ? "." + digits.slice(1) : ""} x 2^${exp}`;
}

/*
    rounds a number to 'bits' fraction bits of a double using all 4 methods
    @param string
    @param {string | number}
    @param {"auto" | "dec" | "bin"} [format = "auto"]
*/

export function runRounding(value, bits = FRACTION_BITS, format = "auto")
{
    const bitText = String(bits ?? "").trim() || String(FRACTION_BITS);
    if (!/^\d+$/.test(bitText) || Number(bitText) > FRACTION_BITS)
    {
        throw new Error('Number of bits must be a whole number from 0 to 52');

    }

    const n = Number(bitText);
    const x = parseNumber(value, format);
    const steps = ["    IEEE 754 Double-Precision Rounding ==="];

    // special case: NaN, INF
    if (x.special)
    {
        const out = formatOutput(x.special === "NaN" ? QNAN : POS_INF | (BigInt(x.negative) << 63n));
        steps.push(`Special Case -> ${out.decimal} has no bits to round. Every method returns ${out.decimal}`);
        return {
            chop: out,
            up: out,
            down: out,
            nearest: out, steps
        }
    }

        const sign = x.negative ? 1 : 0;
        steps.push("Step 1: Read the input");
        steps.push(`    Input: ${String(value).trim()} [${x.base === 2 ? "binary" : "decimal"}], sign bit = ${sign}`);

        // special case: 0
        if (x.num === 0n)
        {
            const out = {normalized: normalizedText(sign, 0n, 0, n), ...formatOutput(packValue(sign, 0n, 0))};
            steps.push(`Special Case -> ${sign ? "-0" : "+0"} has no bits to round. Every method returns ${out.decimal}.`);
            return {chop: out, up: out, down: out, nearest: out, steps};
        }

    

    // Step 2: Normalize to 1.f x 2^e (subnormal: 0.f x 2^-1022) and split off the kept bits.
    const e = floorLog2(x.num, x.den);
    const expUsed = Math.max(e, -1022);
    const lsb = expUsed - n;
    const scaledNum = lsb <= 0 ? x.num << BigInt(-lsb) : x.num;
    const scaledDen = lsb <= 0 ? x.den : x.den << BigInt(lsb);
    const q = scaledNum / scaledDen; // kept bits
    const r = scaledNum % scaledDen; // discarded part, as a fraction r/scaledDen of 1 ULP

    let preview = "";
    let rem = r;
    while (rem !== 0n && preview.length < 16)
    {
        rem *= 2n;
        preview += rem >= scaledDen ? "1" : "0";
        if (rem >= scaledDen) rem -= scaledDen;
    }
    const keptText = normalizedText(sign, q, lsb, n).replace(/ x 2\^.*/, "");

    steps.push("Step 2: Convert to Binary and Normalize");
    if (e < -1022)
    {
        steps.push(`  Exponent ${e} is below -1022, so the number is subnormal: 0.f x 2^-1022.`);
    }
    steps.push(`  ${keptText} | ${preview || "0"}${rem !== 0n ? "..." : ""} x 2^${expUsed}`);


    // Step 3: Cut after n fraction bits and read G, R, S
    const g = Number((2n * r) / scaledDen);
    const rBit = Number(((4n * r) / scaledDen) & 1n);
    const s = (4n * r) % scaledDen !== 0n ? 1 : 0;
    const inexact = r !== 0n;
    const position = !inexact ? "exact" : g === 0 ? "below" : rBit || s ? "above" : "tie";
    const lastOdd = q % 2n === 1n;
    const description = {
        exact: "nothing to round (exact)",
        above: "more than half a ULP",
        tie: "exactly half a ULP (tie)",
        below: "less than half a ULP",
    }[position];

    steps.push(`Step 3: Cut After ${n} Fraction Bits`);
    steps.push(`  Kept = ${keptText} x 2^${expUsed}, 1 ULP = 2^${lsb}`);
    steps.push(`  G=${g}, R=${rBit}, S=${s} -> ${description}`);

    // Step 4: Apply each method
    let upReason, downReason, nearestReason;
    if (!inexact) {
        upReason = downReason = nearestReason = "exact, nothing changes";
    } else {
        upReason = sign ? "negative, so drop the discarded bits" : "positive and discarded bits are non-zero, so add 1 ULP";
        downReason = sign ? "negative and discarded bits are non-zero, so add 1 ULP to the magnitude" : "positive, so drop the discarded bits";
        nearestReason = {
        above: "more than half, so add 1 ULP",
        below: "less than half, so drop the discarded bits",
        tie: lastOdd ? "tie and last kept bit is odd (1), so add 1 ULP to make it even" : "tie and last kept bit is already even (0), so drop the discarded bits",
        }[position];
    }

    /*
        Every method ends in one of two ways: keep q as it is, or add 1 to q (= add 1 ULP).
        The 3rd item in each row decides which (true = add 1 ULP):
            chop    -> never
            up      -> discarded bits non-zero and number positive
            down    -> discarded bits non-zero and number negative
            nearest -> above half, or a tie with an odd last bit
    */

    const methods = [
        ["chop", "Chopping (toward 0)", false, "drop the discarded bits"],
        ["up", "Round Up (toward +inf)", inexact && !sign, upReason],
        ["down", "Round Down (toward -inf)", inexact && sign === 1, downReason],
        ["nearest", "Round to Nearest, Ties to Even", position === "above" || (position === "tie" && lastOdd), nearestReason],
    ];

    steps.push("Step 4: Apply Each Method");
    const result = { steps };
    for (const [key, label, addUlp, reason] of methods) {
        let rq = addUlp ? q + 1n : q;
        let rlsb = lsb;
        let note = "";

        // Overflow: exponent above 1023 cannot be stored
        if (bitLength(rq) - 1 + rlsb > 1023) {
        const toInfinity = key === "nearest" || (key === "up" && !sign) || (key === "down" && sign);
        if (toInfinity) {
            const out = { normalized: sign ? "-Infinity" : "+Infinity", ...formatOutput(POS_INF | (BigInt(sign) << 63n)) };
            steps.push(`  ${label}: ${reason} -> exponent > 1023, overflow to ${out.decimal}`);
            result[key] = out;
            continue;
        }
        rq = (1n << BigInt(n + 1)) - 1n; // largest finite value with n fraction bits
        rlsb = 1023 - n;
        note = " (exponent > 1023, so the largest finite value is kept)";
        }

        const out = { normalized: normalizedText(sign, rq, rlsb, n), ...formatOutput(packValue(sign, rq, rlsb)) };
        steps.push(`  ${label}: ${reason} -> ${out.normalized}${note}`);
        steps.push(`    Binary: ${out.binary} | Decimal: ${out.decimal}`);
        result[key] = out;
    }

    return result;
}

