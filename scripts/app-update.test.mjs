// npm run test:scripts: the update manifest the CI publishes for the Android app.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('app-update.mjs', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const out = mkdtempSync(join(tmpdir(), 'eras-app-update-'));
after(() => rmSync(out, { recursive: true, force: true }));

function publish(build, content = 'zip') {
  const zip = join(out, `web-${version}-${build}.zip`);
  writeFileSync(zip, content);
  const env = { ...process.env, ERAS_APP_BUILD: build };
  if (build === undefined) delete env.ERAS_APP_BUILD;
  return spawnSync(process.execPath, [script, zip, out], { env, encoding: 'utf8' });
}

test('names the web part, its build and its checksum', () => {
  assert.equal(publish('1797277117', 'content').status, 0);
  const manifest = JSON.parse(readFileSync(join(out, 'app-update.json'), 'utf8'));
  assert.equal(manifest.version, version);
  assert.equal(manifest.build, 1797277117);
  assert.equal(manifest.url, `https://www.erastcg.com/app/web-${version}-1797277117.zip`);
  assert.equal(manifest.sha256, createHash('sha256').update('content').digest('hex'));
  assert.ok(manifest.minNativeVersion <= manifest.apkVersionCode);
});

test('publishes nothing without a valid build: the installed apps would not see the deploy', () => {
  for (const build of [undefined, '', '0', '-5', '1.5', 'abc']) assert.equal(publish(build).status, 1, String(build));
});
