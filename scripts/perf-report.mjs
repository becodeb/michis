// Field telemetry summary, readable. Usage: PERF_KEY=... node scripts/perf-report.mjs [BASE] [N reports]
// BASE defaults to https://michis.becode.com.ar. Raw reports: curl -H "x-perf-key: $PERF_KEY" BASE/api/perf?n=20
const base = (process.argv[2] || process.env.BASE || 'https://michis.becode.com.ar').replace(/\/$/, '');
const key = process.env.PERF_KEY;
if (!key) { console.error('Set PERF_KEY.'); process.exit(2); }
const n = process.argv[3] ? `?n=${Number(process.argv[3])}` : '';
const res = await fetch(`${base}/api/perf/summary${n}`, { headers: { 'x-perf-key': key } });
if (!res.ok) { console.error(`${res.status} ${await res.text()}`); process.exit(1); }
const { reports, devices } = await res.json();
const ms = (v) => (v == null ? '-' : `${v}`.padStart(5));
const row = (label, m) => (m ? `    ${label.padEnd(22)} n=${String(m.n).padStart(4)}  p50 ${ms(m.p50)}  p95 ${ms(m.p95)}  max ${ms(m.max)} ms` : `    ${label.padEnd(22)} (no data)`);
console.log(`${reports} reports, ${devices.length} device groups (p50 = median of the reports' medians, p95 = p95 of the reports' p95s)\n`);
for (const d of devices) {
  console.log(`${d.device}\n    ${d.reports} reports from ${d.installs} installs, light mode on in ${d.lite}`);
  console.log(row('cat tap -> visible', d.catVisible));
  console.log(row('X tap -> visible', d.xVisible));
  console.log(row('X drag -> visible', d.xDragVisible));
  console.log(row('level open', d.levelOpen));
  console.log(row('win sheet after win', d.winSheet));
  console.log(row('input delay (>=16 ms)', d.eventDelay));
  console.log(row('handler (>=16 ms)', d.eventProcessing));
  console.log(row('presentation (>=16 ms)', d.eventPresentation));
  console.log(d.win ? `    win frames (3 s)       reports=${d.win.reports}  p50 ${ms(d.win.p50)}  p95 ${ms(d.win.p95)}  max ${ms(d.win.max)} ms  frames over 50 ms: ${d.win.over50}` : '    win frames (3 s)       (no data)');
  if (d.worstLoaf.length) console.log(`    worst long frames:     ${d.worstLoaf.map((l) => `${l.ms} ms${l.after ? ` after ${l.after}` : ''}${l.top ? ` [${l.top}]` : ''}`).join('; ')}`);
  if (d.loafAttributions.length) console.log(`    usual suspects:        ${d.loafAttributions.map((a) => `${a.what} x${a.count}`).join('; ')}`);
  console.log('');
}
