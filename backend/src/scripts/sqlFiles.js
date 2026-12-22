'use strict';

const fs = require('fs/promises');
const path = require('path');

/** The database/ folder sits next to backend/ in the project root. */
const databaseDir = path.join(__dirname, '..', '..', '..', 'database');

async function listSqlFiles(subdir) {
  const dir = path.join(databaseDir, subdir);
  const names = (await fs.readdir(dir))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  return Promise.all(names.map(async (name) => ({
    name,
    sql: await fs.readFile(path.join(dir, name), 'utf8'),
  })));
}

module.exports = { databaseDir, listSqlFiles };
