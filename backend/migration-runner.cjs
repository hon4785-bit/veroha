'use strict';

const { spawnSync } = require('node:child_process');
const path = require('node:path');

function validDatabaseUrl(value, targetHost, targetDatabase) {
  if (typeof value !== 'string' || !value.trim() ||
      typeof targetHost !== 'string' || !targetHost ||
      typeof targetDatabase !== 'string' || !targetDatabase) return false;
  try {
    const url = new URL(value);
    return ['postgres:', 'postgresql:'].includes(url.protocol) &&
      !!url.hostname && !!url.pathname && url.pathname !== '/' &&
      url.hostname === targetHost &&
      !url.pathname.slice(1).includes('/') &&
      decodeURIComponent(url.pathname.slice(1)) === targetDatabase &&
      !targetDatabase.includes('/') &&
      url.searchParams.getAll('sslmode').length === 1 &&
      url.searchParams.get('sslmode') === 'require' &&
      url.searchParams.getAll('sslaccept').length === 1 &&
      url.searchParams.get('sslaccept') === 'strict' &&
      !['host', 'sslcert', 'sslrootcert'].some((key) => url.searchParams.has(key));
  } catch {
    return false;
  }
}

function main() {
  if (!validDatabaseUrl(process.env.DATABASE_URL, process.env.MIGRATION_TARGET_HOST, process.env.MIGRATION_TARGET_DATABASE)) {
    console.error('Migration target or DATABASE_URL is invalid; strict TLS and an exact approved host and database match are required');
    return 1;
  }
  const result = spawnSync(process.execPath, [
    path.join(__dirname, 'node_modules/prisma/build/index.js'),
    'migrate', 'deploy', '--schema', path.join(__dirname, 'prisma/schema.prisma'),
  ], { stdio: 'inherit' });
  if (result.error || result.signal || result.status === null) {
    console.error('Migration process could not complete');
    return 1;
  }
  return result.status;
}

if (require.main === module) process.exitCode = main();
module.exports = { validDatabaseUrl, main };
