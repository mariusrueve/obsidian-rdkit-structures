/**
 * The RDKit worker. scripts/build.mjs bundles this file, RDKit.js and RDKit's WASM (gzipped) into
 * one script that main.js starts from a Blob URL. Nothing is fetched and no file is read: the
 * engine is fully contained in the plugin's main.js.
 */
import initRDKitModule from '@rdkit/rdkit';
import compressedWasm from 'virtual:rdkit-wasm-gzip';
import type { DrawRequest, WorkerMessage } from '../engine/protocol';
import { Drawer } from './draw';
import { gunzip } from './gunzip';
import { loadRDKit } from './load';

interface WorkerScope {
	onmessage: ((event: MessageEvent<DrawRequest>) => void) | null;
	postMessage(message: WorkerMessage): void;
}

const scope = self as unknown as WorkerScope;

function post(message: WorkerMessage): void {
	scope.postMessage(message);
}

async function start(): Promise<void> {
	let drawer: Drawer;
	try {
		const rdkit = await loadRDKit(initRDKitModule, await gunzip(compressedWasm));
		drawer = new Drawer(rdkit);
	} catch (error) {
		post({ type: 'init-failed', reason: error instanceof Error ? error.message : String(error) });
		return;
	}

	scope.onmessage = ({ data }) => {
		try {
			post({ type: 'result', id: data.id, result: drawer.draw(data.item, data.options) });
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			post({ type: 'result', id: data.id, result: { ok: false, engine: true, message: `RDKit failed: ${message}` } });
		}
	};
	post({ type: 'ready', version: drawer.version });
}

void start();
