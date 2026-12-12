import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [checkout, output] = process.argv.slice(2).map(p => path.resolve(p));
assert.ok(checkout && output, 'Use: node tools/compose-hd12-attack-variants.mjs <checkout> <output>');
const sharp = createRequire(path.join(checkout, 'package.json'))('sharp');
const { ALL } = await import(pathToFileURL(path.join(checkout, 'src/data/characters/index.js')));
const { validateHeroActionTiming } = await import(pathToFileURL(path.join(checkout, 'tools/lib/hero-art-delivery.mjs')));
const load = async file => JSON.parse(await readFile(file));
const sha = data => createHash('sha256').update(data).digest('hex');
const save = (file, data) => writeFile(file, JSON.stringify(data, null, 2) + '\n');
const cell = 768, foot = [384, 700], scale = .768;
const official = (await load(path.join(checkout, 'production/sprites/heroes-hd12-manifest.json'))).actions;
const gaps = await load(path.join(checkout, 'production/sprites/heroes-hd12-alternate-variants.json'));
assert.equal(gaps.length, 23);
const keyOf = ({character, direction, action}) => [character, direction, action].join('/');
const alternateKeys = new Set(gaps.map(keyOf));
const records = new Map(official.filter(v => !alternateKeys.has(keyOf(v))).map(v => [keyOf(v), v]));

// Each take uses whole poses from the same hero and facing. Asymmetric costume,
// anchored feet, existing alpha and hand/prop identity stay in the source art.
const idles = ['idle:0','idle:1','idle:2'];
const takes = {
  'majis/2H': ['low:11','low:8','low:4','low:2','6M:1','6M:2','6M:3','low:1','low:3','low:6','low:9','low:10'],
  'majis/3H': ['low:11','2M:0','2M:1','2M:2','2M:4','2M:5','2M:6','2M:7','2M:8','2M:9','2M:10','2M:11'],
  'chapuh/5M': ['idle:0','5S:1','5S:2','5S:4','5S:6','5S:7','5S:8','5S:9','5S:10','5S:11','5L:10','idle:11'],
  'dney/2L': ['low:11','2M:1','2M:2','2M:3','2M:4','2M:5','2M:6','2M:7','2M:8','2M:9','2M:10','2M:11'],
  'dney/3H': ['low:11','c2:1','c2:2','2M:3','2M:6','2M:5','2M:4','c2:8','c2:9','2M:9','2M:10','2M:11'],
  'dney/5M': ['idle:0','5L:1','5L:2','5L:3','c1:4','c1:5','c1:6','5L:7','5L:8','5L:9','5L:10','5L:11'],
  'dney/5H': ['idle:0','6M:1','6M:2','6M:3','blindado:5','blindado:6','blindado:7','6M:8','6M:9','6M:10','6M:11','idle:11'],
  'dney/4S': ['idle:0','6M:0','6M:1','6M:2','6M:3','6M:4','6M:5','6M:7','6M:8','6M:9','6M:10','6M:11'],
  'dney/5S': ['idle:0','click:1','click:2','click:3','click:4','click:5','click:6','click:7','click:8','click:9','click:10','idle:11'],
  'dney/5S-turbo': ['idle:0','click:1','click:2','click:3','click:4','click:5','SA1:7','SA1:8','click:8','click:9','click:10','idle:11'],
  'dney/6S/right': ['6S:0','6S:1','6S:2','6S:3','6S:4','6S:5','6S:6','6S:7','6S:8','low:6','low:10','low:11'],
  'dney/6S/left': ['low:11','2M:0','c2:1','c2:2','c2:3','c2:8','c2:9','low:8','low:9','2M:9','2M:10','2M:11'],
  'dney/jS': ['jH:0','jL:1','jL:2','jH:3','jH:4','jH:5','jH:6','jH:7','jH:8','jH:9','jH:10','jH:11'],
  'dney/2S': [...idles,'click:1','click:2','click:3','click:4','click:5','click:6','click:7','click:8','idle:11']
};
const specialArt = {
  '4S': {world: [110,400], angle:-44, length:111},
  '5S': {world: [110,330], angle:0, length:101},
  '6S': {world: [110,60], angle:0, length:114},
  'jS': {world: [110,200], angle:41, length:107}
};
const palettes = {majis:['#ed7bff','#fff0fd'],chapuh:['#ffba51','#fff3ce'],dney:['#bc98ff','#fff2d7']};

function split(start, end, first, last) {
  assert.ok(end - start >= last - first + 1, 'Each drawing in the segment must be reachable');
  return Array.from({length:end-start}, (_, i) => first + Math.floor(i*(last-first+1)/(end-start)));
}

