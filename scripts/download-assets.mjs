import { readFile, writeFile, mkdir } from 'node:fs/promises';
import {readLibrary} from './library.mjs';
const root = new URL('../',import.meta.url);
const destination = new URL('public/assets/',root);
await mkdir(destination,{ recursive:true });
const publications = await readLibrary();
const people = JSON.parse(await readFile(new URL('data/people.json',root)));
const assets = [...new Map([...publications,...people]
  .filter((item)=>item.image && !item.localFigure && /^https:\/\//.test(item.imageSource || '') && item.imageSourceType!=='pdf-figure')
  .map((item)=>[item.image,{name:item.image,url:item.imageSource}])).values()];
let previousManifest=[];
try { previousManifest=JSON.parse(await readFile(new URL('asset-sources.json',destination),'utf8')); } catch {}
const manifest = new Map(previousManifest.map((asset)=>[asset.name,asset]));
for (let i=0;i<assets.length;i+=4) {
  const results = await Promise.allSettled(assets.slice(i,i+4).map(async ({name,url}) => {
    const response = await fetch(url,{signal:AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error(name + ': HTTP ' + response.status);
    const type = response.headers.get('content-type') || '';
    if (!type.startsWith('image/')) throw new Error(name + ': unexpected content type ' + type);
    const content = new Uint8Array(await response.arrayBuffer());
    await writeFile(new URL(name,destination),content);
    console.log(name + ': ' + content.length + ' bytes');
    return {name,url,bytes:content.length};
  }));
  for (const result of results) {
    if (result.status === 'fulfilled') manifest.set(result.value.name,result.value);
    else { console.error(result.reason.message); process.exitCode = 1; }
  }
}
const headers = {'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'};
const css = await (await fetch('https://fonts.googleapis.com/css2?family=Inter:wght@400..800&display=swap',{headers})).text();
const url = css.split('/* latin */').at(-1).match(/url\((https:[^)]+)\)/)?.[1];
if (!url) throw new Error('Missing Latin font URL');
const font = await fetch(url);
if (!font.ok) throw new Error('Font download failed');
await writeFile(new URL('inter.woff2',destination),new Uint8Array(await font.arrayBuffer()));
const license = await fetch('https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt');
if (!license.ok) throw new Error('Font license download failed');
await writeFile(new URL('OFL-Inter.txt',destination),await license.text());
await writeFile(new URL('asset-sources.json',destination),JSON.stringify([...manifest.values()],null,2)+'\n');
console.log('Font, license, and asset attribution manifest saved.');
