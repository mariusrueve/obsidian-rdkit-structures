/**
 * The main-thread side of the engine. It starts the worker on first use, sends one drawing at a
 * time, and replaces the worker when a drawing times out or the worker crashes, so one pathological
 * structure can never freeze Obsidian or poison later drawings.
 */
import type { DrawItem, DrawOptions, DrawRequest, DrawResult, WorkerMessage } from './protocol';

/** What the host needs from a worker. A browser `Worker` satisfies it, and so does the test fake. */
export interface WorkerLike {
	onmessage: ((event: { data: WorkerMessage }) => void) | null;
	onerror: ((event: unknown) => void) | null;
	postMessage(message: DrawRequest): void;
	terminate(): void;
}

export interface HostOptions {
	/** Milliseconds one drawing may take; read for every drawing, so settings apply at once. */
	timeout: () => number;
	/** Milliseconds RDKit may take to start (compiling ~7.5 MB of WASM on a phone takes a while). */
	startupTimeout?: number;
}

interface Engine {
	worker: WorkerLike;
	ready: Promise<void>;
	/** Rejects `ready` if the engine is stopped while it is still starting. */
	abort: (error: Error) => void;
	pending?: { id: number; settle: (result: DrawResult) => void };
}

export class EngineHost {
	private engine: Engine | undefined;
	private queue: Promise<unknown> = Promise.resolve();
	private nextId = 1;
	private disposed = false;
	/** Set when RDKit cannot start at all; cleared by `restart()`. */
	private startFailure: string | undefined;
	private version: string | undefined;

	constructor(
		private readonly spawn: () => WorkerLike,
		private readonly options: HostOptions,
	) {}

	/** The RDKit version, once the engine has started. */
	get rdkitVersion(): string | undefined {
		return this.version;
	}

	/** Draw one structure. Drawings run one at a time, in call order. */
	draw(item: DrawItem, options: DrawOptions): Promise<DrawResult> {
		const run = this.queue.then(() => this.run(item, options));
		this.queue = run.catch(() => undefined);
		return run;
	}

	/** Stop the current worker; the next drawing starts a fresh one. */
	restart(): void {
		this.startFailure = undefined;
		this.stop({ ok: false, engine: true, message: 'The drawing engine was restarted' });
	}

	dispose(): void {
		this.disposed = true;
		this.stop({ ok: false, engine: true, message: 'The plugin was unloaded' });
	}

	private async run(item: DrawItem, options: DrawOptions): Promise<DrawResult> {
		if (this.disposed) return { ok: false, engine: true, message: 'The plugin was unloaded' };
		if (this.startFailure) return { ok: false, engine: true, message: this.startFailure };

		const engine = this.engine ?? this.start();
		try {
			await engine.ready;
		} catch (error) {
			// Stopped from outside (restart, unload) while starting: not a failure of RDKit itself.
			if (this.engine !== engine) return { ok: false, engine: true, message: 'The drawing engine was restarted' };
			this.startFailure = `RDKit could not start: ${error instanceof Error ? error.message : String(error)}`;
			this.stop();
			return { ok: false, engine: true, message: this.startFailure };
		}
		if (this.engine !== engine) return { ok: false, engine: true, message: 'The drawing engine was restarted' };

		const id = this.nextId++;
		const timeout = this.options.timeout();
		return new Promise<DrawResult>((resolve) => {
			const timer = window.setTimeout(() => {
				// The worker is stuck inside RDKit; the only way out is a new worker.
				this.stop();
				resolve({ ok: false, engine: true, message: `Drawing took longer than ${formatSeconds(timeout)}` });
			}, timeout);
			engine.pending = {
				id,
				settle: (result) => {
					window.clearTimeout(timer);
					engine.pending = undefined;
					resolve(result);
				},
			};
			engine.worker.postMessage({ id, item, options });
		});
	}

	private start(): Engine {
		const worker = this.spawn();
		let onReady: () => void = () => undefined;
		let onFail: (error: Error) => void = () => undefined;
		const ready = new Promise<void>((resolve, reject) => {
			onReady = resolve;
			onFail = reject;
		});
		const startupTimer = window.setTimeout(
			() => onFail(new Error('it took too long to start')),
			this.options.startupTimeout ?? 30_000,
		);
		// Callers await `ready`; this only keeps an unawaited rejection from being reported.
		ready.catch(() => undefined);
		const engine: Engine = {
			worker,
			ready,
			abort: (error) => {
				window.clearTimeout(startupTimer);
				onFail(error);
			},
		};

		worker.onmessage = ({ data }) => {
			switch (data.type) {
				case 'ready':
					window.clearTimeout(startupTimer);
					this.version = data.version;
					onReady();
					break;
				case 'init-failed':
					window.clearTimeout(startupTimer);
					onFail(new Error(data.reason));
					break;
				case 'result':
					if (engine.pending?.id === data.id) engine.pending.settle(data.result);
					break;
			}
		};
		worker.onerror = (event) => {
			window.clearTimeout(startupTimer);
			const message = errorMessage(event);
			onFail(new Error(message));
			if (this.engine === engine) {
				this.stop({ ok: false, engine: true, message: `The drawing engine crashed: ${message}` });
			}
		};

		this.engine = engine;
		return engine;
	}

	/** Terminate the current worker, settling its in-flight drawing with `result` if given. */
	private stop(result?: DrawResult): void {
		const engine = this.engine;
		this.engine = undefined;
		if (!engine) return;
		engine.worker.onmessage = null;
		engine.worker.onerror = null;
		engine.worker.terminate();
		engine.abort(new Error('stopped'));
		if (result && engine.pending) engine.pending.settle(result);
	}
}

function formatSeconds(ms: number): string {
	const seconds = ms / 1000;
	return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} s`;
}

function errorMessage(event: unknown): string {
	if (event && typeof event === 'object' && 'message' in event && typeof event.message === 'string' && event.message) {
		return event.message;
	}
	return 'unknown error';
}
