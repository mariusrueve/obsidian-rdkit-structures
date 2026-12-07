import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPalette, paletteKey, parseCssColour } from '../src/theme';

void test('parses computed colours', () => {
	assert.deepEqual(parseCssColour('rgb(255, 0, 51)'), [1, 0, 0.2]);
	assert.deepEqual(parseCssColour('rgba(0, 0, 0, 0.5)'), [0, 0, 0]);
	assert.deepEqual(parseCssColour('rgb(255 255 255 / 80%)'), [1, 1, 1]);
	assert.deepEqual(parseCssColour('#fff'), [1, 1, 1]);
	assert.deepEqual(parseCssColour('#336699'), [0.2, 0.4, 0.6]);
	assert.equal(parseCssColour('color(display-p3 1 0 0)'), undefined);
	assert.equal(parseCssColour(''), undefined);
});

void test('light themes use black bonds and the usual atom colours', () => {
	const palette = buildPalette({ dark: false, text: [0.1, 0.1, 0.1] }, true);
	assert.deepEqual(palette.foreground, [0, 0, 0]);
	assert.deepEqual(palette.elements[8], [1, 0, 0]);
});

void test('dark themes use the theme text colour and lighter atoms', () => {
	const palette = buildPalette({ dark: true, text: [0.85, 0.85, 0.85], accent: [0.5, 0.4, 1] }, true);
	assert.deepEqual(palette.foreground, [0.85, 0.85, 0.85]);
	assert.deepEqual(palette.elements[8], [1, 0.45, 0.45]);
	assert.deepEqual(palette.highlight, [0.5, 0.4, 1, 0.55]);
});

void test('a dark theme with an unreadably dark text colour falls back to light grey', () => {
	assert.deepEqual(buildPalette({ dark: true, text: [0.1, 0.1, 0.1] }, true).foreground, [0.86, 0.86, 0.86]);
});

void test('with "follow dark themes" off, dark themes get the light palette', () => {
	const off = buildPalette({ dark: true, text: [0.9, 0.9, 0.9] }, false);
	assert.deepEqual(off.foreground, [0, 0, 0]);
	assert.notEqual(paletteKey(off), paletteKey(buildPalette({ dark: true, text: [0.9, 0.9, 0.9] }, true)));
});
