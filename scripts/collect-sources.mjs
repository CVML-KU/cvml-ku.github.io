import { mkdir, writeFile } from 'node:fs/promises';
const directory = new URL('../.research/', import.meta.url);
await mkdir(directory, { recursive:true });
const sources = [
  ['gemlab','https://gemlab-vt.github.io/'],
  ['organization','https://raw.githubusercontent.com/CVML-KU/.github/main/profile/README.md'],
  ['dera','https://yonathan-kiflom.github.io/DERA/page/'],
  ['falcon','https://yonathan-kiflom.github.io/FALCON/page/'],
  ['dycon','https://dycon25.github.io/'],
  ['stingbee','https://divs1159.github.io/STING-BEE/'],
  ['trigan','https://raw.githubusercontent.com/MAlshurbaji/TriGAN-SiaMT/main/README.md'],
  ['xssl','https://yonathan-kiflom.github.io/X-SSL/page/'],
  ['tfplg','https://raw.githubusercontent.com/MoshiraAbdalla/TFPLG_VAD/main/README.md'],
  ['iedxray','https://www.nature.com/articles/s41597-026-07263-7'],
  ['survey','https://link.springer.com/article/10.1007/s00521-025-11659-8'],
  ['director','https://www.ku.ac.ae/college-people/naoufel-werghi'],
];
for (let i=0;i<sources.length;i+=4) {
  await Promise.all(sources.slice(i,i+4).map(async ([id,url]) => {
    try {
      const result = await fetch(url,{signal:AbortSignal.timeout(30000)});
      if (!result.ok) throw new Error('HTTP ' + result.status);
      const content = await result.text();
      await writeFile(new URL(id + '.txt',directory),content);
      console.log(id + ': saved ' + content.length + ' characters');
      if (['xssl','tfplg','iedxray','survey','gemlab'].includes(id)) {
        const images = [...content.matchAll(/<img[^>]*>/g)].map((m)=>m[0]);
        console.log(id + ' images: ' + images.slice(0,id === 'gemlab' ? 3 : 12).join('\n'));
        if (id === 'gemlab') console.log('styles: ' + [...content.matchAll(/<link[^>]*>|<style>[\s\S]*?<\/style>/g)].map((m)=>m[0]).join('\n').slice(0,2200));
        if (id === 'tfplg') console.log(content.slice(0,4800));
      }
    } catch(error) { console.log(id + ': ' + error.message); }
  }));
}
