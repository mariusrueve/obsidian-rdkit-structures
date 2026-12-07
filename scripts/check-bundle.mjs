// Guards the promises the README makes about main.js: no dynamic code, no HTML injection, no
// network endpoints. Run after `npm run build`; CI fails the build if any check fails.
import { readFile, stat } from 'node:fs/promises';

const source = await readFile('main.js', 'utf8');
const failures = [];
const forbid = (label, pattern) => {
	const hits = source.match(pattern);
	if (hits) failures.push(`${label}: ${hits.length}× ${JSON.stringify(hits[0])}`);
};
forbid('eval', /[^\w.$]eval\s*\(/g);
forbid('new Function', /new\s+Function\s*\(/g);
forbid('innerHTML/outerHTML assignment', /\.(?:inner|outer)HTML\s*=/g);
forbid('insertAdjacentHTML', /insertAdjacentHTML/g);
forbid('document.write', /document\.write/g);
forbid('fetch/XHR/WebSocket to a URL', /(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(\s*["'`]https?:/g);
forbid('http(s) URL', /["'`]https?:\/\/[^"'`\s]+/g);

const { size } = await stat('main.js');
const mb = size / 1024 / 1024;
if (mb > 16) failures.push(`main.js is ${mb.toFixed(1)} MB (limit 16 MB)`);

if (failures.length) {
	console.error(`main.js check failed:\n  ${failures.join('\n  ')}`);
	process.exit(1);
}
console.log(`main.js check passed (${mb.toFixed(1)} MB): no eval, no Function constructor, no HTML injection, no URLs.`);
