import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formulaParts } from '../src/render/formula';

const typeset = (formula: string) =>
	formulaParts(formula)
		.map(({ text, kind }) => (kind === 'count' ? `_${text}` : kind === 'charge' ? `^${text}` : text))
		.join('');

void test('typesets counts as subscripts and the charge as a superscript', () => {
	assert.equal(typeset('C9H8O4'), 'C_9H_8O_4');
	assert.equal(typeset('C2H3O2-'), 'C_2H_3O_2^−');
	assert.equal(typeset('Ca+2'), 'Ca^2+');
	assert.equal(typeset('ClH4N'), 'ClH_4N');
	assert.equal(typeset('H4N+'), 'H_4N^+');
	assert.equal(typeset('*C2'), '*C_2');
});
