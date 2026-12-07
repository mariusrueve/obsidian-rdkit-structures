import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EngineHost, type WorkerLike } from '../src/engine/host';
import type { DrawOptions, DrawRequest, WorkerMessage } from '../src/engine/protocol';

const options: DrawOptions = {
	palette: { foreground: [0, 0, 0], elements: {}, highlight: [0, 0, 1, 0.5] },
	compact: false,
	stereoAnnotations: false,
	scale: 1,
};

type Behaviour = 'echo' | 'hang' | 'fail-start' | 'never-ready' | 'crash';

/** A worker that answers like the real one, or misbehaves on purpose. */
class FakeWorker implements WorkerLike {
	onmessage: ((event: { data: WorkerMessage }) => void) | null = null;
	onerror: ((event: unknown) => void) | null = null;
	terminated = false;
	received: DrawRequest[] = [];

	constructor(private readonly behaviour: Behaviour) {
		queueMicrotask(() => {
			if (behaviour === 'fail-start') this.send({ type: 'init-failed', reason: 'no WASM' });
			else if (behaviour !== 'never-ready') this.send({ type: 'ready', version: 'test' });
		});
	}

	postMessage(message: DrawRequest): void {
		this.received.push(message);
		if (this.behaviour === 'crash') {
			setTimeout(() => this.onerror?.({ message: 'boom' }), 1);
			return;
		}
		if (this.behaviour === 'hang') return;
		setTimeout(() => this.send({ type: 'result', id: message.id, result: { ok: true, svg: `<svg>${message.item.input}</svg>` } }), 1);
	}

	terminate(): void {
		this.terminated = true;
	}

	private send(data: WorkerMessage): void {
		if (!this.terminated) this.onmessage?.({ data });
	}
}

function host(behaviours: Behaviour[], timeout = 50) {
	const workers: FakeWorker[] = [];
	const engine = new EngineHost(
		() => {
			const worker = new FakeWorker(behaviours[Math.min(workers.length, behaviours.length - 1)] ?? 'echo');
			workers.push(worker);
			return worker;
		},
		{ timeout: () => timeout, startupTimeout: 100 },
	);
	return { engine, workers };
}

const item = (input: string) => ({ notation: 'smiles' as const, input });

void test('starts lazily, once, and answers in call order', async () => {
	const { engine, workers } = host(['echo']);
	assert.equal(workers.length, 0);
	const results = await Promise.all(['A', 'B', 'C'].map((input) => engine.draw(item(input), options)));
	assert.deepEqual(results.map((r) => (r.ok ? r.svg : r.message)), ['<svg>A</svg>', '<svg>B</svg>', '<svg>C</svg>']);
	assert.equal(workers.length, 1);
	assert.equal(engine.rdkitVersion, 'test');
});

void test('a timeout replaces the worker and the next drawing works', async () => {
	const { engine, workers } = host(['hang', 'echo']);
	const slow = await engine.draw(item('slow'), options);
	assert.equal(slow.ok, false);
	assert.match(slow.ok ? '' : slow.message, /took longer than/);
	assert.equal(workers[0]?.terminated, true);
	const next = await engine.draw(item('fast'), options);
	assert.deepEqual(next, { ok: true, svg: '<svg>fast</svg>' });
	assert.equal(workers.length, 2);
});

void test('a crash fails only the drawing in flight', async () => {
	const { engine, workers } = host(['crash', 'echo']);
	const crashed = await engine.draw(item('x'), options);
	assert.equal(crashed.ok, false);
	assert.match(crashed.ok ? '' : crashed.message, /crashed: boom/);
	assert.deepEqual(await engine.draw(item('y'), options), { ok: true, svg: '<svg>y</svg>' });
	assert.equal(workers[0]?.terminated, true);
});

void test('a failed start is reported and not retried until restart', async () => {
	const { engine, workers } = host(['fail-start', 'echo']);
	const first = await engine.draw(item('x'), options);
	assert.match(first.ok ? '' : first.message, /could not start: no WASM/);
	const second = await engine.draw(item('x'), options);
	assert.equal(second.ok, false);
	assert.equal(workers.length, 1);
	engine.restart();
	assert.deepEqual(await engine.draw(item('z'), options), { ok: true, svg: '<svg>z</svg>' });
});

void test('a start that never finishes times out', async () => {
	const { engine } = host(['never-ready']);
	const result = await engine.draw(item('x'), options);
	assert.match(result.ok ? '' : result.message, /took too long to start/);
});

void test('restart while starting settles the waiting drawing', async () => {
	const { engine } = host(['never-ready', 'echo']);
	const waiting = engine.draw(item('x'), options);
	await new Promise((resolve) => setTimeout(resolve, 5));
	engine.restart();
	const result = await waiting;
	assert.match(result.ok ? '' : result.message, /restarted/);
	assert.deepEqual(await engine.draw(item('y'), options), { ok: true, svg: '<svg>y</svg>' });
});

void test('dispose terminates the worker and refuses later drawings', async () => {
	const { engine, workers } = host(['echo']);
	await engine.draw(item('x'), options);
	engine.dispose();
	assert.equal(workers[0]?.terminated, true);
	const after = await engine.draw(item('y'), options);
	assert.match(after.ok ? '' : after.message, /unloaded/);
});
