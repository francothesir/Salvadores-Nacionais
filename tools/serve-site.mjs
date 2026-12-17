import {createServer} from 'node:http';
import {createReadStream,statSync,realpathSync} from 'node:fs';
import path from 'node:path';
const option=(n,d)=>process.argv.find(a=>a.startsWith('--'+n+'='))?.slice(n.length+3)||d;
const root=realpathSync(option('root','.')),port=Number(option('port','8787'));
const types={'.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ogg':'audio/ogg','.m4a':'audio/mp4','.ttf':'font/ttf'};
createServer((req,res)=>{try{
 const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!file.startsWith(root+path.sep)||!statSync(file).isFile()||!realpathSync(file).startsWith(root+path.sep))throw Error('Missing file');
 const size=statSync(file).size,headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','Accept-Ranges':'bytes'};
 const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
 let start=0,end=size-1,status=200;
 if(range){start=Number(range[1]);end=range[2]?Math.min(size-1,Number(range[2])):size-1;
  if(start>=size||end<start){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return;}
  status=206;headers['Content-Range']=`bytes ${start}-${end}/${size}`;
 }
 headers['Content-Length']=Math.max(0,end-start+1);res.writeHead(status,headers);
 if(req.method==='HEAD'||size===0){res.end();return;}
 const stream=createReadStream(file,{start,end});stream.on('error',()=>res.destroy());stream.pipe(res);
}catch{res.writeHead(404);res.end('Not found');}}).listen(port,'127.0.0.1',()=>console.log('Site on http://127.0.0.1:'+port));
