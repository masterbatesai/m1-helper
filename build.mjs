// Builds the beta extension for Chrome (MV3) and Firefox (MV3, 128+).
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const watch = process.argv.includes('--watch');
const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));

function manifest(target) {
  const m = {
    manifest_version: 3,
    name: 'M1 Helper',
    short_name: 'M1 Helper',
    description: 'Помощник для новой версии Monopoly One (new.monopoly-one.com)',
    version: pkg.version,
    icons: Object.fromEntries([16, 32, 48, 64, 96, 128].map(s => [String(s), `icon${s}.png`])),
    host_permissions: ['https://demos.monopoly-one.com/*', 'https://monopoly-one.com/api/*'],
    content_scripts: [
      { matches: ['https://new.monopoly-one.com/*'], js: ['page.js'], run_at: 'document_start', world: 'MAIN' },
      { matches: ['https://new.monopoly-one.com/*'], js: ['bridge.js'], run_at: 'document_start' },
    ],
  };
  if (target === 'chrome') {
    m.background = { service_worker: 'background.js' };
    m.minimum_chrome_version = '111';
  } else {
    m.background = { scripts: ['background.js'] };
    m.browser_specific_settings = { gecko: { id: 'm1-helper@extension', strict_min_version: '128.0' } };
  }
  return m;
}

const common = { bundle: true, format: 'iife', target: ['chrome111', 'firefox128'], minify: !watch, sourcemap: watch ? 'inline' : false, logLevel: 'info', legalComments: 'none' };

for (const target of ['chrome', 'firefox']) {
  const out = `dist/${target}`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest(target), null, 2));
  for (const s of [16, 32, 48, 64, 96, 128]) cpSync(`assets/icons/icon${s}.png`, `${out}/icon${s}.png`);
  // MIT licence of the code this builds on: its notice has to ship with the copies.
  cpSync('LICENSE', `${out}/LICENSE`);
  const opts = {
    ...common,
    entryPoints: { page: 'src/main.ts', bridge: 'src/bridge.ts', background: 'src/background.ts' },
    outdir: out,
  };
  if (watch) {
    const ctx = await esbuild.context(opts);
    await ctx.watch();
  } else {
    await esbuild.build(opts);
    execSync(`cd ${out} && zip -qr ../m1-helper-${target}-${pkg.version}.zip .`);
  }
}
