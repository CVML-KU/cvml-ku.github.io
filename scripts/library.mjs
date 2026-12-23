import {readFile, readdir, writeFile, mkdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {createHash} from 'node:crypto';
import {newestFirst} from '../manager/selection.js';

export const root = resolve(import.meta.dirname,'..');
export const library = join(root,'data','publications');
export const site = JSON.parse(await readFile(join(root,'data/site.json'),'utf8'));
export const folder = (base,p) => join(base,String(p.year),p.id);
export const byYear = (a,b) => b.year-a.year || a.title.localeCompare(b.title,'en');
export const selected = papers => papers.filter(p=>p.featured).sort((a,b)=>newestFirst(a,b)||a.featured-b.featured);
export const revision = papers => createHash('sha256').update(JSON.stringify(papers)).digest('hex');
export const json = value => JSON.stringify(value,null,2)+'\n';

export async function readLibrary(base=library) {
  const papers=[];
  for (const year of await readdir(base,{withFileTypes:true})) {
    if (!year.isDirectory()) continue;
    const dir=join(base,year.name);
    for (const entry of await readdir(dir,{withFileTypes:true})) {
      if (!entry.isDirectory()) continue;
      const file=join(dir,entry.name,'metadata.json');
      const p=JSON.parse(await readFile(file,'utf8'));
      if (p.id!==entry.name || String(p.year)!==year.name) throw Error('Mismatched year or ID in '+file);
      papers.push(p);
    }
  }
  return papers.sort(byYear);
}

export function arxivId(value='') {
  return /^(?:https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/|arxiv:\s*)?(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z-]+)?\/\d{7})(?:v\d+)?(?:\.pdf)?(?:[?#].*)?$/i.exec(value.trim())?.[1];
}
export function doiId(value='') {
  return /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s?#]+)(?:[?#].*)?$/i.exec(value.trim())?.[1];
}

export const resources=['paper','pdf','github','project','dataset','weights','demo','arxiv','source'];
export const types=['article','inproceedings','incollection','misc'];
const titleKey=title=>title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function identities(p) {
  const keys=['title:'+titleKey(p.title)];
  for(const url of [p.paper,p.pdf,p.arxiv,p.doi].filter(Boolean)){
    const id=arxivId(url), doi=doiId(url);
    keys.push(id?'arxiv:'+id.toLowerCase():doi?'doi:'+doi.toLowerCase():'link:'+url.replace(/\/$/,''));
  }
  return new Set(keys);
}
export function validate(papers,{requireSix=true}={}) {
  const seen=new Map();
  const ids=new Set();
  const fail=message=>{throw new Error(message)};
  for(const p of papers){
    const label=p.name||p.id||'New publication';
    if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(p.id||'') || /^(con|prn|aux|nul|com\d|lpt\d)$/.test(p.id)) fail('Invalid paper ID for '+label);
    if(ids.has(p.id)) fail('Duplicate paper ID '+p.id);
    ids.add(p.id);
    for(const key of ['title','venue','name','source','paper','image','imageAlt']){
      if(typeof p[key]!=='string' || !p[key].trim()) fail(label+' needs a value for '+key);
    }
    if(!Array.isArray(p.authors)||!p.authors.length||!p.authors.every(a=>typeof a==='string'&&a.trim()))fail(label+' needs an ordered author list');
    if(!Number.isInteger(p.year)||p.year<1900||p.year>2100)fail('Check the year for '+label);
    if(p.month!=null && (!Number.isInteger(p.month)||p.month<1||p.month>12))fail('Check the month for '+label);
    if(!site.publicationAreas.some(a=>a.id===p.area)||!types.includes(p.type))fail('Check the research area and citation type for '+label);
    if(!/^[\w-]+\.(?:jpg|jpeg|webp|png)$/i.test(p.image) && p.image!=='publication-document.svg')fail('Invalid figure for '+label);
    if((p.imageKind==='document')!==(p.image==='publication-document.svg'))fail('Inconsistent thumbnail for '+label);
    for(const key of resources){
      if(!p[key])continue;
      const url=URL.parse(p[key]);
      if(!url||url.protocol!=='https:'||url.username||url.password)fail('Enter an HTTPS URL for '+label+' ('+key+')');
    }
    if(p.doi && !/^10\.\d{4,9}\/[^\s?#]+$/.test(p.doi)) fail('Invalid DOI for '+label);
    if(p.arxiv && !arxivId(p.arxiv))fail('Invalid arXiv record for '+label);
    if(p.pdf===p.paper)fail('Remove the repeated PDF link for '+label);
    if(/under\s*review|submitted|in submission/i.test([p.status,p.venue,p.track].join(' ')))fail('Only public papers may be listed. Use arXiv for a public preprint.');
    if(p.venue.toLowerCase()==='arxiv' || p.status==='Preprint'){
      if(p.venue!=='arXiv'||p.status!=='Preprint'||!arxivId(p.paper)||p.type!=='misc'||p.track)fail('A preprint needs its public arXiv URL and the arXiv venue.');
    }
    for(const key of identities(p)){
      if(seen.has(key))fail('Duplicate of '+seen.get(key)+'. Edit the existing record to keep its links.');
      seen.set(key,label);
    }
  }
  for(const {paper} of site.featuredFigures)if(!papers.some(p=>p.id===paper && p.imageKind!=='document'))fail(paper+' supplies a homepage figure. Change featuredFigures in data/site.json first.');
  const chosen=papers.filter(p=>p.featured).sort((a,b)=>a.featured-b.featured);
  if(requireSix && (chosen.length!==6 || chosen.some((p,i)=>p.featured!==i+1)))fail('Select six papers for the homepage before saving.');
  return papers;
}

function latex(str){
  return String(str).replace(/[\\{}%$&#_^~]/g,c=>({'\\':'\\textbackslash{}','^':'\\textasciicircum{}','~':'\\textasciitilde{}'}[c]||'\\'+c));
}
export function citation(p){
  const fields={title:'{'+latex(p.title)+'}',author:p.authors.map(latex).join(' and ')};
  const venue=latex(p.venueFull || [p.venue,p.track].filter(Boolean).join(' '));
  if(p.type==='article') fields.journal=venue;
  else if(p.type!=='misc') fields.booktitle=venue;
  else if(p.venue!=='arXiv') fields.howpublished=venue;
  fields.year=p.year;
  if(p.doi)fields.doi=p.doi.replace(/[{}\\]/g,encodeURIComponent);
  const id=arxivId(p.arxiv||p.paper);
  if(id){fields.eprint=id;fields.archivePrefix='arXiv';}
  fields.url=p.paper.replace(/[{}\\]/g,encodeURIComponent);
  return '@'+p.type+'{cvmi-'+p.id+',\n'+Object.entries(fields).map(([k,v])=>'  '+k+' = {'+v+'}').join(',\n')+'\n}\n';
}
export async function writeRecord(base,p){
  const dir=folder(base,p);
  await mkdir(dir,{recursive:true});
  await writeFile(join(dir,'metadata.json'),json(p));
  await writeFile(join(dir,'citation.bib'),citation(p));
  return dir;
}
