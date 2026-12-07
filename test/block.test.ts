import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, parseBlock } from '../src/parse/block';

void test('splits structures and labels, skipping blank lines', () => {
	const block = parseBlock('\nCCO ethanol\n\n  c1ccccc1   benzene ring  \n[Na+].[Cl-]\n', 'smiles');
	assert.deepEqual(block.structures, [
		{ input: 'CCO', label: 'ethanol', line: 2 },
		{ input: 'c1ccccc1', label: 'benzene ring', line: 4 },
		{ input: '[Na+].[Cl-]', line: 5 },
	]);
	assert.deepEqual(block.warnings, []);
});

void test('reads directives', () => {
	const block = parseBlock('@caption: Figure 1: acids\n@highlight: [CX3](=O)[OX2H1]\n@props: formula, MW, clogp\nOC(=O)C', 'smiles');
	assert.equal(block.caption, 'Figure 1: acids');
	assert.equal(block.highlight, '[CX3](=O)[OX2H1]');
	assert.deepEqual(block.properties, ['formula', 'mw', 'logp']);
	assert.deepEqual(block.structures, [{ input: 'OC(=O)C', line: 4 }]);
});

void test('@props all, none and unknown names', () => {
	assert.equal(parseBlock('@props: all\nC', 'smiles').properties?.length, 10);
	assert.deepEqual(parseBlock('@props: none\nC', 'smiles').properties, []);
	const unknown = parseBlock('@props: mw, density\nC', 'smiles');
	assert.deepEqual(unknown.properties, ['mw']);
	assert.match(unknown.warnings[0] ?? '', /unknown property "density"/);
});

void test('directives that do not fit the block are reported, not applied', () => {
	const smarts = parseBlock('@highlight: c\n@props: mw\n[#6]', 'smarts');
	assert.equal(smarts.highlight, undefined);
	assert.equal(smarts.properties, undefined);
	assert.equal(smarts.warnings.length, 2);
	assert.equal(parseBlock('@mode: smarts\nC', 'smiles').warnings.length, 1);
	assert.match(parseBlock('@colour: red\nC', 'smiles').warnings[0] ?? '', /unknown option @colour/);
	assert.match(parseBlock('@\nC', 'smiles').warnings[0] ?? '', /not an option/);
});

void test('reaction mode', () => {
	assert.equal(parseBlock('CC>>C', 'reaction').reactionMode, 'smiles');
	assert.equal(parseBlock('@mode: smarts\n[C:1]>>[C:1]', 'reaction').reactionMode, 'smarts');
	assert.match(parseBlock('@mode: rxn\nCC>>C', 'reaction').warnings[0] ?? '', /"smiles" or "smarts"/);
});

void test('limits the number of structures and line length', () => {
	const many = parseBlock(Array.from({ length: LIMITS.structures + 5 }, () => 'C').join('\n'), 'smiles');
	assert.equal(many.structures.length, LIMITS.structures);
	assert.match(many.warnings[0] ?? '', /5 more were skipped/);
	const long = parseBlock(`${'C'.repeat(LIMITS.lineLength + 1)}\nCC`, 'smiles');
	assert.deepEqual(long.structures, [{ input: 'CC', line: 2 }]);
	assert.match(long.warnings[0] ?? '', /longer than/);
});

void test('handles Windows line endings', () => {
	assert.deepEqual(parseBlock('CCO a\r\nCC b\r\n', 'smiles').structures.map((s) => s.label), ['a', 'b']);
});
