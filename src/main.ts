import { createGateway } from './http/server.ts';
import { ConfigError, loadConfig, parseCli, validateRuntimeConfigPorts } from './config.ts';
import { VERSION } from './version.ts';
import { createConfiguredLocalAdapters } from './local-runtimes.ts';

try {
  const cli=parseCli(process.argv.slice(2));
  if(cli.help){
    console.log('Usage: npm start -- [--port 8318] [--config config.local.json]');
    console.log('Default: only simulated models; candidate CLIs checked on PATH without executing.');
    console.log('Local-only runtimes require explicit opt-in and their specific protocol/attestation gates.');
  } else {
    const config=await loadConfig(cli.configPath);
    if(cli.port!==undefined)config.port=cli.port;
    validateRuntimeConfigPorts(config);
    const suppliedKey=process.env.LAK_ACCESS_KEY;
    if(!suppliedKey&&!process.stdout.isTTY)throw new ConfigError('Launch in an interactive terminal or provide a dedicated LAK_ACCESS_KEY environment variable.');
    if(suppliedKey&&suppliedKey.length<24)throw new ConfigError('LAK_ACCESS_KEY must be at least 24 characters.');
    // Only reviewed, explicitly enabled factories are constructed.
    const localInferenceAdapters=await createConfiguredLocalAdapters(config);
    const app=createGateway({...config,key:suppliedKey,localInferenceAdapters});
    const actualPort=await app.start();
    console.log('LocalAgentKit '+VERSION+' · '+(localInferenceAdapters.length?'local-only inference opt-in / 已选择仅本地推理':'simulated preview / 模拟预览'));
    console.log('Dashboard: http://127.0.0.1:'+actualPort+'/');
    console.log('Base URL:  http://127.0.0.1:'+actualPort+'/v1');
    if(!suppliedKey)console.log('Local administrator key (this run only / 管理密钥，仅本次运行): '+app.key);
    else console.log('Using configured local administrator key (not printed).');
    console.log('Account/CLI generation remains disabled. No tools or implicit provider routing.');
    if(localInferenceAdapters.length)console.log('Explicit local runtimes: '+localInferenceAdapters.map(a=>a.id).join(', ')+'; live protocol gates still apply.');
    let stopping=false;
    const stop=async()=>{if(stopping)return;stopping=true;await app.close();};
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
  }
}catch(e){
  console.error(e instanceof ConfigError?e.message:'Unable to start LocalAgentKit. Check the port, Node version and local configuration.');
  process.exitCode=1;
}
