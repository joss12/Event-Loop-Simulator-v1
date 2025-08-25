// src/trace_export.js
// Export EventLoop traces to JSON or CSV (CommonJS)

const fs = require("node:fs");

function saveTraceJSON(filePath, records) {
  const payload = {
    version: 1,
    generatedAt: new Date().toISOString(),
    count: Array.isArray(records) ? records.length : 0,
    records,
  };
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), "utf8");
  return filePath;
}

function saveTraceCSV(filePath, records) {
  const header = "t,type,detail";
  const rows = (records || []).map((r) => {
    const detail = String(r.detail).replace(/"/g, '""'); // CSV escape quotes
    return `${r.t},${r.type},"${detail}"`;
  });
  fs.writeFileSync(filePath, [header, ...rows].join("\n") + "\n", "utf8");
  return filePath;
}

module.exports = { saveTraceJSON, saveTraceCSV };
