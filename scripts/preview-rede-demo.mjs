// Ambiente de apresentação. Dashboard original e controle interno em abas distintas.
// Nenhum arquivo do frontend é alterado: VITE_API_BASE_URL é aplicado só ao processo.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
const root = fileURLToPath(new URL('../', import.meta.url));
const filhos = [];
let servidor;
function iniciar(cmd, args, cwd, env = process.env) {
  const filho = spawn(cmd, args, { cwd, env, stdio: 'inherit' });
  filhos.push(filho); filho.on('error', encerrar);
  return filho;
}
function encerrar(erro) {
  if (erro instanceof Error) console.error(erro);
  servidor?.close();
  for (const filho of filhos) filho.kill('SIGTERM');
  process.exit(erro instanceof Error ? 1 : 0);
}
process.on('SIGTERM', encerrar); process.on('SIGINT', encerrar);
let porta = 4173;
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--port') porta = Number(process.argv[++i]);
}
if (!Number.isInteger(porta) || porta < 1 || porta > 65535) throw new Error('Porta inválida');
const api = iniciar('java', ['-jar', 'target/api-jardim-sentinela-0.0.1-SNAPSHOT.jar',
  '--spring.profiles.active=simulacao,demonstracao', '--server.port=18080',
  '--spring.datasource.url=jdbc:h2:mem:demo-rede', '--spring.h2.console.enabled=false'], root + 'api-jardim-sentinela');
api.on('exit', code => { if (code) encerrar(new Error(`API encerrou com ${code}`)); });
async function aguardar(url) {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url, {signal: AbortSignal.timeout(1000)})).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  encerrar(new Error('Serviço não iniciou: ' + url));
}
await aguardar('http://127.0.0.1:18080/teste');
const vite = iniciar(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
  root + 'frontend', {...process.env, VITE_API_BASE_URL: '/'});
vite.on('exit', code => { if (code) encerrar(new Error(`Frontend encerrou com ${code}`)); });
await aguardar('http://127.0.0.1:5173/');
const controle = readFileSync(root + 'scripts/demo-control.html');
servidor = createServer((req, res) => {
  const caminho = req.url || '/';
  if (caminho === '/controle' || caminho === '/controle/') {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'}); res.end(controle); return;
  }
  const apiPath = caminho.startsWith('/api/');
  // O gateway da apresentação encaminha somente leituras aos endpoints sintéticos.
  // Nunca há fallback para a base real quando a simulação está vazia ou falha.
  if (apiPath && !caminho.startsWith('/api/demo/') && !caminho.startsWith('/api/jardins')) {
    res.writeHead(404); res.end('Rota fora da apresentação'); return;
  }
  if (apiPath && !caminho.startsWith('/api/demo/') && req.method !== 'GET') {
    res.writeHead(405); res.end(); return;
  }
  const destino = caminho.startsWith('/api/jardins') ? caminho.replace('/api/jardins', '/api/demo/jardins') : caminho;
  const upstream = httpRequest({host:'127.0.0.1', port:apiPath ? 18080 : 5173, path:destino, method:req.method,
    headers:{accept:req.headers.accept || '*/*', ...(req.headers['content-type'] ? {'content-type':req.headers['content-type']} : {})}}, resposta => {
      res.writeHead(resposta.statusCode || 502, resposta.headers); resposta.pipe(res);
    });
  upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end('Serviço de apresentação indisponível'); });
  req.pipe(upstream);
});
servidor.listen(porta, '127.0.0.1', () => console.log(`Apresentação pronta. Dashboard: http://127.0.0.1:${porta}/ · Controle: /controle`));
