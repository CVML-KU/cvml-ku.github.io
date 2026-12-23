import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {library,readLibrary,validate,citation,folder} from './library.mjs';
const papers=validate(await readLibrary());
for(const paper of papers)await writeFile(join(folder(library,paper),'citation.bib'),citation(paper));
console.log('Refreshed '+papers.length+' publication citations.');
