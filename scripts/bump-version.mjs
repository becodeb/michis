// Raises the app version in package.json (the source of truth shown in Ajustes). Usage: node scripts/bump-version.mjs [patch|minor|major]
import fs from 'node:fs';
const kind = process.argv[2] || 'patch';
if (!['patch', 'minor', 'major'].includes(kind)) { console.error('Usage: node scripts/bump-version.mjs [patch|minor|major]'); process.exit(2); }
const file = new URL('../package.json', import.meta.url);
const raw = fs.readFileSync(file, 'utf8');
const pkg = JSON.parse(raw);
const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(pkg.version || '');
if (!m) { console.error(`package.json version "${pkg.version}" is not x.y.z`); process.exit(1); }
let [major, minor, patch] = m.slice(1).map(Number);
if (kind === 'major') { major++; minor = 0; patch = 0; } else if (kind === 'minor') { minor++; patch = 0; } else patch++;
pkg.version = `${major}.${minor}.${patch}`;
fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
console.log(pkg.version);
