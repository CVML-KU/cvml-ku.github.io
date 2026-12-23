import { watch } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { startServer } from './serve.mjs';
import {buildSite} from './build.mjs';
await buildSite();
const root=resolve(import.meta.dirname,'..');
const {server,url}=await startServer({port:Number(process.env.PORT||4173)});
console.log('CVMI-KU local preview: '+url+'\nContent and styles rebuild automatically. Refresh your browser after an edit.');
let timer,running=false,queued=false;
function build(){
  if(running){queued=true;return;}
  running=true;
  const child=spawn(process.execPath,[resolve(import.meta.dirname,'build.mjs')],{cwd:root,stdio:'inherit'});
  child.on('exit',()=>{
    running=false;
    if(queued){queued=false;build();}
  });
}
const watchers=['src','data','public'].map((path)=>watch(resolve(root,path),{recursive:true},()=>{
  clearTimeout(timer);timer=setTimeout(build,180);
}));
process.on('SIGINT',()=>{
  for(const watcher of watchers)watcher.close();
  clearTimeout(timer);
  server.close(()=>process.exit(0));
});
