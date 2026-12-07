import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { sanitizeSvg } from '../src/render/sanitize';
import { Drawer } from '../src/worker/draw';
import { loadRDKit } from './rdkit';

function documentFor(): Document {
	return new Window().document as unknown as Document;
}

const wrap = (inner: string, attrs = "viewBox='0 0 100 50'") => `<svg xmlns='http://www.w3.org/2000/svg' ${attrs}>${inner}</svg>`;

void test('keeps drawing elements and reads the size from the viewBox', () => {
	const result = sanitizeSvg(wrap("<path class='bond-0' d='M 0,0 L 10,10' style='stroke:#000'/>", "width='100px' height='50px' viewBox='0 0 100 50'"), documentFor());
	assert.ok(result);
	assert.equal(result.width, 100);
	assert.equal(result.height, 50);
	assert.equal(result.svg.getAttribute('width'), null);
	assert.equal(result.svg.querySelector('path')?.getAttribute('class'), 'bond-0');
});

void test('removes scripts, foreign content, links, images and event handlers', () => {
	const evil = wrap(
		"<script>alert(1)</script><foreignObject><div>x</div></foreignObject><a href='https://evil'><path d='M0,0'/></a>" +
			"<image href='https://evil/x.png'/><use href='#a'/><rect onclick='alert(1)' width='1' height='1' style='fill:url(https://evil)'/>" +
			"<path d='M0,0' style='stroke:#000' onload='alert(2)'/><!-- comment --><style>@import url(x)</style>",
	);
	const result = sanitizeSvg(evil, documentFor());
	assert.ok(result);
	const out = result.svg.outerHTML;
	for (const banned of ['script', 'foreignObject', '<a', 'image', '<use', 'onclick', 'onload', 'url(', 'comment', 'style>', 'evil']) {
		assert.ok(!out.includes(banned), `${banned} survived: ${out}`);
	}
	assert.equal(result.svg.querySelectorAll('rect').length, 1);
	assert.equal(result.svg.querySelectorAll('path').length, 1);
});

void test('rejects markup that is not a well-formed svg', () => {
	const doc = documentFor();
	assert.equal(sanitizeSvg('<html><body>hi</body></html>', doc), undefined);
	assert.equal(sanitizeSvg("<svg xmlns='http://www.w3.org/2000/svg'><path></svg>", doc), undefined);
	assert.equal(sanitizeSvg(wrap('', "viewBox='0 0 0 0'"), doc), undefined);
});

void test('real RDKit output survives sanitizing intact', async () => {
	const drawer = new Drawer(await loadRDKit());
	const result = drawer.draw(
		{ notation: 'smiles', input: 'CC(=O)Oc1ccccc1C(=O)O', highlight: 'C(=O)O' },
		{ palette: { foreground: [0, 0, 0], elements: {}, highlight: [0, 0, 1, 0.4] }, compact: false, stereoAnnotations: false, scale: 1 },
	);
	assert.ok(result.ok);
	const before = (result.svg.match(/<(path|ellipse|rect)\b/g) ?? []).length;
	const sanitized = sanitizeSvg(result.svg, documentFor());
	assert.ok(sanitized);
	assert.equal(sanitized.svg.querySelectorAll('path, ellipse, rect').length, before);
});
