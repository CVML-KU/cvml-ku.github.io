import { createServer } from 'node:http';
import { readFile,stat } from 'node:fs/promises';
import { resolve,extname,sep } from 'node:path';
import { pathToFileURL } from 'node:url';
const output=resolve(import.meta.dirname,'../dist');
const mime={'.bib':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'};
export function startServer({port=4173,basePath='',directory=output}={}) {
  const mount=basePath.replace(/\/$/,'');
  const server=createServer(async(request,response)=>{
    try {
      let pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
      if (mount) {
        if (pathname===mount) {response.writeHead(302,{Location:mount+'/'}).end();return;}
        if (!pathname.startsWith(mount+'/')) {response.writeHead(404).end('Not found');return;}
        pathname=pathname.slice(mount.length);
      }
      let target=resolve(directory,'.'+pathname);
      if (target!==directory && !target.startsWith(directory+sep)) {response.writeHead(403).end('Forbidden');return;}
      if ((await stat(target)).isDirectory()) target=resolve(target,'index.html');
      const body=await readFile(target);
      response.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
    } catch {response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('Page not found');}
  });
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',()=>resolve({server,url:'http://127.0.0.1:'+server.address().port+mount+'/'}));
  });
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const {server,url}=await startServer({port:Number(process.env.PORT||4173)});
  console.log('CVMI-KU local preview: '+url);
  process.on('SIGINT',()=>server.close(()=>process.exit(0)));
}
