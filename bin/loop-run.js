const fs = require("node:fs");
const path = require("node:path");
const { EventLoop } = require("../src/loop");
const { printTrace } = require("../src/trace_pretty");
const { saveTraceJSON, saveTraceCSV } = require("../src/trace_export");
const {
  scenarioBasic,
  scenarioIO,
  scenarioIntervals,
  scenarioMicro,
} = require("../src/scenarios");

// ---------- tiny arg parser (no deps) ----------
function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.split("=");
      const key = k.replace(/^--/, "");
      if (typeof v === "undefined") out[key] = true;
      else out[key] = v;
    } else {
      out._push(e);
    }
  }
  return out;
}

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

// ---------- main ----------
(function main() {
  const args = parseArgs(process.argv);
  const scenarioName = (args.scenario || args._[0] || "basic").toLowerCase();
  const trace = args.trace !== false; // default true if not provided
  const jsonPath = args.json || null;
  const csvPath = args.csv || null;

  const timersBudget = toInt(args["budget-timers"], Infinity);
  const checkBudget = toInt(args["budget-check"], Infinity);
  const guard = toInt(args["guard"], 100000);

  const loop = new EventLoop();
  loop.enableTrace(!!trace);

  //configure budbgets/guard if provided
  try {
    if (Number.isFinite(timersBudget) && loop._timers?._setBudgetPerTick) {
      loop._timers._setBudgetPerTick(timersBudget);
    }
    if (Number.isFinite(checkBudget) && loop._check?._setBudgetPerTick) {
      loop._check._setBudgetPerTick(checkBudget);
    }
    if (loop.setQueueGuard && Number.isFinite(guard)) {
      loop.setQueueGuard(guard);
    }
  } catch (e) {
    console.error("config error:", e && e.message);
    process.exit(1);
  }

  //Pick scenario
  const scenarios = {
    basic: scenarioBasic,
    io: scenarioIO,
    intervals: scenarioIntervals,
    micro: scenarioMicro,
  };

  const fn = scenarios[scenarioName] || scenarios.basic;

  const log = [];
  fn(loop, log);

  //pretty print trace
  if (trace) {
    printTrace(loop.getTrace(), { colors: process.stdout.isTTY });
  }

  //save if requested
  if (jsonPath) {
    const outDir = path.dirname(jsonPath);
    fs.mkdirSync(outDir, { recursive: true });
    saveTraceJSON(jsonPath, loop.getTrace());
    console.log("saved csv:", csvPath);
  }
  if (csvPath) {
    const outDir = path.dirname(jsonPath);
    fs.mkdirSync(outDir, { recursive: true });
    saveTraceCSV(csvPath, loop.getTrace());
    console.log("saved csv:", csvPath);
  }

  //ech scenario log (optional)
  if (args.log) {
    console.log("\nlog:", log);
  }
})();
