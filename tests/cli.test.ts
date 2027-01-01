import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';

const key='lak_synthetic_cli_test_key_never_a_real_secret';
const baseEnv:NodeJS.ProcessEnv={PATH:'',...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot,windir:process.env.windir}:{})};
const main=new URL('../src/main.ts',import.meta.url);
function pathOf(url:URL){return process.platform==='win32'?decodeURIComponent(url.pathname.slice(1).replaceAll('/','\\')):decodeURIComponent(url.pathname);}
async function freePort(){
  const server=createServer();
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const address=server.address();assert.ok(address&&typeof address!=='string');const port=address.port;
  await new Promise<void>(resolve=>server.close(()=>resolve()));return port;
}
test('CLI help and headless startup require own dedicated key, without printing it',()=>{
  const result=spawnSync(process.execPath,[pathOf(main),'--help'],{env:baseEnv,encoding:'utf8',timeout:3000});
  assert.equal(result.status,0);assert.match(result.stdout,/--config/);
  const denied=spawnSync(process.execPath,[pathOf(main)],{env:baseEnv,encoding:'utf8',timeout:3000});
  assert.equal(denied.status,1);assert.match(denied.stderr,/interactive terminal|LAK_ACCESS_KEY/);
});
test('actual CLI entry uses explicit config, loopback and supplied key only, then exits cleanly',{timeout:7000},async(t)=>{
  const d=await mkdtemp(join(tmpdir(),'lak-cli-'));t.after(()=>rm(d,{recursive:true,force:true}));
  const config=join(d,'config.local.json');await writeFile(config,JSON.stringify({providers:{ollamaLocal:false}}));
  const port=await freePort();
  const child=spawn(process.execPath,[pathOf(main),'--config',config,'--port',String(port)],{env:{...baseEnv,LAK_ACCESS_KEY:key},stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';
  child.stdout.on('data',p=>stdout+=p);child.stderr.on('data',p=>stderr+=p);
  const exited=new Promise<number|null>(resolve=>child.once('exit',resolve));
  t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill();});
  for(let i=0;i<100&&!stdout.includes('Dashboard:');i++){if(child.exitCode!==null)break;await sleep(30);}
  assert.match(stdout,/Dashboard: http:\/\/127\.0\.0\.1:/);assert.equal(stdout.includes(key),false);assert.equal(stderr.includes(key),false);
  const r=await fetch('http://127.0.0.1:'+port+'/api/status',{headers:{Authorization:'Bearer '+key}});
  assert.equal(r.status,200);const s=await r.json();assert.equal(s.localInferenceEnabled,false);assert.equal(s.runtime.version,'0.6.0-alpha.1');
  const catalog=await (await fetch('http://127.0.0.1:'+port+'/v1/models',{headers:{Authorization:'Bearer '+key}})).json();
  assert.ok(catalog.data.every((m:any)=>m.id.startsWith('demo:')||m.id.startsWith('studio:')));
  child.kill('SIGTERM');const exit=await exited;
  if(process.platform!=='win32')assert.equal(exit,0);
});
