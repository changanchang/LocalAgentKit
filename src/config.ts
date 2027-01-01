import { lstat, open } from 'node:fs/promises';
import { constants } from 'node:fs';

export type AttestedLocalConfig = false | { modelAlias:string;trustedLocalSingleModel:true };
export interface RuntimeConfig {
  port: number;
  idleTimeoutMs: number;
  totalTimeoutMs: number;
  maxConcurrent: number;
  maxBodyBytes: number;
  maxOutputChars: number;
  providers: { ollamaLocal: boolean; llamacppLocal:AttestedLocalConfig; mlxLocal:AttestedLocalConfig };
  clientOrigins: readonly string[];
}
export const defaultConfig: Readonly<RuntimeConfig> = Object.freeze({
  port:8318,idleTimeoutMs:30_000,totalTimeoutMs:120_000,maxConcurrent:4,maxBodyBytes:256*1024,maxOutputChars:64*1024,
  providers:Object.freeze({ollamaLocal:false,llamacppLocal:false,mlxLocal:false}),clientOrigins:Object.freeze([])
});
export class ConfigError extends Error { constructor(message:string){super(message);this.name='ConfigError';} }
function object(value:unknown,label:string):Record<string,unknown>{
  if(!value || typeof value!=='object' || Array.isArray(value) || Object.getPrototypeOf(value)!==Object.prototype)throw new ConfigError(label+' must be an object.');
  return value as Record<string,unknown>;
}
function fields(v:Record<string,unknown>,allowed:readonly string[],label:string){
  if(Object.keys(v).some(k=>!allowed.includes(k)))throw new ConfigError(label+' contains unsupported fields (credentials, hosts and executable paths are not supported).');
}
function int(value:unknown,name:string,min:number,max:number,def:number){
  if(value===undefined)return def;
  if(typeof value!=='number'|| !Number.isSafeInteger(value)||value<min||value>max)throw new ConfigError(name+' must be an integer between '+min+' and '+max+'.');
  return value;
}
/** Explicit separate local browser frontends only; no wildcard/nonlocal origins. */
export function parseClientOrigins(value:unknown=undefined):string[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>8)throw new ConfigError('clientOrigins must be an array of at most eight explicit loopback origins.');
  const out=new Set<string>();
  for(const origin of value){
    if(typeof origin!=='string'||!/^http:\/\/(127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(origin))throw new ConfigError('Only exact http://127.0.0.1:PORT or http://localhost:PORT browser origins are allowed.');
    let parsed:URL;try{parsed=new URL(origin);}catch{throw new ConfigError('Browser origin is not a valid local URL.');}
    if(parsed.origin!==origin||Number(parsed.port)<1024||Number(parsed.port)>65535)throw new ConfigError('Browser origins require a canonical port between 1024 and 65535.');
    out.add(origin);
  }
  return [...out];
}
export function parseConfig(input:unknown={}):RuntimeConfig {
  const v=object(input,'Configuration');
  fields(v,['port','idleTimeoutMs','totalTimeoutMs','maxConcurrent','maxBodyBytes','maxOutputChars','providers','clientOrigins'],'Configuration');
  const p=v.providers===undefined?{}:object(v.providers,'Providers');
  fields(p,['ollamaLocal','llamacppLocal','mlxLocal'],'Providers');
  if(p.ollamaLocal!==undefined&&typeof p.ollamaLocal!=='boolean')throw new ConfigError('providers.ollamaLocal must be boolean.');
  function attested(name:'llamacppLocal'|'mlxLocal'):AttestedLocalConfig{
    if(p[name]===undefined||p[name]===false)return false;
    const local=object(p[name],'providers.'+name);
    fields(local,['modelAlias','trustedLocalSingleModel'],'providers.'+name);
    if(local.trustedLocalSingleModel!==true||typeof local.modelAlias!=='string'||! /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/.test(local.modelAlias)||/\.gguf$/i.test(local.modelAlias)||(name==='mlxLocal'&&local.modelAlias.includes('.')))throw new ConfigError(name+' requires an exact non-path modelAlias and trustedLocalSingleModel:true.');
    return {modelAlias:local.modelAlias,trustedLocalSingleModel:true};
  }
  const config:RuntimeConfig={
    port:int(v.port,'port',1024,65535,defaultConfig.port),
    idleTimeoutMs:int(v.idleTimeoutMs,'idleTimeoutMs',1000,180_000,defaultConfig.idleTimeoutMs),
    totalTimeoutMs:int(v.totalTimeoutMs,'totalTimeoutMs',1000,900_000,defaultConfig.totalTimeoutMs),
    maxConcurrent:int(v.maxConcurrent,'maxConcurrent',1,8,defaultConfig.maxConcurrent),
    maxBodyBytes:int(v.maxBodyBytes,'maxBodyBytes',4096,1_048_576,defaultConfig.maxBodyBytes),
    maxOutputChars:int(v.maxOutputChars,'maxOutputChars',1024,262144,defaultConfig.maxOutputChars),
    providers:{ollamaLocal:p.ollamaLocal===true,llamacppLocal:attested('llamacppLocal'),mlxLocal:attested('mlxLocal')},clientOrigins:parseClientOrigins(v.clientOrigins)
  };
  if(config.totalTimeoutMs<config.idleTimeoutMs)throw new ConfigError('Total timeout must be at least the idle timeout.');
  validateRuntimeConfigPorts(config);
  return config;
}
export function validateRuntimeConfigPorts(config:RuntimeConfig):void{
  const reserved=[config.providers.ollamaLocal?11434:0,config.providers.llamacppLocal?8080:0,config.providers.mlxLocal?8081:0];
  if(reserved.includes(config.port))throw new ConfigError("Gateway port conflicts with an enabled local runtime.");
}
export async function loadConfig(path?:string):Promise<RuntimeConfig> {
  if(!path)return parseConfig();
  // Only open an explicitly supplied file. No auto-discovery of user or vendor config.
  try {
    const before=await lstat(path);
    if(!before.isFile()||before.size>65536)throw new ConfigError('Config must be a regular, non-symlink JSON file of at most 64 KiB.');
    const file=await open(path,constants.O_RDONLY|(constants.O_NONBLOCK??0)|(constants.O_NOFOLLOW??0));
    try{
      const info=await file.stat();
      if(!info.isFile()||info.size>65536)throw new ConfigError('Config must be a regular JSON file of at most 64 KiB.');
      const bytes=Buffer.alloc(65537);let position=0;
      while(position<bytes.length){
        const {bytesRead}=await file.read(bytes,position,bytes.length-position,position);
        if(!bytesRead)break;
        position+=bytesRead;
      }
      if(position>65536)throw new ConfigError('Config is too large.');
      return parseConfig(JSON.parse(bytes.subarray(0,position).toString('utf8')));
    }finally{await file.close();}
  }catch(e){if(e instanceof ConfigError)throw e;throw new ConfigError('Could not read valid local configuration JSON.');}
}
export function parseCli(argv:string[]):{configPath?:string;port?:number;help:boolean} {
  const result:{configPath?:string;port?:number;help:boolean}={help:false};
  for(let i=0;i<argv.length;i++){
    const a=argv[i];
    if(a==='--help'||a==='-h'){result.help=true;continue;}
    if(a==='--port'&&result.port===undefined&&/^\d+$/.test(argv[i+1]??'')){
      result.port=int(Number(argv[++i]),'port',1024,65535,8318);continue;
    }
    if(a==='--config'&&!result.configPath&&argv[i+1]&&!argv[i+1].startsWith('-')){
      result.configPath=argv[++i];continue;
    }
    throw new ConfigError('Usage: npm start -- [--port 8318] [--config config.local.json]');
  }
  return result;
}
