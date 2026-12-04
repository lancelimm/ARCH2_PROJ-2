import { runOperation } from "./grs.js";
import { convertDecimalToBinary } from "./decimal-to-binary.js";

const form = document.getElementById("grs-form");
const errorBox = document.getElementById("grs-error");
const outBinary = document.getElementById("out-binary");
const outHex = document.getElementById("out-hex");
const outDecimal = document.getElementById("out-decimal");
const outSteps = document.getElementById("out-steps");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  errorBox.textContent = "";

  const op1 = document.getElementById("op1").value;
  const fmt1 = document.getElementById("fmt1").value;
  const op2 = document.getElementById("op2").value;
  const fmt2 = document.getElementById("fmt2").value;
  const operation = document.getElementById("operation").value;

  try {
    const result = runOperation(op1, op2, operation, fmt1, fmt2);
    outBinary.textContent = result.binary;
    outHex.textContent = result.hex;
    outDecimal.textContent = result.decimal;
    outSteps.textContent = result.steps.join("\n");
  } catch (err) {
    errorBox.textContent = err.message;
    outBinary.textContent = "-";
    outHex.textContent = "-";
    outDecimal.textContent = "-";
    outSteps.textContent = "";
  }
});
