// src/trace_pretty.js
// Pretty-printer for EventLoop traces

function pad(str, n) {
  const s = String(str);
  return s + " ".repeat(Math.max(0, n - s.length));
}

function formatTrace(records, { colors = false } = {}) {
  const phaseColor = (s) => (colors ? `\x1b[36m${s}\x1b[0m` : s); // cyan
  const callColor = (s) => (colors ? `\x1b[33m${s}\x1b[0m` : s); // yellow
  const scriptColor = (s) => (colors ? `\x1b[35m${s}\x1b[0m` : s); // magenta

  const lines = [];
  let lastT = null;

  for (const e of records) {
    const ts = e.t;
    if (ts !== lastT) {
      lines.push("");
      lines.push(`t=${ts}ms`);
      lastT = ts;
    }

    if (e.type === "PHASE") {
      lines.push(`  ${phaseColor("— " + e.detail + " —")}`);
    } else if (e.type === "CALL") {
      lines.push(`  ${callColor(pad("CALL", 6))} ${e.detail}`);
    } else if (e.type === "SCRIPT") {
      lines.push(`  ${scriptColor(pad("SCRIPT", 6))} ${e.detail}`);
    } else {
      lines.push(`  ${pad(e.type, 6)} ${e.detail}`);
    }
  }

  return lines.join("\n").trim();
}

function printTrace(records, opts) {
  const out = formatTrace(records, opts);
  // eslint-disable-next-line no-console
  console.log(out);
  return out;
}

module.exports = { formatTrace, printTrace };
