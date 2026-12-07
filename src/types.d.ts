/** RDKit's WASM, gzipped and embedded as bytes by scripts/worker-build.mjs. */
declare module 'virtual:rdkit-wasm-gzip' {
	const gzipped: Uint8Array;
	export default gzipped;
}

/** The worker script, built and embedded by scripts/build.mjs. */
declare module 'virtual:rdkit-worker' {
	export const WORKER_SOURCE: string;
}
