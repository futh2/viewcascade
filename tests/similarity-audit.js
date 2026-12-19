const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const cleanRoot = path.resolve(__dirname, '..');
const referenceRoot = path.resolve(process.argv[2] || '');
if (!fs.existsSync(referenceRoot)) throw new Error('Reference directory is required.');

function walk(root) {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(root, entry.name);
    if (['release', 'output', '.git', 'tests'].includes(entry.name)) return [];
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function normalizeJavaScript(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\r\n]*/g, ' ')
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, ' STR ')
    .replace(/\b\d+(?:\.\d+)?\b/g, ' NUM ')
    .replace(/\b[A-Za-z_$][\w$]*\b/g, ' ID ')
    .replace(/\s+/g, ' ')
    .trim();
}

function shingles(value, size = 7) {
  const tokens = value.split(' ');
  const set = new Set();
  for (let index = 0; index <= tokens.length - size; index += 1) set.add(tokens.slice(index, index + size).join(' '));
  return set;
}

function jaccard(left, right) {
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const item of left) if (right.has(item)) common += 1;
  return common / (left.size + right.size - common);
}

const cleanFiles = walk(cleanRoot).filter((file) => {
  const relative = path.relative(cleanRoot, file);
  return file.endsWith('.js') && !file.endsWith('similarity-audit.js') && !relative.startsWith(`vendor${path.sep}`);
});
const thirdPartyFiles = walk(path.join(cleanRoot, 'vendor')).filter((file) => file.endsWith('.js'));
const referenceFiles = walk(referenceRoot).filter((file) => file.endsWith('.js'));
const cleanNormalized = cleanFiles.map((file) => ({ file, value: normalizeJavaScript(fs.readFileSync(file, 'utf8')) }));
const referenceNormalized = referenceFiles.map((file) => ({ file, value: normalizeJavaScript(fs.readFileSync(file, 'utf8')) }));

const referenceHashes = new Set(referenceNormalized.map((item) => crypto.createHash('sha256').update(item.value).digest('hex')));
const exactStructural = cleanNormalized.filter((item) => referenceHashes.has(crypto.createHash('sha256').update(item.value).digest('hex')));
let maximum = { score: 0, clean: '', reference: '' };
for (const clean of cleanNormalized) {
  const cleanSet = shingles(clean.value);
  for (const reference of referenceNormalized) {
    const score = jaccard(cleanSet, shingles(reference.value));
    if (score > maximum.score) maximum = { score, clean: clean.file, reference: reference.file };
  }
}

process.stdout.write(`CLEAN_JS=${cleanFiles.length}\nREFERENCE_JS=${referenceFiles.length}\nSTRUCTURALLY_IDENTICAL_JS=${exactStructural.length}\nMAX_7_TOKEN_JACCARD=${maximum.score.toFixed(4)}\nMAX_PAIR=${path.basename(maximum.clean)} :: ${path.basename(maximum.reference)}\n`);
process.stdout.write(`LICENSED_THIRD_PARTY_JS_EXCLUDED=${thirdPartyFiles.length}\n`);
if (exactStructural.length) process.exitCode = 1;
