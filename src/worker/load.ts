import type initRDKitModule from '@rdkit/rdkit';
import type { MainModule } from '@rdkit/rdkit';

/**
 * Start RDKit from WASM bytes already in memory. This RDKit.js build ignores Emscripten's
 * `wasmBinary` option and would fetch "RDKit_minimal.wasm" next to the script, which does not
 * exist for a Blob-URL worker. The `instantiateWasm` hook hands it the module directly instead,
 * so RDKit never touches the network or the file system.
 */
export function loadRDKit(init: typeof initRDKitModule, wasm: Uint8Array): Promise<MainModule> {
	return new Promise<MainModule>((resolve, reject) => {
		init({
			instantiateWasm(imports: WebAssembly.Imports, receive: (instance: WebAssembly.Instance) => void) {
				WebAssembly.instantiate(wasm as Uint8Array<ArrayBuffer>, imports).then(({ instance }) => receive(instance), reject);
				return {};
			},
			print: () => undefined,
			printErr: () => undefined,
		}).then(resolve, reject);
	});
}
