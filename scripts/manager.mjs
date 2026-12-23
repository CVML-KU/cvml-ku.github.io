import {createServer} from 'node:http';
import {readFile,writeFile,cp,mkdir,mkdtemp,rename,rm} from 'node:fs/promises';
import {join,resolve,dirname,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {library,root,site,validate,readLibrary,folder,revision,writeRecord,byYear,identities,arxivId,resources} from './library.mjs';
import {buildSite} from './build.mjs';
import {importPaper} from './import-paper.mjs';

const manager=join(root,'manager');
const assets=join(root,'public','assets');
const fields=['title','name','venue','venueFull','status','track','type','area','doi','distinction','summary','overview','imageAlt','imageSource',...resources];
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.bib':'text/plain; charset=utf-8','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.json':'application/json'};
const message=(text,status=400)=>Object.assign(new Error(text),{status});

function unpackImage(input){
  if(typeof input!=='string'||!input.startsWith('data:image/webp;base64,'))throw message('Upload a WebP image from the editor.');
  const data=Buffer.from(input.slice(23),'base64');
  if(data.length>12*1024*1024||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WEBP'||data.readUInt32LE(4)+8!==data.length)throw message('Invalid or oversized image.');
  return data;
}
function normalize(draft,current){
  if(!Array.isArray(draft))throw message('Missing records.');
  const originals=new Map(current.map(p=>[p.id,p]));
  return draft.map(item=>{
    if(!item||typeof item.id!=='string')throw message('Invalid publication.');
    const previous=originals.get(item.id);
    const paper=previous?{...previous}:{id:item.id};
    for(const field of fields){
      delete paper[field];
      if(item[field]!=null && typeof item[field]!=='string')throw message('Invalid '+field);
      if(item[field]?.trim())paper[field]=item[field].trim();
    }
    paper.year=item.year;
    if(item.month==null)delete paper.month;
    else paper.month=item.month;
    paper.authors=item.authors;
    delete paper.featured;
    if(item.featured)paper.featured=item.featured;
    paper.name ||= paper.title?.split(':')[0];
    paper.source ||= paper.paper;
    if(paper.status && !['Preprint','Accepted'].includes(paper.status))throw message('Unsupported publication status.');
    if(paper.status==='Preprint'){
      const id=arxivId(paper.paper);
      if(!id)throw message('Preprints need a public arXiv URL.');
      paper.arxiv='https://arxiv.org/abs/'+id;
    }
    if(paper.imageSource && !paper.imageSource.startsWith('https://') && paper.imageSource!==previous?.imageSource)throw message('A figure source must use HTTPS.');
    if(item.upload){
      unpackImage(item.upload.full);
      unpackImage(item.upload.thumb);
      if(!paper.imageAlt)throw message('Describe the uploaded research figure.');
      if(previous && !previous.localFigure && site.featuredFigures.some(f=>f.paper===paper.id))paper.panelSource=previous.image;
      delete paper.imageKind;
      delete paper.imageSourcePage;
      delete paper.imageSourceType;
      paper.localFigure=true;
      paper.image='figure.webp';
    }else if(!previous || previous.imageKind==='document'){
      paper.image='publication-document.svg';
      paper.imageKind='document';
      paper.imageAlt='Publication details for '+paper.name;
      paper.imageSource='Original CVMI-KU document thumbnail';
    }
    return paper;
  }).sort(byYear);
}

async function stageLibrary(base,destination,papers,old,draft){
  const uploads=new Map(draft.map(d=>[d.id,d.upload]));
  const sources=new Map(old.map(p=>[p.id,p]));
  for(const p of papers){
    const prev=sources.get(p.id);
    if(prev)await cp(folder(base,prev),folder(destination,p),{recursive:true});
    const dir=await writeRecord(destination,p);
    const upload=uploads.get(p.id);
    if(upload){
      await writeFile(join(dir,'thumbnail.webp'),unpackImage(upload.thumb));
      await writeFile(join(dir,'figure.webp'),unpackImage(upload.full));
    }
  }
}

async function payload(request){
  if(request.headers['content-type']!=='application/json')throw message('JSON required.',415);
  const chunks=[];
  let length=0;
  for await(const chunk of request){
    length+=chunk.length;
    if(length>48*1024*1024)throw message('Save a smaller batch of images.',413);
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function startManager({port=4174,base=library,output=join(root,'dist'),work=join(root,'.local'),lookup=importPaper}={}){
  await mkdir(work,{recursive:true});
  const temp=await mkdtemp(join(work,'publication-drafts-'));
  const previews=new Map();
  const verified=new Set();
  let busy=false;
  const config=async()=>{
    const records=await readLibrary(base);
    return {records,revision:revision(records),areas:site.publicationAreas.map(({id,name})=>({id,name})),panels:site.featuredFigures.map(f=>f.paper)};
  };
  async function handle(path,body){
    const current=await readLibrary(base);
    if(path==='/api/import'){
      const record=await lookup(body.query);
      if(record.status==='Preprint')verified.add(arxivId(record.paper));
      const keys=identities(record);
      const match=current.find(p=>[...identities(p)].some(k=>keys.has(k)));
      return {record,duplicate:match?.id};
    }
    if(!['/api/check','/api/preview','/api/save'].includes(path))throw message('Unknown action.',404);
    if(body.revision!==revision(current))throw message('The library changed in another window. Reload before saving.',409);
    const records=normalize(body.records,current);
    validate(records,{requireSix:path!=='/api/check'});
    for(const p of records){
      if(p.status!=='Preprint')continue;
      const id=arxivId(p.paper);
      if(verified.has(id)||current.some(q=>q.id===p.id && arxivId(q.paper)===id && q.status==='Preprint'))continue;
      const result=await lookup(id);
      if(arxivId(result.paper)!==id)throw message('Confirm the public arXiv record.');
      verified.add(id);
    }
    if(path==='/api/check')return {ok:true};
    const key=randomUUID();
    const stage=join(temp,key);
    const draft=join(stage,'records');
    const siteDir=join(stage,'site');
    await stageLibrary(base,draft,records,current,body.records);
    await buildSite({base:draft,dist:siteDir});
    if(path==='/api/preview'){
      previews.set(key,siteDir);
      return {url:'/preview/'+key+'/'};
    }
    if(revision(await readLibrary(base))!==body.revision)throw message('Your draft is out of date. Reload before saving.',409);
    const backup=join(work,'publication-backups',new Date().toISOString().replace(/[:.]/g,'-')+'-'+key.slice(0,8));
    await mkdir(dirname(backup),{recursive:true});
    await rename(base,backup);
    try{
      await rename(draft,base);
      await mkdir(output,{recursive:true});
      const generated=join(output,'assets','papers');
      try{await rename(generated,join(stage,'previous-output'));}catch(e){if(e.code!=='ENOENT')throw e;}
      await cp(siteDir,output,{recursive:true});
    }catch(error){
      try{await rename(base,draft);}catch(e){if(e.code!=='ENOENT')throw e;}
      await rename(backup,base);
      await buildSite({base,dist:output});
      throw error;
    }
    await rm(stage,{recursive:true,force:true}).catch(console.warn);
    return config();
  }
  const server=createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','no-referrer');
    function reply(value,code=200){res.writeHead(code,{'Content-Type':mime['.json']}).end(JSON.stringify(value));}
    async function file(target){
      const data=await readFile(target);
      res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream'}).end(data);
    }
    try{
      if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))throw message('Local requests only.',403);
      const path=new URL(req.url,'http://'+host).pathname;
      if(req.method==='GET'){
        if(path.startsWith('/preview/')){
          const [, ,key,...parts]=path.split('/');
          const dir=previews.get(key);
          if(dir){
            const target=resolve(dir,parts.join('/')||'index.html');
            if(target.startsWith(dir+sep))return await file(target);
          }
          throw message('Preview expired.',404);
        }
        res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
        if(path==='/api/library')return reply(await config());
        if(path==='/')return await file(join(manager,'index.html'));
        if(['/manager.js','/manager.css','/selection.js'].includes(path))return await file(join(manager,path.slice(1)));
        if(/^\/assets\/(lab-logo\.jpg|inter\.woff2|newsreader\.woff2|publication-document\.svg)$/.test(path))return await file(join(assets,path.split('/').at(-1)));
        const match=path.match(/^\/thumb\/(\d{4})\/([a-z0-9-]+)$/);
        if(match)return await file(join(base,match[1],match[2],'thumbnail.webp'));
        throw message('Not found.',404);
      }
      if(req.method!=='POST'||req.headers.origin!=='http://'+host)throw message('Invalid origin.',403);
      if(busy)throw message('A change is in progress. Try again in a moment.',409);
      busy=true;
      try{reply(await handle(path,await payload(req)));}finally{busy=false;}
    }catch(error){
      const status=error.status||(error.code==='ENOENT'?404:400);
      reply({error:error.code?'Could not open or save the local file. Check the manager terminal.':error.message},status);
      if(error.code)console.error(error);
    }
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',ok);});
  return {server,url:'http://127.0.0.1:'+server.address().port+'/',async close(){
    await new Promise(done=>server.close(done));
    await rm(temp,{recursive:true,force:true});
  }};
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const manager=await startManager();
  console.log('CVMI-KU publication manager at '+manager.url);
  process.on('SIGINT',async()=>{await manager.close();process.exit(0);});
}
