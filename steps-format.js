// Shared step-trace formatter used by the Rounding and GRS tabs.

// swaps acronyms for the full words
function plain(text) {
  text = text.replace(/IEEE 754 /g, "");
  text = text.replace(/^GRS: G=/, "Guard bit = ");
  text = text.replace(/^G=/, "Guard bit = ");
  text = text.replace(/^R=/, "Round bit = ");
  text = text.replace(/^S=/, "Sticky bit = ");
  text = text.replace(/ULP/g, "unit in the last place");
  text = text.replace(/NaN/g, "Not a Number");
  text = text.replace(/\+inf\)/g, "positive infinity)");
  text = text.replace(/-inf\)/g, "negative infinity)");
  text = text.replace(/\.f x/g, ".fraction x");
  return text;
}

// makes the steps easier to read (headings, spacing, indents)
export function makeSteps(lines) {
  let html = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.trim();

    // is this line a heading?
    const isHeading = line.indexOf("Step") === 0 || line.indexOf("Special") === 0 || line.indexOf("===") === 0;

    // cut the line into pieces wherever " -> " or " | " is used
    const pieces = text.split(" -> ").join(" | ").split(" | ");

    // some lines also have a few values separated by commas, so cut those too
    const commaLine = ["Input:", "Kept", "G=", "GRS:", "A:", "B:", "Packed"].some((p) => text.indexOf(p) === 0);

    // list of every little line we want to show
    const items = [];
    for (let j = 0; j < pieces.length; j++) {
      if ((j === 0 && commaLine) || /^[GRS]=\d/.test(pieces[j])) {
        items.push(...pieces[j].split(", "));
      } else {
        items.push(pieces[j]);
      }
    }

    // show each little line on its own row
    for (let m = 0; m < items.length; m++) {
      // escape special characters so the text can't be treated as html
      const clean = plain(items[m]).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      if (isHeading && m === 0) {
        const top = i === 0 ? "0px" : "18px";
        html += `<div style="margin-top:${top};margin-bottom:4px;font-weight:bold;color:#7ea892;">${clean}</div>`;
      } else if (text.indexOf("Binary:") === 0) {
        // the binary line is the last line of each method, so leave extra space after the last row
        const space = m === items.length - 1 ? "12px" : "0px";
        html += `<div style="padding-left:30px;margin-bottom:${space};color:#9a9a9a;">${clean}</div>`;
      } else if (m === 0 || isHeading) {
        html += `<div style="padding-left:15px;">${clean}</div>`;
      } else if (commaLine && m < items.length - (pieces.length - 1)) {
        // the other comma values stay lined up with the first one
        html += `<div style="padding-left:15px;">${clean}</div>`;
      } else {
        // results of an arrow or bar go a bit further in
        html += `<div style="padding-left:30px;color:#9a9a9a;">${clean}</div>`;
      }
    }
  }
  return html;
}
