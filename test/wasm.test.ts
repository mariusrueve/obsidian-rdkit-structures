import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import initRDKitModule from '@rdkit/rdkit';
import { gunzip } from '../src/worker/gunzip';
import { loadRDKit } from '../src/worker/load';

const require = createRequire(import.meta.url);

void test('RDKit starts from the gzipped WASM the worker embeds', async () => {
	const wasm = readFileSync(require.resolve('@rdkit/rdkit/RDKit_minimal.wasm'));
	// As scripts/worker-build.mjs compresses it, and as worker.ts unpacks it.
	const gzipped = gzipSync(wasm, { level: 9 });
	assert.ok(gzipped.length < 3_000_000, `gzipped WASM is ${gzipped.length} bytes`);
	const unpacked = await gunzip(new Uint8Array(gzipped));
	assert.ok(Buffer.from(unpacked).equals(wasm));
	// The fflate fallback, for platforms without DecompressionStream, gives the same bytes.
	assert.ok(Buffer.from(await gunzip(new Uint8Array(gzipped), { native: false })).equals(wasm));
	const rdkit = await loadRDKit(initRDKitModule, unpacked);
	const mol = rdkit.get_mol('c1ccccc1');
	assert.ok(mol);
	mol.delete();
});
