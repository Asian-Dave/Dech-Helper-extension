// Builds dist/chrome and dist/firefox from src/ and manifest.base.json, plus a zip for each.
// The browsers differ only in the background entry and Firefox's add-on id.
// The zips are what you upload to the Chrome Web Store and to addons.mozilla.org (AMO).
// Firefox: deck card names read from the page go to Scryfall, EDHREC and Commander Spellbook,
// so the add-on declares "websiteContent" data collection (shown to users at install).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.dirname(new URL(import.meta.url).pathname);
const base = JSON.parse(fs.readFileSync(path.join(root, 'manifest.base.json'), 'utf8'));

const targets = {
  chrome: { ...base, background: { service_worker: 'background.js' } },
  firefox: {
    ...base,
    background: { scripts: ['core/scryfall.js', 'core/meta.js', 'background.js'] },
    browser_specific_settings: {
      gecko: { id: 'deck-helper@local', strict_min_version: '142.0', data_collection_permissions: { required: ['websiteContent'] } },
    },
  },
};

for (const [name, manifest] of Object.entries(targets)) {
  const out = path.join(root, 'dist', name);
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'src'), out, { recursive: true });
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const zip = path.join(root, 'dist', `deck-helper-${name}-${base.version}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
  console.log(`dist/${name}/  and  ${path.relative(root, zip)}`);
}
