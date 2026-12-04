import {runRounding} from "./rounding.js";

const METHODS = ["chop", "up", "down", "nearest"];
const FIELDS = ["binary", "decimal"];

const form = document.getElementById("round-form");
const errorBox = document.getElementById("round-error");
const outSteps = document.getElementById("out-round-steps");

function showResults(result) 
{
  for (const method of METHODS) 
    {
    for (const field of FIELDS) 
    {
      document.getElementById(`${method}-${field}`).textContent = result ? result[method][field] : "-";
    }
  }
}

form.addEventListener("submit", (e) => {
    e.preventDefault();
    errorBox.textContent = "";

    const value = document.getElementById("round-value").value;
    const format = document.getElementById("round-fmt").value;
    const bits = document.getElementById("round-bits").value;

    try 
    {
        const result = runRounding(value, bits, format);
        showResults(result);
        outSteps.textContent = result.steps.join("\n");
    }   catch (err) {
            errorBox.textContent = err.message;
            showResults(null);
            outSteps.textContent = "";
    }
});
