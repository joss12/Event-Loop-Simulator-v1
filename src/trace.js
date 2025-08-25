// src/trace.js
// Simple trace recorder for EventLoop

class Trace {
    constructor() {
        this.enabled = false;
        this.records = [];
        this.tracerFn = null;
    }

    enable(on = true) {
        this.enabled = on;
    }

    setTracer(fn) {
        this.tracerFn = typeof fn === "function" ? fn : null;
    }

    add(now, type, detail) {
        if (!this.enabled) return;
        const entry = { t: now, type, detail };
        this.records.push(entry);
        if (this.tracerFn) {
            try {
                this.tracerFn(entry);
            } catch (_) {
                /* ignore tracer errors */
            }
        }
    }

    getRecords() {
        return this.records.slice();
    }

    clear() {
        this.records = [];
    }
}

module.exports = { Trace };
