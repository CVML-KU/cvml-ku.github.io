import {arxivId,doiId} from './library.mjs';

function plain(value=''){
  const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
  return value.replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(raw,id)=>{
    if(!id.startsWith('#'))return Object.hasOwn(entities,id)?entities[id]:raw;
    return String.fromCodePoint(id[1]==='x'?parseInt(id.slice(2),16):Number(id.slice(1)));
  }).replace(/\s+/g,' ').trim();
}
export function parseArxiv(html,id){
  const meta={};
  for(const [,field,value] of html.matchAll(/<meta\s+name="citation_(\w+)"\s+content="([^"]*)"/gi)){
    (meta[field]??=[]).push(plain(value));
  }
  if(meta.arxiv_id?.[0]!==id)throw Error('Could not verify this arXiv record.');
  const url='https://arxiv.org/abs/'+id;
  return {
    title:meta.title?.[0],authors:meta.author?.map(a=>a.split(', ').reverse().join(' '))||[],
    year:Number(meta.date?.[0]?.slice(0,4)),month:Number(meta.date?.[0]?.slice(5,7))||undefined,
    venue:'arXiv',status:'Preprint',type:'misc',
    paper:url,arxiv:url,source:url
  };
}
export function parseCrossref(message,doi){
  if(message.DOI?.toLowerCase()!==doi.toLowerCase())throw Error('Crossref returned a different DOI.');
  const venueFull=plain(message['container-title']?.[0] || message.event?.name);
  const type=({'proceedings-article':'inproceedings','journal-article':'article','book-chapter':'incollection'})[message.type]||'misc';
  if(message.type==='posted-content')throw Error('Use the public arXiv URL for preprints.');
  const date=message['published-print']||message.published||message.issued||message['published-online'];
  const year=date?.['date-parts']?.[0]?.[0];
  const short=type==='inproceedings' && /\(([A-Z][A-Za-z0-9&-]{1,15})\)$/.exec(venueFull);
  const venue=short ? short[1] : venueFull.replace(new RegExp('^'+year+'\\s+|\\s+'+year+'$','g'),'');
  return {
    title:plain(message.title?.[0]),authors:(message.author||[]).map(a=>plain(a.name||[a.given,a.family,a.suffix].filter(Boolean).join(' '))).filter(Boolean),
    year,month:date?.['date-parts']?.[0]?.[1]??null,venue,venueFull,type,doi:message.DOI,
    paper:'https://doi.org/'+message.DOI,source:'https://api.crossref.org/works/'+message.DOI
  };
}
export async function importPaper(input,request=fetch){
  if(typeof input!=='string'||input.length>500)throw Error('Enter a DOI or arXiv ID.');
  const doi=doiId(input), id=arxivId(input)||arxivId(doi?.replace(/^10\.48550\/arxiv\./i,''));
  if(!doi && !id)throw Error('Use a DOI, doi.org link, arXiv ID or arXiv URL.');
  const url=id?'https://arxiv.org/abs/'+id:'https://api.crossref.org/works/'+encodeURIComponent(doi).replace('%2F','/');
  let response;
  try{
    response=await request(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'CVMI-KU-Publication-Manager/1.0'}});
  }catch{throw Error('Could not reach '+(id?'arXiv':'Crossref')+'. Check your connection or enter the paper manually.');}
  if(!response.ok)throw Error('Metadata lookup failed (HTTP '+response.status+'). Check the identifier or enter the paper manually.');
  const result=id?parseArxiv(await response.text(),id):parseCrossref((await response.json()).message,doi);
  if(!result.title)throw Error('No title returned. Please enter the paper manually.');
  result.name=result.title.split(':')[0].trim();
  return result;
}
