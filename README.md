
# lab-event-loop (from-scratch simulator)

A tiny, deterministic “lab” for learning and testing event loop behavior.  
No real timers or I/O; everything runs on a virtual clock so scenarios are reproducible.

---

## What it simulates

- **Phases (per tick)**: `timers → poll (I/O) → check (setImmediate) → close`
- **Microtasks**: `process.nextTick` and `queueMicrotask` interleaving rules:
  - After **every** callback: drain all `nextTick`s, then drain microtasks
  - While draining microtasks, if new `nextTick`s appear, drain those **before** the next microtask
- **Fairness**:
  - Timers: optional **budget per tick** (leftovers are postponed to `now+1ms`)
  - Immediates: optional **budget per tick** (leftovers stay for the next tick)
  - (Starvation guards) Hard caps to stop runaway `nextTick`/microtask explosions

---

## API (quick)

```js
const { EventLoop } = require('./src/loop');

const loop = new EventLoop();
loop.enableTrace(true); // opt-in tracing

// Script surface
loop.runScript(() => {
  loop.setTimeout(() => console.log('timer'), 0);
  loop.setImmediate(() => console.log('immediate'));
  loop.onClose(() => console.log('close'));
});

// Drive time
loop.runFor(0);  // process t=0 (phases once, with fairness)
loop.runFor(10); // advance virtual clock by 10ms and process
loop.runAll();   // run until no work and no future events

node scratch/trace_demo.js

