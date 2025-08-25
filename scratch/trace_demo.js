// scratch/trace_demo.js
const path = require("node:path");
const fs = require("node:fs");
const { EventLoop } = require("../src/loop");
const { printTrace } = require("../src/trace_pretty");
const { saveTraceJSON, saveTraceCSV } = require("../src/trace_export");

const loop = new EventLoop();
loop.enableTrace(true);

loop.runScript(() => {
  loop.setTimeout(() => {}, 0);
  loop.setImmediate(() => {});
  loop.onClose(() => {});
});

loop.runAll();

const records = loop.getTrace();
printTrace(records, { colors: true });

const outDir = path.join(__dirname, "..", ".out");
fs.mkdirSync(outDir, { recursive: true });

saveTraceJSON(path.join(outDir, "demo_trace.json"), records);
saveTraceCSV(path.join(outDir, "demo_trace.csv"), records);

console.log("\nSaved: .out/demo_trace.json and .out/demo_trace.csv");
