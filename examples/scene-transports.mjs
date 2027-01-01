// Same fictional request and receipt via two transports. Only trusted demo fixtures.
import { request as httpRequest } from 'node:http';

export async function embeddedPreview(input) {
  // Direct source entry keeps this checkout runnable before build/install. In an
  // installed application use: import { createLocalAgentKit } from 'localagentkit';
  const { createLocalAgentKit } = await import('../src/sdk.ts');
  const kit = await createLocalAgentKit();
  try {
    const models = await kit.listModels();
    if (!models.some(m => m.id === 'demo:echo' && m.simulated)) throw new Error('Missing demo');
    const result = await kit.generate(input);
    if (result.model !== 'demo:echo' || !result.simulated || result.finishReason !== 'stop') {
      throw new Error('Unexpected model or incomplete result');
    }
    return { model: result.model, simulated: true, text: result.text };
  } finally { await kit.close(); }
}

// The example owns its server and port. Never take an arbitrary URL, follow
// redirects, or forward these keys to a URL supplied by a client.
function localJson(port, path, key, payload) {
  return new Promise((resolve, reject) => {
    const body = payload === undefined ? undefined : JSON.stringify(payload);
    const req = httpRequest({
      hostname: '127.0.0.1', port, path, agent: false,
      method: body === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    }, res => {
      const chunks = []; let length = 0;
      res.on('error', reject);
      res.on('data', chunk => {
        length += chunk.length;
        if (length > 32768) { req.destroy(new Error('Oversized local reply')); return; }
        chunks.push(chunk);
      });
      res.on('end', () => {
        try {
          if (res.statusCode < 200 || res.statusCode > 299) throw new Error('Local request rejected');
          resolve({ json: JSON.parse(Buffer.concat(chunks).toString()), headers: res.headers });
        } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function callAsWritingApp(port, applicationKey, input) {
  const { json: models } = await localJson(port, '/v1/models', applicationKey);
  if (models.data?.length !== 1 || models.data[0].id !== 'demo:echo') throw new Error('Unexpected app scope');
  const { json: result, headers } = await localJson(port, '/v1/chat/completions', applicationKey, input);
  if (headers['x-localagentkit-mode'] !== 'simulated' || result.model !== 'demo:echo' ||
      result.choices?.[0]?.finish_reason !== 'stop' || typeof result.choices[0].message?.content !== 'string') {
    throw new Error('Unexpected completion');
  }
  return { model: result.model, simulated: true, text: result.choices[0].message.content };
}

export async function gatewayPreview(input) {
  // Disposable bootstrap only. An existing app uses its administrator-issued
  // application key and does not need this part or any gateway source import.
  const { createGateway } = await import('../src/http/server.ts');
  const gateway = createGateway({port: 0});
  const port = await gateway.start();
  try {
    const { json: issued } = await localJson(port, '/api/clients', gateway.key, {
      modelId: 'demo:echo', ttlSeconds: 300,
      policy: { label: 'scene-card', maxConcurrent: 1, maxRequestsTotal: 1 },
    });
    if (typeof issued.key !== 'string' || !issued.key.startsWith('lak_client_')) throw new Error('No app key');
    return await callAsWritingApp(port, issued.key, input);
  } finally { await gateway.close(); }
}
