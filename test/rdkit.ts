import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import initRDKitModule from '@rdkit/rdkit';
import type { MainModule } from '@rdkit/rdkit';
import { loadRDKit as load } from '../src/worker/load';

const require = createRequire(import.meta.url);
let module: Promise<MainModule> | undefined;

/** The real RDKit.js build, started the same way the worker starts it, once per test process. */
export function loadRDKit(): Promise<MainModule> {
	module ??= load(initRDKitModule, readFileSync(require.resolve('@rdkit/rdkit/RDKit_minimal.wasm')));
	return module;
}
