import {validateHeroAssetDelivery} from './lib/hero-asset-delivery.mjs';
import {writePwa} from './lib/pwa.mjs';
// Empacota o jogo inteiro em um único arquivo HTML.
// Uso: node tools/build.mjs [--min] [--sprites=pasta] [--out=arquivo.html]
// Os sprites em production/sprites/final/<personagem>/<tira>.png entram embutidos.
import { build } from 'esbuild';
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, relative, dirname, sep, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const spritesDir = arg('sprites', 'production/sprites/final');
const outFile = arg('out', 'dist/salvadores-nacionais.html');
const externalAssets = process.argv.includes('--external-assets') || process.argv.includes('--serve');
const assetList=new Set(),siteAssets=arg('site-assets',''),mapFile=arg('asset-map','');
const assetMap=mapFile?JSON.parse(readFileSync(mapFile)).assets:{};
const assetURL = p => {
  assetList.add(p.split(sep).join('/'));
  const original=readFileSync(p),originalHash=createHash('sha256').update(original).digest('hex');
  const record=assetMap[p.split(sep).join('/')];
  if(record&&record.originalSha256!==originalHash)throw Error('Stale optimized source: '+p);
  const delivery=record&&validateHeroAssetDelivery(p.split(sep).join('/'),record);
  if(siteAssets&&delivery)return delivery;
  const bytes=record?.changed?readFileSync(record.cacheFile):original;
  const sha=createHash('sha256').update(bytes).digest('hex');
  if(record&&sha!==record.sha256)throw Error('Corrupt optimized asset: '+p);
  if(siteAssets){
    const ext=p.slice(p.lastIndexOf('.')),dest=join(siteAssets,sha+ext);
    mkdirSync(siteAssets,{recursive:true});if(!existsSync(dest))writeFileSync(dest,bytes);
    return relative(dirname(outFile),dest).split(sep).map(encodeURIComponent).join('/');
  }
  return relative(dirname(outFile),p).split(sep).map(encodeURIComponent).join('/')+'?v='+sha.slice(0,12);
};

