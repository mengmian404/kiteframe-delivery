// Always assemble a fresh directory from individual, known inputs.
// The participant needs no reference code, tests, browser driver or results.
import {copyFile, mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const base='test-output';
await mkdir(base,{recursive:true});
const dir=await mkdtemp(join(base,'starter-'));
for (const folder of ['starter','licenses']) await mkdir(join(dir,folder));
for (const file of [
  'BRIEF.md','PROVENANCE.md','server.mjs','starter/index.html','package-lock.json',
  'licenses/THREE.txt','licenses/PLAYWRIGHT-CORE.txt','licenses/PLAYWRIGHT-DEPS.txt',
  'licenses/PLAYWRIGHT-NOTICE.txt'
]) await copyFile(file,join(dir,file));
const manifest=JSON.parse(await readFile('package.json','utf8'));
manifest.scripts={start:manifest.scripts.starter,starter:manifest.scripts.starter};
await writeFile(join(dir,'package.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(dir);
