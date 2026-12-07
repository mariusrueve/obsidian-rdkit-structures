import { gunzipSync } from 'fflate';

/**
 * Unzip gzipped bytes: with the platform's DecompressionStream where there is one (fast, native),
 * otherwise with fflate (iOS before 16.4 has no DecompressionStream).
 */
export async function gunzip(bytes: Uint8Array, { native = true }: { native?: boolean } = {}): Promise<Uint8Array> {
	if (native && typeof DecompressionStream === 'function') {
		try {
			const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'));
			return new Uint8Array(await new Response(stream).arrayBuffer());
		} catch {
			// Fall through to fflate.
		}
	}
	return gunzipSync(bytes);
}
