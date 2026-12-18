import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
const option=n=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3);
const root=option('root'),output=option('output');
if(!root||!output)throw Error('Use --root=site-directory --output=evidence-directory');
await fs.mkdir(output,{recursive:true});
const port=Number(option('port')||8787),base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['tools/serve-site.mjs','--root='+root,'--port='+port],{stdio:['ignore','pipe','pipe']});
let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
function run(file,env,args=[]){return new Promise((resolve,reject)=>{const p=spawn(process.execPath,[file,...args],{stdio:'inherit',env:{...process.env,...env}});p.once('error',reject);p.once('exit',code=>code===0?resolve():reject(Error(file+' exited '+code)));});}
try{
 for(let n=0;n<200&&!log.includes('Site on');n++){if(server.exitCode!==null)throw Error(log);await new Promise(r=>setTimeout(r,50));}
 if(!log.includes('Site on'))throw Error('Site server not ready: '+log);
 await run('tests/browser/belem-sky.test.mjs',{});
 await run('tests/browser/stage-sky-small-canvas.test.mjs',{});
 await run('tools/smoke-franco.mjs',{FRANCO_BASE_URL:base,FRANCO_ARTIFACT_DIR:path.join(output,'franco')});
 await run('tools/smoke-reviewed-heroes.mjs',{},['--base='+base,'--output='+path.join(output,'heroes')]);
 await run('tools/smoke-mobile-menus.mjs',{MOBILE_MENU_BASE_URL:base,MOBILE_MENU_ARTIFACT_DIR:path.join(output,'menus')});
 await run('tools/smoke-play-options.mjs',{PLAY_OPTIONS_BASE_URL:base,PLAY_OPTIONS_ARTIFACT_DIR:path.join(output,'play-options')});
 await run('tools/smoke-mobile-arcade.mjs',{MOBILE_ARCADE_BASE_URL:base,MOBILE_ARCADE_FULL_ART:'1',MOBILE_ARCADE_ARTIFACT_DIR:path.join(output,'arcade')});
 await run('tools/smoke-mobile-roster.mjs',{},['--base='+base,'--out='+path.join(output,'roster')]);
 await run('tools/smoke-stage-selection.mjs',{STAGE_MENU_BASE_URL:base,STAGE_MENU_ARTIFACT_DIR:path.join(output,'arenas')});
 await run('tools/qa-touch-safe-arena.mjs',{},['--base='+base,'--output='+path.join(output,'touch-safe-arena')]);
 await run('tools/qa-asset-recovery.mjs',{},['--base='+base,'--out='+path.join(output,'asset-recovery')]);
 console.log('PASS: compact production site, full roster, safe touch arena, seamless sky and bounded asset recovery.');
}finally{server.kill('SIGTERM');}
