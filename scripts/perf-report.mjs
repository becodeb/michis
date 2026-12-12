// Field telemetry summary, readable. Usage: PERF_KEY=... node scripts/perf-report.mjs [BASE] [N reports]
//   --diag: the latest /diag runs (on-device A/B benchmark) as a table instead: PERF_KEY=... node scripts/perf-report.mjs --diag [BASE] [N runs]
// BASE defaults to https://michis.becode.com.ar. Raw reports: curl -H "x-perf-key: $PERF_KEY" BASE/api/perf?n=20
const args = process.argv.slice(2);
const diag = args.includes('--diag');
const pos = args.filter((a) => a !== '--diag');
const base = (pos[0] || process.env.BASE || 'https://michis.becode.com.ar').replace(/\/$/, '');
const key = process.env.PERF_KEY;
if (!key) { console.error('Set PERF_KEY.'); process.exit(2); }
const n = pos[1] ? `?n=${Number(pos[1])}` : '';
if (diag) await showDiag();
if (diag) process.exit(0);
const res = await fetch(`${base}/api/perf/summary${n}`, { headers: { 'x-perf-key': key } });
if (!res.ok) { console.error(`${res.status} ${await res.text()}`); process.exit(1); }
const { reports, devices } = await res.json();
const ms = (v) => (v == null ? '-' : `${v}`.padStart(5));
const row = (label, m) => (m ? `    ${label.padEnd(22)} n=${String(m.n).padStart(4)}  p50 ${ms(m.p50)}  p95 ${ms(m.p95)}  max ${ms(m.max)} ms` : `    ${label.padEnd(22)} (no data)`);
console.log(`${reports} reports, ${devices.length} device groups (p50 = median of the reports' medians, p95 = p95 of the reports' p95s)\n`);
for (const d of devices) {
  console.log(`${d.device}\n    ${d.reports} reports from ${d.installs} installs, light mode on in ${d.lite}; effects tier raised ${d.liteTriggers} times${d.liteReasons?.length ? ` (${d.liteReasons.map((r) => `${r.what} x${r.count}`).join('; ')})` : ''}`);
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

async function showDiag() {
  const r = await fetch(`${base}/api/perf/diag${n}`, { headers: { 'x-perf-key': key } });
  if (!r.ok) { console.error(`${r.status} ${await r.text()}`); process.exit(1); }
  const { runs } = await r.json();
  const f = (v, d = 0) => (v == null || !Number.isFinite(v) ? '-' : Number(v).toFixed(d));
  const mean = (a) => { const v = a.filter(Number.isFinite); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  for (const rep of runs) {
    const d = rep.device || {};
    const g = rep.diag?.gpu || {};
    console.log(`${new Date(rep.at).toISOString()}  ${d.uad?.model || (d.ua || '').slice(0, 60)}  dpr ${d.dpr}  ${d.viewport?.join('x')}  build ${rep.build}  idle frame p50 ${f(rep.diag?.idleFrame?.p50, 1)} ms  ${g.renderer || 'no GPU info'}  (${rep.diag?.aborted || 0} interrupted)`);
    const byId = new Map();
    for (const r2 of rep.diag?.runs || []) { if (!r2.aborted) { if (!byId.has(r2.id)) byId.set(r2.id, { label: r2.label, rs: [] }); byId.get(r2.id).rs.push(r2); } }
    console.log(`  ${'variant'.padEnd(34)} ${'runs'.padStart(4)} ${'cat p50'.padStart(8)} ${'cat p95'.padStart(8)} ${'X p95'.padStart(7)} ${'win p95'.padStart(8)} ${'win max'.padStart(8)} ${'sheet'.padStart(7)} ${'LoAF'.padStart(5)} ${'longest'.padStart(8)}  (ms)`);
    for (const [id, { label, rs }] of byId) {
      console.log(`  ${`${id}: ${label}`.padEnd(34)} ${String(rs.length).padStart(4)} ${f(mean(rs.map((x) => x.cat.p50)), 1).padStart(8)} ${f(mean(rs.map((x) => x.cat.p95)), 1).padStart(8)} ${f(mean(rs.map((x) => x.x.p95)), 1).padStart(7)} ${f(mean(rs.map((x) => x.win?.p95)), 1).padStart(8)} ${f(mean(rs.map((x) => x.win?.max)), 1).padStart(8)} ${f(mean(rs.map((x) => x.sheet))).padStart(7)} ${f(mean(rs.map((x) => x.loaf?.n))).padStart(5)} ${f(mean(rs.map((x) => x.loaf?.max))).padStart(8)}`);
    }
    console.log('');
  }
  if (!runs.length) console.log('No /diag runs stored yet.');
}