function schedule(move) {
  if (move.hold) {
    const at = move.hold.at;
    return { version:1, sfToDrawing:[...split(0, at, 0, 5), 6, ...split(at+1, move.total, 7, 11)],
      hold:{drawings:[6,7,8,7],sfPerDrawing:2} };
  }
  const cue = move.spawn[0]?.at ?? move.hits[0].from;
  const second = move.spawn[1]?.at;
  const stop = second ?? (move.spawn.length ? cue + 1 : move.hits[0].to + 1);
  const sfToDrawing = [
    ...split(0,cue,0,3),
    ...split(cue,stop,4,second ? 6 : move.spawn.length ? 4 : 6),
    ...split(stop,move.total,second || !move.spawn.length ? 7 : 5,11),
  ];
  return { version:1, sfToDrawing, ...(move.crouch ? {endPosture:'crouch'} : {}) };
}

function glyph(kind, direction, world, angle, color, tint, age, size, turbo) {
  const [x,y] = world;
  const forward = direction === 'left' ? -1 : 1;
  const localX = foot[0] + x * forward / scale;
  const localY = foot[1] - y / scale;
  const aura = turbo ? '#80eee6' : color;
  let marks;
  if (kind === 'charge') {
    const tick = age - 2;
    marks = `<circle r="18" fill="#232037" fill-opacity=".84" stroke="${aura}" stroke-width="3"/><path d="M0,-11 L0,0 L7,4" fill="none" stroke="${tint}" stroke-width="3" stroke-linecap="round"/>` +
      Array.from({length:6},(_,i)=>`<circle cx="0" cy="-24" r="${i<=tick ? 3 : 1.7}" fill="${i<=tick ? tint : aura}" transform="rotate(${i*60})"/>`).join('');
  } else if (kind === 'signal') {
    const l = size + age * 13;
    marks = `<path d="M-20,0 Q12,-28 ${l},-7 Q43,-5 8,5 Q31,13 ${l-15},13 Q19,31 -20,0Z" fill="${aura}" stroke="#2b193c" stroke-width="3"/><path d="M-14,0 Q17,-10 ${l-19},-5 L17,3 L48,10 Q9,13 -14,0Z" fill="${tint}"/><path d="M22,-31 l19,3 M38,26 l23,-3" stroke="${aura}" stroke-width="4" stroke-linecap="round"/>`;
  } else {
    const l = size + age * 9;
    marks = `<path d="M${-l*.64},21 Q-6,44 ${l*.65},-17 Q4,20 ${-l*.64},21Z" fill="${color}" stroke="#282037" stroke-width="2.4"/><path d="M${-l*.42},25 Q10,27 ${l*.42},-6 Q13,25 ${-l*.42},25Z" fill="${tint}"/><path d="M-22,41 l17,-1 M24,-12 l14,-9" stroke="${color}" stroke-width="3" stroke-linecap="round"/>`;
  }
  const opacity = kind==='charge' ? .9 : [.86,.72,.43][age] ?? .53;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768"><g opacity="${opacity}" transform="translate(${localX} ${localY}) scale(${forward} 1) rotate(${angle})">${marks}</g></svg>`);
}

function effect(gap, move, key, index, turbo) {
  // Chapuh uses the existing live black ink effect from the selected nozzle.
  if (gap.character === 'chapuh') return null;
  const [color, tint] = palettes[gap.character];
  const draw = (kind, world, angle, age, size) => glyph(kind,gap.direction,world,angle,color,tint,age,size,turbo);
  if (move.hold) {
    return index >= 3 && index <= 9 ? draw('charge',[59,292],0,index,0) : null;
  }
  const signal = specialArt[key];
  if (signal) {
    // One anticipation mark per move. Every actual projectile, including an
    // optional second turbo shot, is signalled by the event-driven game FX.
    if (index !== 3) return null;
    return draw('signal',signal.world,signal.angle,0,signal.length * .64);
  }
  if (index < 4 || index > 6) return null;
  const slash = {
    'majis/2H': [[105,395],-61,131], 'majis/3H': [[140,47],-4,145],
    'dney/2L': [[105,65],-6,79],
    'dney/3H': [[131,47],-3,140], 'dney/5M': [[103,298],-11,88],
    'dney/5H': [[118,303],17,125]
  }[gap.character+'/'+key];
  return draw('arc', slash[0], slash[1], index-4, slash[2]);
}

