import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const output=resolve(root,'dist');
import {readLibrary,library,folder,validate,citation,selected} from './library.mjs';
const papers=validate(await readLibrary());
const people=JSON.parse(await readFile(resolve(root,'data/people.json')));
const alumni=JSON.parse(await readFile(resolve(root,'data/alumni.json')));
const site=JSON.parse(await readFile(resolve(root,'data/site.json')));
assert.equal(site.name,'CVMI-KU');
assert.equal(new Set(papers.map((paper)=>paper.id)).size,papers.length,'Duplicate publications');
assert.equal(new Set(papers.map((paper)=>paper.title.toLowerCase().replace(/[^a-z0-9]/g,''))).size,papers.length,'Duplicate publication titles');
assert.equal(new Set(people.map((person)=>person.id)).size,people.length,'Duplicate people');
assert.equal(new Set(alumni.map((person)=>person.id)).size,alumni.length,'Duplicate alumni');
const localImage=/^[a-zA-Z0-9._-]+$/;
assert.equal(site.featuredFigures.length,4,'The homepage grid needs four figures');
assert.equal(new Set(site.featuredFigures.map(item=>item.paper)).size,site.featuredFigures.length,'Duplicate featured publication');
for(const {paper,label,alt,panel} of site.featuredFigures){
  const source=papers.find(item=>item.id===paper);
  assert(source && source.imageKind!=='document','Missing original figure for '+paper);
  assert(label.trim() && alt.trim(),'Missing figure description for '+paper);
  assert(panel.length===4 && panel.every(Number.isInteger) && panel[0]>=0 && panel[1]>=0 && panel[2]>0 && panel[3]>0,'Invalid panel coordinates for '+paper);
}
assert.equal(new Set(site.researchAreas.map((area)=>area.id)).size,site.researchAreas.length,'Duplicate research fields');
for(const area of site.researchAreas){
  for(const key of ['id','name','description','tags','icon','color','source'])assert(area[key],'Missing research field '+key);
  assert.equal(new URL(area.source).protocol,'https:');
  if(area.publicationArea)assert(site.publicationAreas.some((group)=>group.id===area.publicationArea),'Unknown linked publication group');
}
for(const paper of papers){
  for(const key of ['id','title','year','venue','area','authors','image','imageAlt','paper','source'])assert(paper[key],'Missing '+key+' for '+paper.id);
  assert(Array.isArray(paper.authors) && paper.authors.length,'Missing authors for '+paper.id);
  assert(Number.isInteger(paper.year) && paper.year>=1900,'Invalid year');
  assert(!/submitted|under review/i.test(paper.status || ''),'Submitted work must have a verified arXiv record and be labelled as a preprint');
  if(paper.venue==='arXiv'){
    assert.equal(new URL(paper.paper).hostname,'arxiv.org','Preprint has no arXiv record');
    assert.equal(paper.status,'Preprint','arXiv work should have a Preprint label');
  }
  assert(site.publicationAreas.some((area)=>area.id===paper.area),'Unknown publication group');
  assert(localImage.test(paper.image),'Unsafe image path');
  assert.equal((await readFile(resolve(folder(library,paper),'citation.bib'),'utf8')).replaceAll('\r\n','\n'),citation(paper),'Stale source citation for '+paper.id);
  assert.equal(await readFile(resolve(output,'assets/papers',paper.id+'.bib'),'utf8'),citation(paper));
  for(const key of ['paper','pdf','arxiv','github','project','dataset','weights','demo','source'])if(paper[key])assert.equal(new URL(paper[key]).protocol,'https:','Invalid external URL');
  if(paper.pdf)assert.notEqual(paper.pdf,paper.paper,'Duplicate Paper and PDF links for '+paper.id);
  assert((await stat(resolve(output,'assets',paper.localFigure?'papers/'+paper.id+'-full.webp':paper.image))).size>0,'Missing publication figure');
}
for(const person of people){
  for(const key of ['id','name','role','links','source'])assert(person[key],'Missing '+key+' for '+person.id);
  for(const link of person.links)assert.equal(new URL(link.url).protocol,'https:');
  if(person.image){
    assert(localImage.test(person.image));
    await stat(resolve(output,'assets/previews',person.image+'.webp'));
    await assert.rejects(stat(resolve(output,'assets',person.image)),{code:'ENOENT'},'Original portrait in output');
  }
}
for(const person of alumni){
  for(const key of ['id','name'])assert(person[key],'Missing alumni '+key);
  if(person.placeholder!==undefined)assert.equal(typeof person.placeholder,'boolean','Invalid alumni placeholder flag');
  assert(person.placeholder || !people.some((member)=>member.id===person.id),'Alumnus also appears in the current team');
  if(person.url)assert.equal(new URL(person.url).protocol,'https:','Invalid alumni profile URL');
  for(const link of person.links || []){
    assert(link.label,'Missing alumni link label for '+person.id);
    assert.equal(new URL(link.url).protocol,'https:','Invalid alumni link for '+person.id);
  }
}
async function htmlFiles(directory){
  const result=[];
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const path=resolve(directory,entry.name);
    if(entry.isDirectory())result.push(...await htmlFiles(path));
    else if(path.endsWith('.html'))result.push(path);
  }
  return result;
}
const pages=await htmlFiles(output);
let links=0;
for(const path of pages){
  const html=await readFile(path,'utf8');
  assert(!/{{\w+}}/.test(html),'Unresolved template');
  assert.equal((html.match(/<h1[ >]/g)||[]).length,1,'Exactly one main heading');
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map((match)=>match[1]);
  assert.equal(ids.length,new Set(ids).size,'Duplicate HTML IDs');
  assert(html.includes('<main id="main">') && html.includes('<html lang="en">'),'Missing accessible page structure');
  for(const [,raw] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
    const value=raw.replaceAll('&amp;','&');
    if(/^(https?:|mailto:|data:)/.test(value))continue;
    const [pathname,hash]=value.split('#');
    assert(!pathname.startsWith('/'),'Root-relative path breaks project-site hosting: '+value);
    const file=pathname.split('?')[0];
    const target=file ? resolve(dirname(path),file.endsWith('/') ? file+'index.html' : file) : path;
    assert(target.startsWith(output+sep),'Asset outside output');
    await stat(target).catch(()=>{throw new Error('Broken local reference: '+value+' in '+path);});
    if(hash && target.endsWith('.html')){
      const content=target===path ? html : await readFile(target,'utf8');
      assert(content.includes('id="'+hash+'"'),'Broken fragment '+value);
    }
    links++;
  }
}
for (const family of ['Inter','Newsreader']) {
  const font=await readFile(resolve(output,'assets',family.toLowerCase()+'.woff2'));
  assert.equal(font.subarray(0,4).toString(),'wOF2',family+' is not WOFF2');
  await stat(resolve(output,'assets','OFL-'+family+'.txt'));
}
await stat(resolve(output,'assets/research-fields.webp'));
assert.equal(pages.length,2,'Only the homepage and publications archive should be public');
for(const [name,records] of [['index',selected(papers)],['publications',papers]]){
  const html=await readFile(resolve(output,name+'.html'),'utf8');
  assert.deepEqual([...html.matchAll(/data-paper data-id="([^"]+)"/g)].map(m=>m[1]),records.map(p=>p.id));
  assert(!html.includes('localhost:') && !html.includes('127.0.0.1:'));
}
await stat(resolve(output,'.nojekyll'));
console.log('Validated '+pages.length+' pages, '+links+' local references, '+papers.length+' unique publications, content metadata, profile data, relative paths, figures, and WOFF2 fonts.');
