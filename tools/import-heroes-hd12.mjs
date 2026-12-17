// Import an explicit reviewed subset. All other runtime actions keep legacy art.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { validateHeroActionTiming, validateHeroArtUnits } from './lib/hero-art-delivery.mjs';
import majis from '../src/data/characters/majis.js';
import chapuh from '../src/data/characters/chapuh.js';
import dney from '../src/data/characters/dney.js';
const characters = { majis, chapuh, dney };
const arg = key => process.argv.find(value => value.startsWith('--' + key + '='))?.slice(key.length + 3);
if (!arg('source') || !arg('review')) throw Error('Required: --source=candidate-root --review=accepted-actions.json');
const source = resolve(arg('source')), review = JSON.parse(readFileSync(arg('review')));
const manifestPath = 'production/sprites/heroes-hd12-manifest.json';
// The committed delivery is a required input, including in sparse checkouts.
// Treating an absent local manifest as an empty delivery could discard all
// previously accepted moves when the generated runtime library is rewritten.
const previous = JSON.parse(readFileSync(manifestPath)).actions;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const clean = bytes => { for (let i = 0; i < bytes.length; i += 4) if (!bytes[i + 3]) bytes.fill(0, i, i + 3); return bytes; };
const prepared = [], identities = new Set();
for (const accepted of review.actions) {
  const { character, direction, action } = accepted;
  const identity = [character, direction, action].join('/');
  if (identities.has(identity)) throw Error('Duplicate reviewed action: ' + identity);
  identities.add(identity);
  if (!characters[character] || !['right', 'left'].includes(direction) || !/^[a-zA-Z0-9-]+$/.test(action)) throw Error('Invalid action identity.');
  if (accepted.staticAnatomy !== 'pass' || accepted.rendererReview !== 'pass' || !accepted.evidence || accepted.integrationApproved !== true) throw Error('Action is not approved for integration: ' + action);
  if (!(accepted.runtimeScale > 0 && accepted.runtimeScale <= 1)) throw Error('Invalid runtime scale.');
  const baseMove = action.startsWith('golpe-') ? characters[character].moves[action.slice(6).replace(/-turbo$/, '')] : null;
  const move = action.endsWith('-turbo') ? baseMove?.turbo : baseMove;
  if (action.startsWith('golpe-') && !move) throw Error('Unknown real move.');
  const errors = validateHeroActionTiming(accepted, move);
  if (errors.length) throw Error(action + ': ' + errors.join(' '));
  const manifest = JSON.parse(readFileSync(join(source, character, 'manifest.json')));
  const item = manifest.inventory.find(item => item.direction === direction && item.action === action);
  if (item?.status !== 'candidate-needs-visual-review' || item.sourceSha256 !== accepted.sourceSha256 || item.webpSha256 !== accepted.webpSha256) throw Error('Stale source review: ' + action);
  if (manifest.fixedScale !== .88 || manifest.cell?.join() !== '768,768' || manifest.foot?.join() !== '384,700' || item.frames.length !== 12) throw Error('Unexpected source contract.');
  const dir = join(source, character, direction);
  const png = readFileSync(join(dir, action + '.png')), webp = readFileSync(join(dir, action + '.webp')), poster = readFileSync(join(dir, '__first-' + action + '.webp'));
  if (hash(png) !== item.pngSha256 || hash(webp) !== item.webpSha256 || hash(poster) !== item.firstSha256) throw Error('Delivery bytes changed after review.');
  const pngMeta = await sharp(png).metadata(), posterMeta = await sharp(poster).metadata();
  if (pngMeta.width !== 9216 || pngMeta.height !== 768 || !pngMeta.hasAlpha || posterMeta.width !== 768 || posterMeta.height !== 768 || !posterMeta.hasAlpha) throw Error('Invalid PNG/poster dimensions or alpha.');
  const sourceRaw = clean(await sharp(png).ensureAlpha().raw().toBuffer());
  const runtime = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (runtime.info.width !== 9216 || runtime.info.height !== 768 || !sourceRaw.equals(clean(runtime.data))) throw Error('Runtime is not exact full-resolution source.');
  const first = clean(await sharp(png).extract({ left: 0, top: 0, width: 768, height: 768 }).ensureAlpha().raw().toBuffer());
  if (!first.equals(clean(await sharp(poster).ensureAlpha().raw().toBuffer()))) throw Error('Poster differs from actual drawing zero.');
  const pack = character + '-hd12' + (direction === 'left' ? '-esquerda' : '');
  const attachments = item.frames.some(frame => frame.attachments) ? item.frames.map(frame => frame.attachments || {}) : undefined;
  if (attachments && attachments.some(points => Object.values(points).some(point => !Array.isArray(point) || point.length !== 2 || point.some(n => !Number.isFinite(n) || n < 0 || n >= 768)))) throw Error('Invalid exported optical landmark.');
  if (attachments && accepted.attachmentReview !== 'pass') throw Error('Optical landmarks need an explicit reviewed calibration.');
  const record = { ...accepted, attachments, pack, pngSha256: item.pngSha256, firstSha256: item.firstSha256, sourceInputs: item.sourceInputs, exportScale: manifest.fixedScale, frames: 12, cell: [768,768], foot: [384,700] };
  prepared.push({ record, webp, poster });
}
const actions = previous.filter(old => !prepared.some(({ record }) => record.character === old.character && record.direction === old.direction && record.action === old.action)).concat(prepared.map(item => item.record));
const unitErrors = validateHeroArtUnits(actions);
if (unitErrors.length) throw Error(unitErrors.join(' '));
const library = {};
for (const record of actions) {
  library[record.character] ??= {};
  library[record.character][record.action] ??= {};
  library[record.character][record.action][record.direction] = { pack: record.pack, runtimeScale: record.runtimeScale, cycleFrames: record.cycleFrames, timeline: record.timeline, timingMode: record.timingMode, ...(record.attachments ? { attachments: record.attachments } : {}) };
}
// No runtime file is changed until the entire requested delivery has validated.
for (const { record, webp, poster } of prepared) {
  const dir = join('production/sprites/final', record.pack); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, record.action + '.webp'), webp);
  writeFileSync(join(dir, '__first-' + record.action + '.webp'), poster);
}
writeFileSync(manifestPath, JSON.stringify({ version: 1, integration: 'per-action; legacy retained in gaps', actions }, null, 2) + '\n');
writeFileSync('src/data/hero-art-actions.js', '// Generated by tools/import-heroes-hd12.mjs from reviewed actions.\nimport { applyHeroArtReview } from \'./hero-art-review.js\';\nexport const HERO_ART_ACTIONS = applyHeroArtReview(' + JSON.stringify(library, null, 2) + ');\n');
console.log(JSON.stringify({ importedActions: prepared.length, totalActions: actions.length, nativeDrawings: actions.length * 12 }));
