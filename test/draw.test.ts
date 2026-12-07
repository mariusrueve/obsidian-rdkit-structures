import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Drawer, cropToDrawing, describeParseError, hillFormula, parseMatches, viewBoxSize } from '../src/worker/draw';
import type { DrawOptions, DrawResult } from '../src/engine/protocol';
import { loadRDKit } from './rdkit';

const options: DrawOptions = {
	palette: { foreground: [0, 0, 0], elements: { 8: [1, 0, 0] }, highlight: [0.3, 0.6, 1, 0.5] },
	compact: false,
	stereoAnnotations: false,
	scale: 1,
};
const ASPIRIN = 'CC(=O)Oc1ccccc1C(=O)O';

function ok(result: DrawResult) {
	assert.equal(result.ok, true, result.ok ? '' : result.message);
	if (!result.ok) throw new Error('unreachable');
	assert.match(result.svg, /<svg[\s\S]*<\/svg>/);
	return result;
}

void test('draws a molecule from SMILES', async () => {
	const drawer = new Drawer(await loadRDKit());
	const result = ok(drawer.draw({ notation: 'smiles', input: ASPIRIN }, options));
	assert.match(result.svg, /class='atom-\d+'/);
	assert.equal(result.highlight, undefined);
});

void test('draws a SMARTS pattern', async () => {
	const drawer = new Drawer(await loadRDKit());
	ok(drawer.draw({ notation: 'smarts', input: '[CX3](=O)[OX2H1]' }, options));
	const query = ok(drawer.draw({ notation: 'smarts', input: '[C,N;!H0]~*' }, options));
	// Query atoms ("?", "*") take the foreground colour, so they stay visible in dark themes.
	const dark = ok(
		drawer.draw({ notation: 'smarts', input: '[C,N;!H0]~*' }, { ...options, palette: { ...options.palette, foreground: [0.9, 0.9, 0.9] } }),
	);
	assert.notEqual(query.svg, dark.svg);
	assert.doesNotMatch(dark.svg, /fill='#191919'/i);
	assert.match(dark.svg, /fill='#E5E5E5'/i);
	// Radical dots, which RDKit always draws in black, follow the foreground too.
	const radical = ok(drawer.draw({ notation: 'smiles', input: '[Si]' }, { ...options, palette: { ...options.palette, foreground: [0.9, 0.9, 0.9] } }));
	assert.doesNotMatch(radical.svg, /#000000/i);
});

void test('draws reaction SMILES with agents, and reaction SMARTS', async () => {
	const drawer = new Drawer(await loadRDKit());
	// RDKit lays agents out with NaN coordinates on a flexible canvas; the drawer must work around it.
	for (const agents of ['[H+]', '[Pd].CCN(CC)CC', 'OS(=O)(=O)O']) {
		const withAgents = ok(drawer.draw({ notation: 'reaction', input: `CCO.CC(=O)O>${agents}>CCOC(C)=O` }, options));
		assert.doesNotMatch(withAgents.svg, /\bnan\b/i);
		// Cropped to the drawing: no taller than the same reaction without agents plus room for them.
		const size = viewBoxSize(withAgents.svg);
		assert.ok(size && size.height < 130, `height ${size?.height}`);
	}
	const plain = ok(drawer.draw({ notation: 'reaction', input: 'CCO.CC(=O)O>>CCOC(C)=O' }, options));
	assert.doesNotMatch(plain.svg, /\bnan\b/i);
	ok(drawer.draw({ notation: 'reaction', input: '[C:1](=[O:2])O.[N:3]>>[C:1](=[O:2])[N:3]', reactionMode: 'smarts' }, options));
});

void test('highlights every match of a pattern', async () => {
	const drawer = new Drawer(await loadRDKit());
	const hit = ok(drawer.draw({ notation: 'smiles', input: 'OC(=O)CC(=O)O', highlight: '[CX3](=O)[OX2H1]' }, options));
	assert.equal(hit.highlight, 'matched');
	assert.match(hit.svg, /<ellipse|fill:#4C99FF|#4C99FF/i);
	const miss = ok(drawer.draw({ notation: 'smiles', input: ASPIRIN, highlight: '[Cl]' }, options));
	assert.equal(miss.highlight, 'no-match');
	const bad = ok(drawer.draw({ notation: 'smiles', input: ASPIRIN, highlight: '[C' }, options));
	assert.equal(bad.highlight, 'invalid-pattern');
});

void test('computes properties', async () => {
	const drawer = new Drawer(await loadRDKit());
	const result = ok(drawer.draw({ notation: 'smiles', input: ASPIRIN, properties: ['formula', 'mw', 'hbd', 'hba', 'logp', 'tpsa'] }, options));
	assert.deepEqual(result.properties, [
		{ key: 'formula', value: 'C9H8O4' },
		{ key: 'mw', value: '180.16' },
		{ key: 'hbd', value: '1' },
		{ key: 'hba', value: '3' },
		{ key: 'logp', value: '1.31' },
		{ key: 'tpsa', value: '63.6' },
	]);
	const salt = ok(drawer.draw({ notation: 'smiles', input: '[NH4+].[Cl-]', properties: ['formula'] }, options));
	assert.deepEqual(salt.properties, [{ key: 'formula', value: 'ClH4N' }]);
	const ion = ok(drawer.draw({ notation: 'smiles', input: 'CC(=O)[O-]', properties: ['formula'] }, options));
	assert.deepEqual(ion.properties, [{ key: 'formula', value: 'C2H3O2-' }]);
	const calcium = ok(drawer.draw({ notation: 'smiles', input: '[Ca+2]', properties: ['formula'] }, options));
	assert.deepEqual(calcium.properties, [{ key: 'formula', value: 'Ca+2' }]);
});

void test('reports parse errors with a position', async () => {
	const drawer = new Drawer(await loadRDKit());
	const open = drawer.draw({ notation: 'smiles', input: 'CC(C' }, options);
	assert.deepEqual(open, { ok: false, message: 'Extra open parentheses', position: 2 });
	const ring = drawer.draw({ notation: 'smiles', input: 'C1CC' }, options);
	assert.deepEqual(ring, { ok: false, message: 'Unclosed ring' });
	const valence = drawer.draw({ notation: 'smiles', input: 'CN(C)(C)(C)C' }, options);
	assert.deepEqual(valence, { ok: false, message: 'Atom 2 (N) has a valence of 5, more than N allows' });
	const smarts = drawer.draw({ notation: 'smarts', input: '[C' }, options);
	assert.deepEqual(smarts, { ok: false, message: 'Syntax error', position: 1 });
	const noArrow = drawer.draw({ notation: 'reaction', input: 'CCO' }, options);
	assert.equal(noArrow.ok, false);
	const badRxn = drawer.draw({ notation: 'reaction', input: 'CC>>C1C' }, options);
	assert.deepEqual(badRxn, { ok: false, message: 'Unclosed ring' });
});

void test('compact drawing abbreviates groups', async () => {
	const drawer = new Drawer(await loadRDKit());
	const plain = ok(drawer.draw({ notation: 'smiles', input: 'CC(C)(C)c1ccc(cc1)C(F)(F)F' }, options));
	const compact = ok(drawer.draw({ notation: 'smiles', input: 'CC(C)(C)c1ccc(cc1)C(F)(F)F' }, { ...options, compact: true }));
	const bonds = (svg: string) => new Set(svg.match(/bond-\d+/g)).size;
	assert.ok(bonds(compact.svg) < bonds(plain.svg), `${bonds(compact.svg)} < ${bonds(plain.svg)}`);
});

void test('releases WASM memory: 1,000 drawings do not grow the heap', async () => {
	const rdkit = await loadRDKit();
	const drawer = new Drawer(rdkit);
	// WASM memory is an ArrayBuffer that only ever grows, so a leak shows up here.
	const heap = () => process.memoryUsage().arrayBuffers;
	for (let i = 0; i < 50; i++) drawer.draw({ notation: 'smiles', input: ASPIRIN, highlight: 'c', properties: ['formula', 'mw'] }, options);
	const before = heap();
	for (let i = 0; i < 1000; i++) {
		drawer.draw({ notation: 'smiles', input: ASPIRIN, highlight: 'c', properties: ['formula', 'mw'] }, options);
		drawer.draw({ notation: 'reaction', input: 'CCO.CC(=O)O>>CCOC(C)=O' }, options);
		drawer.draw({ notation: 'smarts', input: '[CX3](=O)[OX2H1]' }, options);
	}
	assert.ok(heap() - before < 1024 * 1024, `grew by ${heap() - before} bytes`);
});

void test('describeParseError falls back cleanly', () => {
	assert.deepEqual(describeParseError([], 'Not valid'), { message: 'Not valid', position: undefined });
});

void test('hillFormula orders without carbon alphabetically', () => {
	const json = JSON.stringify({ defaults: { atom: { z: 6, impHs: 0, chg: 0 } }, molecules: [{ atoms: [{ z: 8, impHs: 2 }] }] });
	assert.equal(hillFormula(json), 'H2O');
});

void test('parseMatches handles none, one and many', () => {
	assert.deepEqual(parseMatches('{}'), { atoms: [], bonds: [] });
	assert.deepEqual(parseMatches('{"atoms":[2,1],"bonds":[0]}'), { atoms: [1, 2], bonds: [0] });
	assert.deepEqual(parseMatches('[{"atoms":[1],"bonds":[]},{"atoms":[1,3],"bonds":[2]}]'), { atoms: [1, 3], bonds: [2] });
});

void test('cropToDrawing fits the viewBox to the paths', () => {
	const svg = "<svg width='200px' height='100px' viewBox='0 0 200 100'><path d='M 50,40 L 70,60' /><path class='atom-0' d='M 60 45\nQ 62 47, 64 49' /></svg>";
	const cropped = cropToDrawing(svg, 2);
	assert.match(cropped, /viewBox='48 38 24 24'/);
	assert.match(cropped, /width='24px' height='24px'/);
	assert.equal(cropToDrawing('<svg viewBox="0 0 10 10"></svg>', 2), '<svg viewBox="0 0 10 10"></svg>');
});
