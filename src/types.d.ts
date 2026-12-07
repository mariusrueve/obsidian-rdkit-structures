/** WASM files are bundled as bytes by esbuild's `binary` loader (scripts/build.mjs). */
declare module '*.wasm' {
	const bytes: Uint8Array;
	export default bytes;
}

/** The worker script, built and embedded by scripts/build.mjs. */
declare module 'virtual:rdkit-worker' {
	export const WORKER_SOURCE: string;
}