const sprites = {};
const spritePosters = {};
if (existsSync(spritesDir)) {
  for (const id of readdirSync(spritesDir)) {
    const dir = join(spritesDir, id);
    let files = [];
    try { files = readdirSync(dir).filter((f) => f.endsWith('.png') || f.endsWith('.webp')); } catch { continue; }
    if (!files.length) continue;
    sprites[id] = {};
    for (const f of files) {
      const mime = f.endsWith('.webp') ? 'image/webp' : 'image/png';
      const target = f.startsWith('__first-') ? (spritePosters[id] ??= {}) : sprites[id];
      target[f.replace(/^__first-/, '').replace(/\.(png|webp)$/, '')] = externalAssets
        ? assetURL(join(dir, f))
        : `data:${mime};base64,${readFileSync(join(dir, f)).toString('base64')}`;
    }
  }
}
// Cenários pintados: production/stages/<fase>.(jpg|webp|png)
const stagePosters = {};
let uiPack=null;
if(existsSync('production/ui/comic-v1/manifest.json')){
  uiPack=JSON.parse(readFileSync('production/ui/comic-v1/manifest.json'));
  for(const a of Object.values(uiPack.assets)){const p=join('production/ui/comic-v1',a.path);const mime=a.kind==='font'?'font/ttf':'image/webp';a.url=externalAssets?assetURL(p):`data:${mime};base64,${readFileSync(p).toString('base64')}`;}
}
const stagePacks = {};
const packPath='production/stages/belem/manifest.json';
if(existsSync(packPath)){
  const pack=JSON.parse(readFileSync(packPath));
  for(const a of Object.values(pack.assets)){
    const path=join('production/stages/belem',a.path);
    const mime=a.kind==='audio'?'audio/ogg':a.path.endsWith('.svg')?'image/svg+xml':'image/webp';
    a.url=externalAssets?assetURL(path):`data:${mime};base64,${readFileSync(path).toString('base64')}`;
  }
  stagePacks.belem=pack;
}
// Additional arena packs keep their own artwork and music; Belem retains its renderer.
if (existsSync('production/stages')) for (const id of readdirSync('production/stages')) {
  if (id === 'belem') continue;
  const file = join('production/stages', id, 'manifest.json');
  if (!existsSync(file)) continue;
  const pack = JSON.parse(readFileSync(file));
  for (const a of Object.values(pack.assets || {})) {
    const path = join('production/stages', id, a.path);
    const mime = a.kind === 'audio' ? 'audio/ogg' : a.path.endsWith('.svg') ? 'image/svg+xml' : a.path.endsWith('.png') ? 'image/png' : 'image/webp';
    a.url = externalAssets ? assetURL(path) : `data:${mime};base64,${readFileSync(path).toString('base64')}`;
  }
  stagePacks[id] = pack;
}
// Tiny current-art posters are embedded even in external builds: menus never
// wait on seven full arena packs and never show a procedural prototype.
for (const [id, pack] of Object.entries(stagePacks)) {
  const preview = pack.assets?.miniatura;
  if (!preview?.path) throw Error('Missing current arena preview: ' + id);
  const bytes = await sharp(join('production/stages', id, preview.path))
    .resize(640, 360, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
  stagePosters[id] = 'data:image/webp;base64,' + bytes.toString('base64');
}

const out = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', loader: { '.wav': 'dataurl' }, minify: process.argv.includes('--min'), write: false, target: 'es2020' });
const soundtrack = {};
if (existsSync('production/music/manifest.json')) {
  const manifest = JSON.parse(readFileSync('production/music/manifest.json'));
  for (const { id, title, hero, path, duration } of manifest.tracks) {
    const file = join('production/music', path);
    soundtrack[id] = { title, hero, duration, url: externalAssets ? assetURL(file) : `data:audio/mp4;base64,${readFileSync(file).toString('base64')}` };
  }
}
const js = `window.__SPRITES=${JSON.stringify(sprites)};window.__SPRITEPOSTERS=${JSON.stringify(spritePosters)};window.__STAGEPOSTERS=${JSON.stringify(stagePosters)};window.__STAGEPACKS=${JSON.stringify(stagePacks)};window.__COMIC_UI=${JSON.stringify(uiPack)};\nwindow.__SOUNDTRACK=${JSON.stringify(soundtrack)};\n${out.outputFiles[0].text}`.replace(/<\/script>/g, '<\\/script>');
// Dev serves both / and /dist/*.html; absolute authoring paths work from either URL.
// Published sites retain relative paths so GitHub project subdirectories work.
const pwaDir=relative(process.cwd(),dirname(resolve(outFile))).split(sep).join('/');
const pwaBase=siteAssets||pwaDir.startsWith('..')?'':pwaDir?'/'+pwaDir+'/':'/';
const buildRevision = createHash('sha256').update(js).digest('hex').slice(0, 12);
const html = readFileSync('src/index.html', 'utf8').replace('</head>', `<meta name="sn-build" content="${buildRevision}">\n</head>`).replaceAll('__PWA_BASE__',pwaBase).replace('/*__ARCADE_SKIN__*/', () => readFileSync('src/ui/arcade-skin.css', 'utf8')).replace('/*__BUNDLE__*/', () => js);
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, html);
await writePwa(outFile);
if(arg('asset-list',''))writeFileSync(arg('asset-list',''),JSON.stringify([...assetList].sort(),null,2)+'\n');
const n = Object.entries(sprites).map(([id, s]) => `${id}: ${Object.keys(s).length} tiras`).join(', ');
console.log(`${outFile} — ${(html.length / 1024).toFixed(0)} KB${n ? ` — sprites: ${n}` : ' — sem sprites (manequim)'}${Object.keys(stagePosters).length ? ` — cenários: ${Object.keys(stagePosters).join(', ')}` : ''}`);

if (process.argv.includes('--serve')) await import('./dev-server.mjs');
