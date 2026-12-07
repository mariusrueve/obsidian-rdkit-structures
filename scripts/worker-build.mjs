// Pass 1 of the build: src/worker/worker.ts + RDKit.js + RDKit's WASM (gzipped) -> one script.
import { readFile } from 'node:fs/promises';
import { builtinModules, createRequire } from 'node:module';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import esbuild from 'esbuild';

const require = createRequire(import.meta.url);

/**
 * `virtual:rdkit-wasm-gzip`: RDKit's 7.5 MB WASM, gzipped to about 2.4 MB. Uncompressed it would
 * make main.js larger than the 5 MB per-file limit of Obsidian Sync's Standard plan.
 */
const compressedWasm = {
	name: 'rdkit-wasm-gzip',
	setup(build) {
		build.onResolve({ filter: /^virtual:rdkit-wasm-gzip$/ }, () => ({
			path: require.resolve('@rdkit/rdkit/RDKit_minimal.wasm'),
			namespace: 'rdkit-wasm-gzip',
		}));
		build.onLoad({ filter: /.*/, namespace: 'rdkit-wasm-gzip' }, async (args) => ({
			// mtime 0 is fixed by zlib, so the same WASM always gives the same bytes.
			contents: gzipSync(await readFile(args.path), { level: 9 }),
			loader: 'binary',
		}));
	},
};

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
		plugins: [compressedWasm],
		// RDKit's Node-only code paths; never reached in a browser worker, so left unresolved.
		external: [...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
		logLevel: 'warning',
	});
	const file = result.outputFiles[0];
	if (!file) throw new Error('worker build produced no output');
	return file.text;
}
