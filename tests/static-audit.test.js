const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.name === 'release') return [];
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

test('manifest uses narrow permissions and no persistent host access', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.minimum_chrome_version, '116');
  assert.equal(Object.hasOwn(manifest, 'host_permissions'), false);
  assert.equal(manifest.permissions.includes('<all_urls>'), false);
  assert.deepEqual(new Set(manifest.permissions), new Set([
    'activeTab', 'scripting', 'storage', 'tabCapture', 'offscreen', 'declarativeNetRequestWithHostAccess',
  ]));
});

test('source contains no legacy identity, remote code, or dynamic evaluation', () => {
  const textFiles = walk(root).filter((file) => file !== __filename && (/\.(?:js|json|html|css|md)$|LICENSE$/i.test(file)));
  const combined = textFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  for (const forbidden of [
    'hocbjiaeeijekejepphjihbpogikmofh',
    'mobileview.app',
    'eval(',
    'new Function(',
    'innerHTML',
  ]) assert.equal(combined.toLowerCase().includes(forbidden.toLowerCase()), false, `Forbidden token: ${forbidden}`);
  assert.doesNotMatch(combined, /<script[^>]+src=["']https?:/i);
});

test('bundled muxers match the pinned official files and retain complete licenses', () => {
  const dependencies = [
    ['vendor/webm-muxer-5.1.4.js', '8F072405CF7C9E23AE600948CB0CA2FF78C0277B3D78951CD4697B36D88EBD7B', 'licenses/webm-muxer-5.1.4-LICENSE.txt', 'Copyright (c) 2022 Vanilagy'],
    ['vendor/mp4-muxer-5.2.2.js', 'CC4D30BD20B9FFE0B15F59CF0DE3E1930626CCD46A5146E36E4D619D7FECF63D', 'licenses/mp4-muxer-5.2.2-LICENSE.txt', 'Copyright (c) 2023 Vanilagy'],
  ];
  for (const [script, expectedHash, license, copyright] of dependencies) {
    const scriptData = fs.readFileSync(path.join(root, script));
    assert.equal(crypto.createHash('sha256').update(scriptData).digest('hex').toUpperCase(), expectedHash);
    const licenseText = fs.readFileSync(path.join(root, license), 'utf8');
    assert.match(licenseText, /MIT License/);
    assert.equal(licenseText.includes(copyright), true);
    assert.match(licenseText, /THE SOFTWARE IS PROVIDED "AS IS"/);
  }
  const notices = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.match(notices, /webm-muxer 5\.1\.4/);
  assert.match(notices, /mp4-muxer 5\.2\.2/);
  assert.match(notices, /deprecated and unmaintained/);
});

test('bundled Tabler icons are declared, local, and licensed', () => {
  const iconDirectory = path.join(root, 'vendor/tabler-icons-3.46.0');
  const iconNames = fs.readdirSync(iconDirectory).filter((name) => name.endsWith('.svg'));
  assert.deepEqual(iconNames.sort(), [
    'adjustments-horizontal.svg', 'camera.svg', 'device-desktop.svg', 'dots-vertical.svg',
    'frame.svg', 'grip-vertical.svg', 'moon.svg', 'refresh.svg', 'rotate-clockwise.svg',
    'sun.svg', 'trash.svg', 'x.svg',
  ]);
  for (const name of iconNames) {
    const svg = fs.readFileSync(path.join(iconDirectory, name), 'utf8');
    assert.match(svg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(svg, /<script/i);
  }
  const licenseText = fs.readFileSync(path.join(root, 'licenses/tabler-icons-3.46.0-LICENSE.txt'), 'utf8');
  assert.match(licenseText, /MIT License/);
  assert.match(licenseText, /Copyright \(c\) 2020-2026 Paweł Kuna/);
  const notices = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.match(notices, /Tabler Icons 3\.46\.0/);
});

test('release documentation and ownership notices are present', () => {
  for (const relative of [
    'README.md', 'PRIVACY.md', 'ACCESSIBILITY.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md',
    'docs/SPEC.md', 'docs/THREAT_MODEL.md', 'docs/STORE_SUBMISSION_AR.md',
  ]) assert.equal(fs.existsSync(path.join(root, relative)), true, relative);
});
