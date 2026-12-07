/**
 * Turns RDKit's SVG text into a DOM node without `innerHTML`. RDKit's output is trusted in
 * principle, but it is parsed as XML and filtered against an allowlist anyway, so nothing that
 * could run code or load a resource can reach the note, whatever the input string was.
 */

const ALLOWED_ELEMENTS = new Set([
	'svg',
	'g',
	'path',
	'rect',
	'circle',
	'ellipse',
	'line',
	'polyline',
	'polygon',
	'text',
	'tspan',
	'title',
	'desc',
]);

const ALLOWED_ATTRIBUTES = new Set([
	'class',
	'd',
	'x',
	'y',
	'x1',
	'y1',
	'x2',
	'y2',
	'cx',
	'cy',
	'r',
	'rx',
	'ry',
	'width',
	'height',
	'viewBox',
	'points',
	'style',
	'fill',
	'stroke',
	'stroke-width',
	'opacity',
	'transform',
	'font-size',
	'font-family',
	'text-anchor',
	'dominant-baseline',
	'xmlns',
	'version',
	'baseProfile',
	'xml:space',
]);

/** CSS that could load something or run something. */
const UNSAFE_STYLE = /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:/i;

export interface SanitizedSvg {
	svg: SVGSVGElement;
	/** Intrinsic size from the viewBox, in CSS pixels at 100 %. */
	width: number;
	height: number;
}

/**
 * Parse `markup` with the DOMParser of `doc`'s window and import a filtered copy into `doc`.
 * Returns `undefined` when the markup is not a well-formed `<svg>` document.
 */
export function sanitizeSvg(markup: string, doc: Document): SanitizedSvg | undefined {
	const Parser = doc.defaultView?.DOMParser ?? DOMParser;
	// RDKit opens with an XML declaration claiming iso-8859-1; the string is already decoded, and
	// some XML parsers reject the declaration, so it is dropped.
	const parsed = new Parser().parseFromString(markup.replace(/^\s*<\?xml[^>]*\?>/, ''), 'image/svg+xml');
	const root = parsed.documentElement;
	if (!root || root.localName !== 'svg' || parsed.getElementsByTagName('parsererror').length > 0) return undefined;

	clean(root);

	const viewBox = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
	const width = viewBox[2] ?? Number.parseFloat(root.getAttribute('width') ?? '');
	const height = viewBox[3] ?? Number.parseFloat(root.getAttribute('height') ?? '');
	if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return undefined;

	// Size comes from CSS (see blockView), so the fixed pixel size RDKit writes is dropped.
	root.removeAttribute('width');
	root.removeAttribute('height');
	if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${width} ${height}`);

	const svg = doc.importNode(root, true) as unknown as SVGSVGElement;
	return { svg, width, height };
}

function clean(element: Element): void {
	for (const child of [...element.children]) {
		if (!ALLOWED_ELEMENTS.has(child.localName)) {
			child.remove();
		} else {
			clean(child);
		}
	}
	// Comments, processing instructions and CDATA carry nothing worth keeping.
	for (const node of [...element.childNodes]) {
		if (node.nodeType !== 1 && node.nodeType !== 3) node.remove();
	}
	for (const attribute of [...element.attributes]) {
		const name = attribute.name;
		const allowed = ALLOWED_ATTRIBUTES.has(name) || name.startsWith('xmlns:');
		if (!allowed || (name === 'style' && UNSAFE_STYLE.test(attribute.value)) || /javascript:/i.test(attribute.value)) {
			element.removeAttribute(name);
		}
	}
}
