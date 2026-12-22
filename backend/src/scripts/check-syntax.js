'use strict';

/** Run `node --check` on every JavaScript file in src/ and tests/. */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const backendRoot = path.join(__dirname, '..', '..');

function collect(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return collect(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

const files = [
  ...collect(path.join(backendRoot, 'src')),
  ...collect(path.join(backendRoot, 'tests')),
];

let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${path.relative(backendRoot, file)}`);
    console.error(String(err.stderr || err.message));
  }
}
console.log(`Checked ${files.length} files, ${failed} failed.`);
process.exitCode = failed ? 1 : 0;
