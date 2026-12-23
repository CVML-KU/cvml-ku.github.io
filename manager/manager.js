import {newestFirst} from './selection.js';
const $=selector=>document.querySelector(selector);
const form=$('#edit-form'), editor=$('#editor');
const field=key=>form.elements.namedItem(key);
const months=new Intl.DateTimeFormat('en',{month:'long'});
for(let i=0;i<12;i++)field('month').add(new Option(months.format(new Date(2000,i,1)),i+1));
const buttons=['#preview','#save','#add','#importer button','#apply','#remove'];
let state,records,order,editing,upload,dirty=false,busy=false;
const textFields=['name','title','venue','venueFull','track','type','area','status','doi','distinction','paper','source','github','project','pdf','arxiv','weights','demo','dataset','imageAlt','imageSource','summary','overview'];
const nameOf=p=>p.name||p.title;
const thumbnail=p=>p?.upload?.thumb || (p?.id && p.imageKind!=='document' && p.image?'/thumb/'+(p.originalYear||p.year)+'/'+p.id:'/assets/publication-document.svg');
function node(tag,text,cls){
  const element=document.createElement(tag);
  if(text!=null)element.textContent=text;
  if(cls)element.className=cls;
  return element;
}
function tell(message,error=false){
  const el=editor.open?$('#edit-message'):$('#message');
  el.textContent=message;
  el.classList.toggle('error',error);
}
async function api(name,body){
  const response=await fetch('/api/'+name,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Unable to complete this action.');
  return result;
}
function setBusy(value){
  busy=value;
  for(const selector of buttons)$(selector).disabled=value;
  $('#save').disabled=value||!dirty;
  $('#records').inert=value;
  $('#close').disabled=$('#cancel').disabled=value;
}
async function run(fn,progress=''){
  if(busy)return;
  setBusy(true);
  tell(progress);
  try{await fn();}catch(err){tell(err.message,true);}
  finally{setBusy(false);}
}
function confirmAction(title,question,label){
  const dialog=$('#confirm');
  $('#confirmation').textContent=title;
  $('#question').textContent=question;
  $('#yes').textContent=label;
  dialog.returnValue='';
  dialog.showModal();
  return new Promise(done=>{
    $('#yes').onclick=()=>dialog.close('yes');
    $('#no').onclick=()=>dialog.close('no');
    dialog.onclose=()=>done(dialog.returnValue==='yes');
  });
}
function load(data){
  state=data;
  records=data.records.map(p=>({...p,originalYear:p.year}));
  order=records.filter(p=>p.featured).sort((a,b)=>a.featured-b.featured).map(p=>p.id);
  dirty=false;
  $('#review').hidden=true;
  $('#dirty').textContent='';
  $('#message').textContent='';
  field('area').replaceChildren(new Option('Choose an area',''),...data.areas.map(a=>new Option(a.name,a.id)));
  render();
}
function draft(list=records){
  return {revision:state.revision,records:list.map(p=>({...p,featured:order.indexOf(p.id)+1}))};
}
function changed(message){
  dirty=true;
  $('#save').disabled=busy;
  $('#dirty').textContent='Unsaved changes';
  $('#review').hidden=true;
  tell(message);
  render();
}
function star(p){
  if(order.includes(p.id))order=order.filter(id=>id!==p.id);
  else if(order.length<6)order.push(p.id);
  else return tell('Six papers are already featured. Unstar one to make room.',true);
  changed(order.length===6?'Selection ready to preview.':'Select '+(6-order.length)+' more to fill the homepage.');
}
function render(){
  const metrics=$('#metrics');
  metrics.replaceChildren();
  for(const [value,label] of [[records.length,'Publications'],[records.filter(p=>p.status==='Preprint').length,'Preprints'],[records.filter(p=>p.imageKind==='document').length,'Missing figures'],[order.length+' / 6','On homepage']]){
    const item=node('div');
    item.append(node('strong',value),node('span',label));
    metrics.append(item);
  }
  const query=$('#find').value.trim().toLowerCase();
  const mode=$('#filter').value;
  const body=$('#records');
  body.replaceChildren();
  const list=records.filter(p=>(!query||[p.id,p.title,p.name,p.venue,p.doi,...p.authors].join(' ').toLowerCase().includes(query))&&
    (!mode||mode==='featured'&&order.includes(p.id)||mode==='missing'&&p.imageKind==='document'||mode==='preprint'&&p.status==='Preprint'));
  if(mode==='featured')list.sort((a,b)=>newestFirst(a,b)||order.indexOf(a.id)-order.indexOf(b.id));
  for(const p of list){
    const row=node('tr');
    row.dataset.id=p.id;
    function cell(content,cls){
      const td=node('td',null,cls);
      td.append(content);row.append(td);return td;
    }
    const position=order.indexOf(p.id);
    const button=node('button',position<0?'☆':'★','star');
    button.setAttribute('aria-label','Feature '+nameOf(p));
    button.setAttribute('aria-pressed',String(position>=0));
    button.onclick=()=>{star(p);body.querySelector('[data-id="'+p.id+'"] .star')?.focus({preventScroll:true});};
    cell(button,'feature');
    const entry=node('div',null,'entry');
    const photo=node('img');
    photo.alt=p.imageKind==='document'?'Missing figure':'';
    photo.src=thumbnail(p);photo.loading='lazy';
    const info=node('div');
    info.append(node('b',p.title),node('small',p.authors.join(', ')));
    entry.append(photo,info);
    cell(entry,'publication');
    cell([p.venue,p.track].filter(Boolean).join(' '),'venue');
    cell(String(p.year),'year');
    cell(node('span',p.status||'Published',p.status==='Preprint'?'preprint':'published'),'status');
    const links=['paper','pdf','github','project','dataset','demo','weights'].filter(k=>p[k]);
    const count=cell(String(links.length),'count');count.title=links.join(', ');
    const edit=node('button','Edit','edit');
    edit.setAttribute('aria-label','Edit '+nameOf(p));
    edit.onclick=()=>showEditor(p);
    cell(edit,'actions-cell');
    body.append(row);
  }
  $('#empty').hidden=!!list.length;
}
function showEditor(p=null,imported=null){
  editing=p;
  upload=p?.upload;
  form.reset();
  const data=imported||p||{};
  for(const key of textFields)field(key).value=data[key]||'';
  field('type').value=data.type||'inproceedings';
  field('id').value=p?.id||'';
  field('id').readOnly=!!p;
  field('year').value=data.year||new Date().getFullYear();
  field('month').value=data.month||'';
  field('authors').value=(data.authors||[]).join('\n');
  if(data.imageKind==='document'){
    field('imageAlt').value='';
    field('imageSource').value='';
  }
  $('#picture').src=thumbnail(p);
  $('#form-title').textContent=p?'Edit publication':imported?'Review imported paper':'Add publication';
  $('#remove').hidden=!p;
  $('#edit-message').textContent='';
  editor.showModal();
  field('title').focus();
  field('title').setSelectionRange(0,0);
  editor.scrollTop=0;
  statusFields();
}
function statusFields(){
  const pre=field('status').value==='Preprint';
  field('venue').readOnly=pre;
  field('type').disabled=pre;
  if(pre){
    field('venue').value='arXiv';field('type').value='misc';
    field('track').value='';field('venueFull').value='';
  }else if(field('venue').value==='arXiv'){
    field('venue').value='';field('type').value='inproceedings';
    field('arxiv').value||=field('paper').value;
  }
}
field('status').onchange=statusFields;
$('#importer').onsubmit=event=>{
  event.preventDefault();
  run(async()=>{
    const {record,duplicate}=await api('import',{query:$('#identifier').value.trim()});
    const match=records.find(p=>p.id===duplicate||p.title.toLowerCase()===record.title.toLowerCase()||
        (record.doi && p.doi?.toLowerCase()===record.doi.toLowerCase())||(record.arxiv && [p.paper,p.arxiv].includes(record.arxiv)));
    tell('');
    if(match){
      if(record.doi && match.status==='Preprint'){
        const ok=await confirmAction('Update existing preprint?',nameOf(match)+' is already in the library. Review the new publication details while retaining its ID, figure and resources.','Review update');
        if(!ok)return tell('Import cancelled.');
        showEditor(match,{...match,...record,name:match.name,status:'',arxiv:match.arxiv||match.paper});
      }else{
        showEditor(match);
        tell('Already in the library. This is the existing record with its saved author names.');
      }
    }else showEditor(null,record);
  },'Looking up the publication…');
};
$('#add').onclick=()=>showEditor();
$('#close').onclick=$('#cancel').onclick=()=>editor.close();
editor.oncancel=e=>{if(busy)e.preventDefault();};
$('#remove').onclick=async()=>{
  if(state.panels.includes(editing.id))return tell('This paper supplies a homepage research figure. Update featuredFigures in data/site.json before removing it.',true);
  if(!await confirmAction('Remove publication?',editing.title+' will leave the draft. Save changes to apply this removal.','Remove from draft'))return;
  order=order.filter(id=>id!==editing.id);
  records=records.filter(p=>p.id!==editing.id);
  editor.close();
  changed('Removed from the draft.');
};
function webp(bitmap,max,quality){
  const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/webp',quality);
}
$('#upload').onchange=()=>run(async()=>{
  const file=$('#upload').files[0];
  if(!file)return;
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>16*1024*1024)throw Error('Choose a JPEG, WebP or PNG up to 16 MB.');
  const bitmap=await createImageBitmap(file);
  upload={full:webp(bitmap,4096,.98),thumb:webp(bitmap,600,.93)};
  bitmap.close();
  $('#picture').src=upload.thumb;
  field('imageAlt').value='';field('imageSource').value='';
  field('imageAlt').focus();
  tell('Describe the new figure before applying.');
});
$('#reset-image').onclick=()=>{
  $('#upload').value='';upload=editing?.upload;
  $('#picture').src=thumbnail(editing);
  for(const key of ['imageAlt','imageSource'])field(key).value=editing?.imageKind==='document'?'':editing?.[key]||'';
};
form.onsubmit=event=>{
  event.preventDefault();
  run(async()=>{
    const p={...editing};
    for(const key of textFields)p[key]=field(key).value.trim();
    p.name||=p.title.split(':')[0];
    p.id=editing?.id || field('id').value.trim() || p.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,65).replace(/^-|-$/g,'') || 'paper-'+Date.now();
    p.source||=p.paper;
    p.year=Number(field('year').value);
    p.month=Number(field('month').value)||undefined;
    p.authors=field('authors').value.split(/\r?\n/).map(a=>a.trim()).filter(Boolean);
    if(p.status==='Preprint')p.arxiv=p.paper;
    if(upload){
      p.upload=upload;p.image='figure.webp';delete p.imageKind;
    }else if(!editing)p.imageKind='document';
    const next=records.filter(item=>item!==editing).concat(p).sort((a,b)=>b.year-a.year||a.title.localeCompare(b.title,'en'));
    await api('check',draft(next));
    records=next;
    editor.close();
    $('#identifier').value='';
    changed('Draft updated. Preview the site or save your changes.');
  },'Checking the record…');
};
$('#find').oninput=render;
$('#filter').onchange=render;
$('#preview').onclick=()=>run(async()=>{
  const {url}=await api('preview',draft());
  $('#view-home').href=url;
  $('#view-archive').href=url+'publications.html';
  $('#review').hidden=false;
  tell('Preview ready. Changes have not been saved.');
  $('#review').scrollIntoView({block:'nearest'});
},'Building a private preview…');
$('#save').onclick=async()=>{
  if(order.length!==6)return tell('Select six homepage papers before saving.',true);
  if(!await confirmAction('Save publication changes?',records.length+' papers will be saved locally and the site rebuilt. A backup of the previous records will be kept.','Save changes'))return;
  run(async()=>{
    load(await api('save',draft()));
    tell('Changes saved. The local site is up to date.');
  },'Saving the library…');
};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
run(async()=>load(await api('library')),'Opening library…');
