// Optional maintenance step. Builds and local previews do not require ImageMagick.
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {readLibrary,library,folder} from './library.mjs';
const root = resolve(import.meta.dirname,'..');
const assets = resolve(root,'public/assets');
const destination = resolve(assets,'previews');
const load = async (name)=>JSON.parse(await readFile(resolve(root,'data',name+'.json'),'utf8'));
const papers = await readLibrary();
const {featuredFigures} = await load('site');
for(const paper of papers){
  if (paper.imageKind==='document') continue;
  const dir=folder(library,paper);
  const image=paper.localFigure?resolve(dir,'figure.webp'):resolve(assets,paper.image);
  execFileSync('magick',[image,'-auto-orient','-thumbnail','600x450>','-strip','-quality','90',resolve(dir,'thumbnail.webp')]);
}
const records=await load('people');
const images = new Set(records.map(record=>record.image).filter(name=>name && /^[\w-]+\.(png|jpe?g|webp)$/i.test(name)));
await mkdir(destination,{recursive:true});
for (const image of images) {
  if (!existsSync(resolve(assets,image)) && existsSync(resolve(destination,image+'.webp'))) continue;
  execFileSync('magick',[
    resolve(assets,image),'-auto-orient','-thumbnail','288x288>','-strip','-quality','88',
    resolve(destination,image+'.webp')
  ]);
}
// Extract the individual panels at native resolution, preserving the source pixels.
for (const {paper, panel:[left,top,width,height]} of featuredFigures) {
  const source = papers.find(item=>item.id===paper);
  if (!source || source.imageKind==='document') throw new Error('Missing figure for '+paper);
  execFileSync('magick',[
    resolve(assets,source.panelSource || source.image),'-crop',width+'x'+height+'+'+left+'+'+top,'+repage',
    '-strip','-define','webp:lossless=true',resolve(destination,paper+'-panel.webp')
  ]);
}
console.log('Generated '+images.size+' thumbnails and '+featuredFigures.length+' figure panels.');
