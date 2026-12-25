import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { library, readLibrary, selected, validate, folder, citation } from './library.mjs';
const root = resolve(import.meta.dirname,'..');
const read = async (path) => readFile(resolve(root,path),'utf8');
const site = JSON.parse(await read('data/site.json'));
const archiveTemplate = await read('src/publications.html');
const shell = await read('src/shell.html');
const home = await read('src/home.html');
const background = await read('src/background.html');
const visionTemplate = await read('src/vision.html');
const escape = (value = '') => String(value).replace(/[&<>"']/g,(character)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
function fill(template,values) {
  return template.replace(/{{(\w+)}}/g,(_,key)=>{
    if (!(key in values)) throw new Error('Missing template value: ' + key);
    return String(values[key]);
  });
}
function icon(name) { return '<svg class="icon" aria-hidden="true"><use href="#' + name + '"/></svg>'; }
function external(url,label,extraClass = '') {
  return '<a class="' + extraClass + '" href="' + escape(url) + '" target="_blank" rel="noopener noreferrer">' + label + '<span class="sr-only"> (opens in a new tab)</span></a>';
}
function authors(paper) {
  return paper.authors.map(escape).join(', ');
}
function resourceLinks(paper) {
  const entries = [
    ['Paper',paper.paper,'file'],
    [paper.pdf?.startsWith('https://arxiv.org/') ? 'arXiv PDF' : 'PDF',paper.pdf,'book'],
    ['GitHub',paper.github,'github'],
    ['Project',paper.project,'globe'],
    ['Dataset',paper.dataset,'database'],['Weights',paper.weights,'layers'],['Demo',paper.demo,'play'],
  ];
  return entries.filter(([,url])=>url).map(([label,url,glyph])=>{
    const content = icon(glyph) + label;
    return external(url,content);
  }).join('');
}
function figure(paper) {
  const alt=escape(paper.imageAlt);
  if(paper.imageKind==='document')return external(paper.paper,'<img src="assets/publication-document.svg" alt="'+alt+'" width="160" height="160" loading="lazy">','pub-figure pub-document');
  const full=paper.localFigure ? 'assets/papers/'+paper.id+'-full.webp' : 'assets/'+paper.image;
  return `<a class="pub-figure" href="${full}" data-figure="${full}" data-caption="${alt}" aria-label="Enlarge ${escape(paper.name)} research figure">
    <img src="assets/papers/${paper.id}.webp" alt="${alt}" loading="lazy" decoding="async">
    <span class="figure-expand">${icon('expand')}</span></a>`;
}
function paperCard(paper,archive=false) {
  const area = site.publicationAreas.find(area=>area.id===paper.area);
  const venue = [paper.venue, paper.year, paper.track].filter(Boolean).join(' ');
  const tags=`<div class="pub-tags"><span class="venue ${area.color}">${escape(venue)}</span>${paper.distinction?'<span class="distinction">'+escape(paper.distinction)+'</span>':''}</div>`;
  const title=`<h3>${external(paper.project || paper.paper,escape(paper.title))}</h3>`;
  const names='<p class="authors">'+authors(paper)+'</p>';
  const bib=archive ? `<details class="citation"><summary>BibTeX</summary>
    <div class="bib-body"><pre><code>${escape(citation(paper))}</code></pre>
    <div><button type="button" data-copy hidden>Copy BibTeX</button><a href="assets/papers/${paper.id}.bib" download>Download .bib</a></div></div></details>` : '';
  return `<article class="pub-card" id="paper-${paper.id}" tabindex="-1" data-paper data-id="${paper.id}" data-area="${paper.area}" data-year="${paper.year}">
    ${figure(paper)}
    <div class="pub-content">${archive ? title+names+tags : tags+title+names}
      <div class="pub-links">${resourceLinks(paper)}${bib}</div>
    </div></article>`;
}
const lab = {
  labName:escape(site.name),
  university:escape(site.university), fullName:escape(site.fullName), location:escape(site.location),
  github:escape(site.github), email:escape(site.email), universityUrl:escape(site.universityUrl)
};
function render(body,title,description,archive=false) {
  const base = '';
  const homeUrl = base + 'index.html';
  const navigation = [['about','About'],['research','Research'],['publications','Publications'],['people','People'],['resources','Resources'],['contact','Contact']]
    .map(([id,label])=>{
      const publications=id==='publications';
      const href=publications?'publications.html':(archive?homeUrl:'')+'#'+id;
      return '<a href="'+href+'" data-section="'+id+'"'+(archive&&publications?' aria-current="page"':'')+'>'+label+'</a>';
    }).join('');
  return fill(shell,{background,body,title:escape(title),description:escape(description),base,home:homeUrl,navigation,...lab,logo:escape(site.logo)});
}
function profileIcon(label) {
  return icon(label==='Google Scholar' ? 'scholar' : label==='GitHub' ? 'github' : 'globe');
}
function peopleCards(people) {
  const roleOrder = ['Principal Investigator','Faculty Member','Postdoctoral Researcher','PhD Student',"Master's Student",'Research Associate'];
  const rank = (person) => roleOrder.indexOf(person.role) < 0 ? roleOrder.length : roleOrder.indexOf(person.role);
  return [...people].sort((a,b)=>rank(a)-rank(b)).map((person)=>{
    const initials = person.name.split(/\s+/).map((part)=>part[0]).slice(0,2).join('');
    const image = person.image ? '<img src="assets/previews/' + escape(person.image) + '.webp" alt="' + escape(person.name) + '" width="88" height="88" loading="lazy">' : '<span class="initials" aria-hidden="true">' + escape(initials) + '</span>';
    const links = person.links.length ? '<div class="person-links">' + person.links.map((link)=>external(link.url,profileIcon(link.label) + escape(link.label))).join('') + '</div>' : '';
    return '<article class="person-card" data-person="' + escape(person.id) + '"><div class="portrait">' + image + '</div><h3>' + escape(person.name) + '</h3><p class="person-role">' + escape(person.role) + '</p>' + links + '</article>';
  }).join('');
}
function alumniList(alumni) {
  if (!alumni.length) return '';
  const entries = alumni.map((person)=>{
    const label = '<span class="alumni-name">' + escape(person.name) + '</span>';
    const name = person.url ? external(person.url,label) : label;
    const affiliation = person.affiliation ? '<span class="alumni-affiliation"><span aria-hidden="true">→ </span><span class="sr-only">Now at </span><span class="alumni-workplace">' + escape(person.affiliation) + '</span></span>' : '';
    const links = (person.links || []).map(link=>external(link.url,
      profileIcon(link.label)+'<span class="sr-only">'+escape(person.name+' on '+link.label)+'</span>'
    )).join('');
    return '<li class="alumni-chip" data-alumnus="' + escape(person.id) + '"><span class="alumni-entry">' + name + affiliation + '</span>' +
      (links ? '<span class="alumni-links">'+links+'</span>' : '') + '</li>';
  }).join('');
  return `<section id="alumni" class="alumni-section" aria-labelledby="alumni-heading">
    <h3 id="alumni-heading">Alumni</h3>
    <ul class="alumni-list" role="list">${entries}</ul>
  </section>`;
}
function waveform() {
  const bars = Array.from({length:101}, (_,i)=>{
    const amplitude = 5 + 80 * Math.sin(i * .0314) ** 2 * (.35 + .65 * Math.cos(i * .13) ** 2);
    const height = amplitude * (.35 + .65 * Math.cos(i * 1.21) ** 2);
    return '<path d="M' + (i*5) + ' ' + (100-height).toFixed(1) + 'v' + (2*height).toFixed(1) + '"/>';
  });
  return '<svg viewBox="-4 0 508 200" aria-hidden="true" stroke="currentColor" stroke-linecap="round" stroke-width="3">' + bars.join('') + '</svg>';
}
const areaCards = site.researchAreas.map((area)=>{
  const id = escape(area.id);
  const focus = area.focus ? '<p class="area-focus">' + escape(area.focus) + '</p>' : '';
  const art = area.id === 'speech-audio' ? waveform() : '';
  const publications = area.publicationArea ? '<a class="area-action" href="publications.html">View publications</a>' : '';
  return `<article class="area-card" data-research-field="${id}">
    <button class="field-toggle" type="button" aria-controls="panel-${id}" hidden>
      ${icon(area.icon)}${escape(area.label || area.name)}<span class="field-marker" aria-hidden="true"></span>
    </button>
    <div class="field-panel" id="panel-${id}">
      <div class="field-art" data-art="${id}" aria-hidden="true">${art}</div>
      <h3>${escape(area.name)}</h3>
      <p>${escape(area.description)}</p>
      ${focus}
      <div class="area-actions">${external(area.source,'Research details','area-action')}${publications}</div>
    </div>
  </article>`;
}).join('');
export async function buildSite({base=library,dist=resolve(root,'dist')}={}) {
  const papers=validate(await readLibrary(base));
  const highlights = site.featuredFigures.map(({paper:id, label, alt, panel},index)=>{
    const paper = papers.find(item=>item.id===id);
    if (!paper || paper.imageKind==='document') throw new Error('Missing featured paper figure: '+id);
    const [,,width,height] = panel;
    return `<a class="study" href="publications.html#paper-${escape(id)}" aria-label="${escape(label)}. View publication for ${escape(paper.name)}">
      <span class="study-image">
        <img src="assets/previews/${escape(id)}-panel.webp" alt="${escape(alt)}" width="${width}" height="${height}">
        ${index===0 ? '<span class="vision-scan" aria-hidden="true"></span>' : ''}
      </span>
      <span class="study-label">${escape(label)}${icon('book')}</span>
    </a>`;
  }).join('');
  const vision = fill(visionTemplate,{highlights});
  const publicationCards=selected(papers).map(p=>paperCard(p)).join('');
  const people=JSON.parse(await read('data/people.json'));
  const alumni=JSON.parse(await read('data/alumni.json'));
  const body=fill(home,{...lab,vision,fieldCount:site.researchAreas.length,areas:areaCards,publicationCards,people:peopleCards(people),alumni:alumniList(alumni)});
  const groups = Map.groupBy(papers,p=>p.year);
  const years = [...groups].map(([year,items])=>
    `<section class="pub-year" aria-labelledby="year-${year}">
      <div class="year-head"><h2 id="year-${year}">${year}</h2><span>${items.length} ${items.length===1?'publication':'publications'}</span></div>
      ${items.map(p=>paperCard(p,true)).join('')}
    </section>`).join('');
  const archive=fill(archiveTemplate,{years});
  // Only referenced artwork and resized portraits belong in the public site.
  const assets = new Set([
    site.logo,'inter.woff2','newsreader.woff2','OFL-Inter.txt','OFL-Newsreader.txt',
    'research-fields.webp','publication-document.svg',
    ...papers.filter(p=>!p.localFigure).map(p=>p.image),
    ...people.filter(p=>p.image).map(p=>'previews/'+p.image+'.webp'),
    ...site.featuredFigures.map(f=>'previews/'+f.paper+'-panel.webp')
  ]);
  await mkdir(resolve(dist,'assets/previews'),{recursive:true});
  for (const file of assets) {
    if (!/^(?:previews\/)?[\w.-]+\.[\w]+$/.test(file)) throw Error('Invalid public asset name '+file);
    await cp(resolve(root,'public/assets',file),resolve(dist,'assets',file));
  }
  const destination=resolve(dist,'assets/papers');
  await mkdir(destination,{recursive:true});
  for(const paper of papers) {
    const dir=folder(base,paper);
    if (paper.imageKind!=='document') {
      await cp(resolve(dir,'thumbnail.webp'),resolve(destination,paper.id+'.webp'));
      if(paper.localFigure)await cp(resolve(dir,'figure.webp'),resolve(destination,paper.id+'-full.webp'));
    }
    await writeFile(resolve(destination,paper.id+'.bib'),citation(paper));
  }
  for(const file of ['styles.css','app.js'])await cp(resolve(root,'src',file),resolve(dist,file));
  await writeFile(resolve(dist,'index.html'),render(body,'CVMI-KU — Computer Vision and Machine Intelligence Lab','Computer vision and machine intelligence research at Khalifa University. Explore our research, publications, people, and resources.'));
  await writeFile(resolve(dist,'publications.html'),render(archive,'Publications — CVMI-KU','Browse CVMI-KU research by year, with figures, papers, code and BibTeX citations.',true));
  await writeFile(resolve(dist,'.nojekyll'),'');
  return {papers:papers.length,profiles:people.length};
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {papers,profiles}=await buildSite();
  console.log('Built CVMI-KU locally with 6 homepage selections, '+papers+' archived papers and '+profiles+' profiles.');
}
