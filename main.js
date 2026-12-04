import { runOperation } from "./grs.js";
import { convertDecimalToBinary } from "./decimal-to-binary.js";
import { makeSteps } from "./steps-format.js";

const d2bForm = document.getElementById("d2b-form");
const d2bInput = document.getElementById("d2b-input");
const d2bError = document.getElementById("d2b-error");
const d2bOutBinary = document.getElementById("d2b-out-binary");
const d2bOutHex = document.getElementById("d2b-out-hex");

const form = document.getElementById("grs-form");
const errorBox = document.getElementById("grs-error");
const outBinary = document.getElementById("out-binary");
const outHex = document.getElementById("out-hex");
const outDecimal = document.getElementById("out-decimal");
const outSteps = document.getElementById("out-steps");

d2bForm.addEventListener("submit", (e) => {
  e.preventDefault();
  d2bError.textContent = "";

  try {
    const result = convertDecimalToBinary(d2bInput.value);
    d2bOutBinary.textContent = result.binary;
    d2bOutHex.textContent = result.hex;
  } catch (err) {
    d2bError.textContent = err.message;
    d2bOutBinary.textContent = "—";
    d2bOutHex.textContent = "—";
  }
});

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
    outSteps.innerHTML = makeSteps(result.steps);
  } catch (err) {
    errorBox.textContent = err.message;
    outBinary.textContent = "-";
    outHex.textContent = "-";
    outDecimal.textContent = "-";
    outSteps.innerHTML = "";
  }
});