const planes = new Map();
async function pose(gap, source) {
  const [clip, sourceIndex] = source.split(':');
  const action = clip === 'idle' ? 'parado' : clip === 'low' ? 'agachar' : 'golpe-'+clip;
  const identity = keyOf({...gap,action});
  const record = records.get(identity);
  assert.ok(record?.integrationApproved && record.runtimeScale === scale, identity);
  if (!planes.has(identity)) {
    const bytes = await readFile(path.join(checkout,'production/sprites/final',record.pack,action+'.webp'));
    assert.equal(sha(bytes),record.webpSha256,identity);
    const raw = await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    assert.equal(raw.info.width,cell*12);
    assert.equal(raw.info.height,cell);
    planes.set(identity,raw.data);
  }
  const index = Number(sourceIndex), data = planes.get(identity), image = Buffer.alloc(cell*cell*4);
  for (let y=0;y<cell;y++) {
    const start = (y*cell*12 + index*cell)*4;
    data.copy(image,y*cell*4,start,start+cell*4);
  }
  return {image,source:{pack:record.pack,action,index,sha256:record.webpSha256},
    nozzle:record.attachments?.[index]?.nozzle};
}

function packed(frames) {
  const atlas = Buffer.alloc(cell*12*cell*4);
  for (const [index,frame] of frames.entries()) for (let y=0;y<cell;y++) {
    frame.copy(atlas,(y*cell*12+index*cell)*4,y*cell*4,(y+1)*cell*4);
  }
  return atlas;
}

const inventory = new Map(), review = [], previews = [];
const evidence = path.join(output,'roteiro-e-fonte.json');
const rawCell = {width:cell,height:cell,channels:4};
await mkdir(output,{recursive:true});
for (const gap of gaps) {
  const variant = gap.action.slice(6), key = variant.replace(/-turbo$/,'');
  const turbo = key !== variant, id = gap.character;
  const base = ALL[id].moves[key], move = turbo ? base.turbo : base;
  assert.ok(move,keyOf(gap));
  const take = takes[`${id}/${variant}`] || takes[`${id}/${key}/${gap.direction}`] || takes[`${id}/${key}`];
  assert.ok(take?.length === 12 && new Set(take).size === 12,keyOf(gap));
  const timeline = schedule(move);
  assert.deepEqual(validateHeroActionTiming({...gap,timeline},move),[]);
  const frames = [], sources = [], marks = [], attachments = [];
  for (const [index,source] of take.entries()) {
    const {image,source:provenance,nozzle} = await pose(gap,source);
    if (id === 'chapuh' && index >= 4 && index <= 6) {
      assert.ok(nozzle,'Every active Chapuh pose requires the source can nozzle');
      attachments[index] = {nozzle};
    }
    const layer = effect(gap,move,key,index,turbo);
    const pixels = layer ? await sharp(image,{raw:rawCell}).composite([{input:layer}]).raw().toBuffer() : image;
    frames.push(pixels); sources.push(provenance); marks.push(layer ? sha(layer) : null);
  }
  const frameHashes = frames.map(sha);
  assert.equal(new Set(frameHashes).size,12,keyOf(gap));
  const dir = path.join(output,id,gap.direction);
  await mkdir(dir,{recursive:true});
  const strip = packed(frames);
  const png = await sharp(strip,{raw:{...rawCell,width:cell*12}}).png({compressionLevel:3}).toBuffer();
  const webp = await sharp(strip,{raw:{...rawCell,width:cell*12}}).webp({lossless:true,effort:2}).toBuffer();
  const first = await sharp(frames[0],{raw:rawCell}).webp({lossless:true,effort:2}).toBuffer();
  await Promise.all([writeFile(path.join(dir,gap.action+'.png'),png),
    writeFile(path.join(dir,gap.action+'.webp'),webp),writeFile(path.join(dir,'__first-'+gap.action+'.webp'),first)]);
  const sourceSha256 = sha(JSON.stringify({gap,sources,marks,timeline,...(attachments.length ? {attachments} : {})}));
  const webpSha256 = sha(webp);
  if (!inventory.has(id)) inventory.set(id,[]);
  inventory.get(id).push({...gap,status:'candidate-needs-visual-review',sourceSha256,webpSha256,
    pngSha256:sha(png),firstSha256:sha(first),sourceInputs:sources,
    frames:frameHashes.map((sha256,index)=>({index,sha256,attachments:attachments[index]}))});
  review.push({...gap,runtimeScale:scale,sourceSha256,webpSha256,timeline,evidence,
    artwork:'HD face-specific pose choreography and authored comic accents',
    ...(attachments.length ? {attachmentReview:'pass'} : {})});
  previews.push({...gap,sources,marks,timeline,...(attachments.length ? {attachments} : {}),
    move:{total:move.total,spawn:move.spawn.map(s=>s.at),hit:move.hits.map(h=>[h.from,h.to]),hold:move.hold}});
  // Keep the source decode cache bounded on Macs with limited swap space.
  planes.clear();
  console.log('Composed',keyOf(gap));
}
for (const [hero,rows] of inventory) await save(path.join(output,hero,'manifest.json'),{fixedScale:.88,cell:[cell,cell],foot,inventory:rows});
await save(evidence,{type:'HD choreography; approved source poses and original comic accents',actions:previews});
await save(path.join(output,'candidatos.json'),{actions:review});
