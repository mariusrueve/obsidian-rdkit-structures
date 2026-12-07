// Writes a self-contained HTML page that starts the real worker bundle from a Blob URL, exactly as
// main.js does, draws a few structures and reports the results in the page. Open it in a browser:
//   node scripts/browser-smoke.mjs <out-dir>   ->   <out-dir>/smoke.html
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWorker } from './worker-build.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.resolve(process.argv[2] ?? path.join(root, '.dev-vault'));
const source = await buildWorker(root);

const palette = { foreground: [0, 0, 0], elements: { 8: [1, 0, 0], 7: [0, 0, 1] }, highlight: [0.48, 0.42, 0.95, 0.4] };
const options = { palette, compact: false, stereoAnnotations: false, scale: 1 };
const requests = [
	{ notation: 'smiles', input: 'CC(=O)Oc1ccccc1C(=O)O', highlight: '[CX3](=O)[OX2H1]', properties: ['formula', 'mw'] },
	{ notation: 'smarts', input: '[CX3](=O)[OX2H1]' },
	{ notation: 'reaction', input: 'CCO.CC(=O)O>[H+]>CCOC(C)=O' },
	{ notation: 'smiles', input: 'CC(C' },
].map((item, i) => ({ id: i + 1, item, options }));

const html = `<!doctype html><meta charset="utf-8"><title>RDKit worker smoke test</title>
<body><h1>RDKit worker smoke test</h1><pre id="log">starting…</pre><div id="drawings"></div>
<script type="text/plain" id="worker-source">${source.replaceAll('</script', '<\\/script')}</script>
<script>
const log = (line) => { document.getElementById('log').textContent += '\\n' + line; };
const t0 = performance.now();
const url = URL.createObjectURL(new Blob([document.getElementById('worker-source').textContent], { type: 'text/javascript' }));
const worker = new Worker(url);
const requests = ${JSON.stringify(requests)};
const results = [];
worker.onerror = (e) => { log('WORKER ERROR: ' + e.message); document.body.dataset.done = 'error'; };
worker.onmessage = ({ data }) => {
  if (data.type === 'ready') { log('ready: RDKit ' + data.version + ' in ' + Math.round(performance.now() - t0) + ' ms'); for (const r of requests) worker.postMessage(r); return; }
  if (data.type === 'init-failed') { log('INIT FAILED: ' + data.reason); document.body.dataset.done = 'error'; return; }
  const r = data.result;
  results.push(r);
  log('#' + data.id + ' ' + (r.ok ? 'ok svg=' + r.svg.length + ' highlight=' + r.highlight + ' props=' + JSON.stringify(r.properties) : 'error: ' + r.message + ' @' + r.position));
  if (r.ok) { const div = document.createElement('div'); div.style.display = 'inline-block'; div.style.margin = '8px'; div.append(new DOMParser().parseFromString(r.svg, 'image/svg+xml').documentElement); document.getElementById('drawings').append(div); }
  if (results.length === requests.length) { log('done in ' + Math.round(performance.now() - t0) + ' ms'); document.body.dataset.done = 'ok'; }
};
</script>`;
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'smoke.html'), html);
console.log(path.join(out, 'smoke.html'));
