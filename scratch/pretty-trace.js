// scratch/pretty-trace.js

const { EventLoop } = require("../src/loop");
const { printTrace } = require("../src/trace_pretty");

const loop = new EventLoop();
loop.enableTrace(true);

loop.runScript(() => {
  loop.setTimeout(() => {}, 0);
  loop.setImmediate(() => {});
  loop.onClose(() => {});
});

loop.runAll();
printTrace(loop.getTrace(), { colors: true });
