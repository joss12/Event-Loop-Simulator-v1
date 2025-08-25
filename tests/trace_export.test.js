const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const { EventLoop } = require("../src/loop");
const { saveTraceJSON, saveTraceCSV } = require("../src/trace_export");

test("trace exporter writes valid JSON and CSV", () => {
  const loop = new EventLoop();
  loop.enableTrace(true);

  loop.runScript(() => {
    loop.setTimeout(() => {}, 0);
    loop.setImmediate(() => {});
    loop.onClose(() => {});
  });

  loop.runAll();
  const trace = loop.getTrace();

  // temp output dir (inside project)
  const outDir = path.join(__dirname, "..", ".out");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

  const jsonPath = path.join(outDir, "trace.json");
  const csvPath = path.join(outDir, "trace.csv");

  // Write
  saveTraceJSON(jsonPath, trace);
  saveTraceCSV(csvPath, trace);

  // Read back and assert basic shape
  const json = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  assert.strictEqual(json.version, 1);
  assert.ok(Array.isArray(json.records));
  assert.strictEqual(json.count, json.records.length);
  assert.ok(json.records.length > 0);

  const csv = fs.readFileSync(csvPath, "utf8").trim().split("\n");
  assert.ok(csv[0].startsWith("t,type,detail"));
  assert.ok(csv.length > 1);

  // spot check: at least one PHASE and one CALL line present somewhere
  const hasPhase = json.records.some((r) => r.type === "PHASE");
  const hasCall = json.records.some((r) => r.type === "CALL");
  assert.ok(hasPhase && hasCall);
});
