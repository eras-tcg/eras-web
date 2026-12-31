#!/usr/bin/env node
// Copies the game engine's browser package (eras-server/eras-engine, `./gradlew jsBrowserProductionLibraryDistribution`)
// into vendor/eras-engine, and writes which eras-server commit it was built from (vendor/eras-engine/BUILD.json and
// src/app/data-access/simulator/engine-build.ts, whose id versions the engine's assets so browsers fetch the new ones).
//
//   npm run engine:update                    # from ../local-dev/src/eras-server/eras-engine/build/dist/js/productionLibrary
//   ERAS_ENGINE_DIST=/path/to/dist npm run engine:update
//
// eras-web's own build never runs this: it uses what is committed in vendor/eras-engine.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const engineDir = resolve(root, '../local-dev/src/eras-server/eras-engine');
const dist = resolve(process.env.ERAS_ENGINE_DIST ?? join(engineDir, 'build/dist/js/productionLibrary'));
const vendor = join(root, 'vendor/eras-engine');

if (!existsSync(join(dist, 'eras-engine.mjs'))) {
  console.error(`No engine package at ${dist}.`);
  console.error('Build it first: cd ../local-dev/src/eras-server/eras-engine && ./gradlew jsBrowserProductionLibraryDistribution');
  process.exit(1);
}

/** What a game needs: the ES modules, their types, the package's manifest and its three data files (no source maps). */
const wanted = (name) => /\.(mjs|d\.mts|json)$/.test(name) && !name.endsWith('.map');
const files = readdirSync(dist).filter(wanted).sort();

mkdirSync(vendor, { recursive: true });
for (const old of readdirSync(vendor)) if (wanted(old) && old !== 'BUILD.json') rmSync(join(vendor, old));
for (const name of files) copyFileSync(join(dist, name), join(vendor, name));

/** The engine's project: four levels up from build/dist/js/productionLibrary. */
const sourceDir = existsSync(resolve(dist, '../../../../build.gradle.kts')) ? resolve(dist, '../../../..') : dist;
/** The eras-server commit of the package (and whether its tree had changes), when it comes from a checkout. */
function git(...args) {
  try {
    return execFileSync('git', ['-C', sourceDir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}
const commit = git('rev-parse', 'HEAD');
const dirty = commit ? git('status', '--porcelain', '--untracked-files=no', '--', '.') !== '' : null;
const subject = commit ? git('log', '-1', '--format=%s') : null;
const build = { commit, dirty, subject, copiedAt: new Date().toISOString(), files };
writeFileSync(join(vendor, 'BUILD.json'), JSON.stringify(build, null, 2) + '\n');

const id = commit ? commit.slice(0, 12) + (dirty ? '-dirty' : '') : build.copiedAt.replace(/\D/g, '').slice(0, 14);
/** What published cards are compared with (src/app/data-access/simulator/published-cards.ts). */
const engine = JSON.parse(readFileSync(join(vendor, 'engine-info.json'), 'utf8')).engine;
const cardsId = createHash('sha256').update(readFileSync(join(vendor, 'card-bundle.json'), 'utf8').trimEnd()).digest('hex').slice(0, 16);
// The commit's time, as the server's image numbers its own cards; 0 (a build with changes) never takes published ones
const cardsNumber = commit && !dirty ? Number(git('log', '-1', '--format=%ct')) : 0;
writeFileSync(
  join(root, 'src/app/data-access/simulator/engine-build.ts'),
  `// Written by \`npm run engine:update\` (scripts/engine-update.mjs): do not edit.\n` +
    `/** The vendored engine's build (vendor/eras-engine/BUILD.json): it versions the engine's assets (/engine/*.json). */\n` +
    `export const ENGINE_BUILD = '${id}';\n` +
    `/** The engine itself (its source summed up): published cards name the one they need. */\n` +
    `export const ENGINE_ID = '${engine}';\n` +
    `/** The vendored cards: the greater number, the later (0: a local build), and what they are. */\n` +
    `export const CARDS_NUMBER = ${cardsNumber};\n` +
    `export const CARDS_ID = '${cardsId}';\n`,
);

console.log(`Copied ${files.length} files from ${dist}`);
console.log(`eras-server ${commit ?? '(not a git checkout)'}${dirty ? ' (with uncommitted changes)' : ''}${subject ? ` — ${subject}` : ''}`);
