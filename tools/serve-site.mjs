import {createServer} from 'node:http';
import {createReadStream,statSync,realpathSync} from 'node:fs';
import path from 'node:path';
const option=(n,d)=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3)||d;
const root=realpathSync(option('root','.')),port=Number(option('port','8787'));
const types={'.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ogg':'audio/ogg','.m4a':'audio/mp4','.ttf':'font/ttf'};
createServer((req,res)=>{try{
 const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)||!statSync(file).isFile()||!realpathSync(file).startsWith(root+path.sep))throw Error('Missing file');
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
 const stream=createReadStream(file);stream.on('error',()=>res.destroy());stream.pipe(res);
}catch{res.writeHead(404);res.end('Not found');}}).listen(port,'127.0.0.1',()=>console.log('Site on http://127.0.0.1:'+port));
