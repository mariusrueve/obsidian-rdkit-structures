// Pass 1 of the build: src/worker/worker.ts + RDKit.js + RDKit's WASM (as bytes) -> one script.
import { builtinModules } from 'node:module';
import path from 'node:path';
import esbuild from 'esbuild';

/** Returns the worker script as a string. */
export async function buildWorker(root) {
	const result = await esbuild.build({
		entryPoints: [path.join(root, 'src/worker/worker.ts')],
		bundle: true,
		write: false,
		format: 'iife',
		platform: 'browser',
		target: 'es2022',
		minify: true,
		legalComments: 'none',
		loader: { '.wasm': 'binary' },
		// RDKit's Node-only code paths; never reached in a browser worker, so left unresolved.
		external: [...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
		logLevel: 'warning',
	});
	const file = result.outputFiles[0];
	if (!file) throw new Error('worker build produced no output');
	return file.text;
}
