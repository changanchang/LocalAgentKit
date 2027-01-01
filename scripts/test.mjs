// Explicit test files avoid shell glob differences across operating systems.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const dir=new URL('../tests/',import.meta.url);
const files=readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&e.name.endsWith('.test.ts')).map(e=>fileURLToPath(new URL(e.name,dir))).sort();
if(!files.length){console.error('No test files found.');process.exitCode=1;}
else {
  const result=spawnSync(process.execPath,['--test',...files],{stdio:'inherit',shell:false});
  process.exitCode=result.status??1;
}
