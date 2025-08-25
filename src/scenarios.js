// src/scenarios.js
// A few tiny scenarios you can trigger from the CLI

function scenarioBasic(loop, log = []) {
  loop.runScript(() => {
    loop.onClose(() => log.push("close"));
    loop.setTimeout(() => log.push(`timer@${loop.nowMs()}`), 0);
    loop.setImmediate(() => log.push(`imm@${loop.nowMs()}`));
  });
  loop.runAll();
  return log;
}

function scenarioIO(loop, log = []) {
  loop.runScript(() => {
    loop.ioPoll("net", 5, (name) => log.push(`io:${name}@${loop.nowMs()}`));
    loop.setImmediate(() => log.push(`imm@${loop.nowMs()}`));
    loop.setTimeout(() => log.push(`t0@${loop.nowMs()}`), 0);
  });
  loop.runFor(10); // advance time to reach the IO
  return log;
}

function scenarioIntervals(loop, log = []) {
  loop.runScript(() => {
    let n = 0;
    loop.setInterval(() => {
      n += 1;
      log.push(`tick${n}@${loop.nowMs()}`);
      if (n === 3) log.push("stop@" + loop.nowMs());
    }, 100);
  });
  // drive time: 0 → 350ms to catch 3 ticks at 100/200/300
  loop.runFor(350);
  return log;
}

function scenarioMicro(loop, log = []) {
  loop.runScript(() => {
    for (let i = 1; i <= 6; i++) {
      loop.queueMicrotask(() => log.push(`micro-${i}@${loop.nowMs()}`));
    }
    loop.setImmediate(() => log.push(`imm@${loop.nowMs()}`));
    loop.setTimeout(() => log.push(`timer@${loop.nowMs()}`), 0);
  });
  loop.runFor(0);
  return log;
}

module.exports = {
  scenarioBasic,
  scenarioIO,
  scenarioIntervals,
  scenarioMicro,
};
