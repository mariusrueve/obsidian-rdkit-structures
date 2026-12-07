/**
 * Everything the worker does with RDKit, kept free of worker plumbing so it can be tested in Node
 * against the real RDKit.js build. Every RDKit object is a WASM handle: each one created here is
 * released in a `finally`, or WASM memory grows with every drawing.
 */
import type { Log, MainModule, Mol, Reaction } from '@rdkit/rdkit';
import type { DrawItem, DrawOptions, DrawResult, HighlightOutcome, Palette, PropertyKey } from '../engine/protocol';

/** Anything with RDKit's `delete()`. */
interface Handle {
	delete(): void;
}

/** RDKit's pixels per Ångström at scale 1: a 1.5 Å bond is about 45 px. */
export const BASE_SCALING = 30;

/** RDKit drawing options shared by molecules, patterns and reactions. */
export function drawDetails(options: DrawOptions): Record<string, unknown> {
	const palette: Palette = options.palette;
	// -1 is RDKit's fallback, 0 its colour for query and dummy atoms ("*", "?", "[N,O]"); hydrogen
	// and carbon are drawn in the text colour.
	const elements: Record<string, number[]> = {
		'-1': palette.foreground,
		'0': palette.foreground,
		'1': palette.foreground,
		'6': palette.foreground,
	};
	for (const [z, rgb] of Object.entries(palette.elements)) elements[z] = rgb;
	return {
		// A flexible canvas: RDKit sizes the drawing to the structure at a fixed scale, so bond
		// lengths match across structures and CSS decides the final size.
		width: -1,
		height: -1,
		scalingFactor: BASE_SCALING * options.scale,
		backgroundColour: [0, 0, 0, 0],
		clearBackground: false,
		atomColourPalette: elements,
		symbolColour: [...palette.foreground, 1],
		legendColour: [...palette.foreground, 1],
		annotationColour: [...palette.foreground, 1],
		variableAttachmentColour: [...palette.foreground, 1],
		queryColour: [...palette.foreground, 1],
		highlightColour: palette.highlight,
		addStereoAnnotation: options.stereoAnnotations,
		bondLineWidth: 2,
		padding: 0.05,
	};
}

/** The engine's lifetime log capture, so a failed parse can say why. */
export class ErrorLog {
	constructor(private readonly log: Log | null) {}

	private static readonly captures = new WeakMap<MainModule, ErrorLog>();

	/** RDKit allows one capture per log, so every drawer on a module shares it. */
	static capture(rdkit: MainModule): ErrorLog {
		let log = ErrorLog.captures.get(rdkit);
		if (!log) {
			log = new ErrorLog(rdkit.set_log_capture('rdApp.error'));
			ErrorLog.captures.set(rdkit, log);
		}
		return log;
	}

	clear(): void {
		this.log?.clear_buffer();
	}

	/** RDKit's messages since the last `clear()`, timestamps removed. */
	lines(): string[] {
		const buffer = this.log?.get_buffer() ?? '';
		this.clear();
		return buffer
			.split('\n')
			.map((line) => line.replace(/^\[\d{2}:\d{2}:\d{2}\]\s?/, '').trimEnd())
			.filter((line) => line.length > 0);
	}
}

/**
 * Turn RDKit's error log into one readable sentence and, when RDKit names one, the 0-based position
 * of the mistake. RDKit's own position is 1-based ("check for mistakes around position 3").
 */
export function describeParseError(lines: string[], fallback: string): { message: string; position?: number } {
	let position: number | undefined;
	let message: string | undefined;
	for (const line of lines) {
		const at = /check for mistakes around position (\d+)/i.exec(line);
		if (at) {
			position = Math.max(0, Number(at[1]) - 1);
			continue;
		}
		// The echo of the input and the caret line under it carry no words.
		if (/^[\s~^]*$/.test(line) || /^(?:SMILES|SMARTS) Parse Error: Failed parsing/i.test(line)) continue;
		if (message === undefined && /\w/.test(line) && !/^\S+$/.test(line)) message = line;
	}
	if (message === undefined) return { message: fallback, position };
	message = message
		.replace(/^(?:SMILES|SMARTS) Parse Error:\s*/i, '')
		.replace(/\s*(?:for input|while parsing):?\s*'?[^']*'?\s*$/i, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (message.length === 0) message = fallback;
	// RDKit counts atoms from 0 here, and the sentence is hard to read.
	const valence = /^Explicit valence for atom # ?(\d+) ([A-Za-z*]+),? (\d+),? is greater than permitted$/i.exec(message);
	if (valence) {
		const [, index, element, value] = valence;
		message = `Atom ${Number(index) + 1} (${element}) has a valence of ${value}, more than ${element} allows`;
	}
	return { message: message.charAt(0).toUpperCase() + message.slice(1), position };
}

/**
 * Molecular formula in Hill order (C, H, then alphabetical; alphabetical when there is no C), with net
 * charge as a sign and magnitude: "C2H3O2-", "Ca+2".
 */
export function hillFormula(rdkitJson: string): string {
	const parsed = JSON.parse(rdkitJson) as {
		defaults?: { atom?: { z?: number; chg?: number; impHs?: number } };
		molecules?: { atoms?: { z?: number; chg?: number; impHs?: number }[] }[];
	};
	const defaults = parsed.defaults?.atom ?? {};
	const counts = new Map<string, number>();
	let charge = 0;
	for (const molecule of parsed.molecules ?? []) {
		for (const atom of molecule.atoms ?? []) {
			const symbol = SYMBOLS[atom.z ?? defaults.z ?? 6] ?? '*';
			counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
			const hs = atom.impHs ?? defaults.impHs ?? 0;
			if (hs > 0) counts.set('H', (counts.get('H') ?? 0) + hs);
			charge += atom.chg ?? defaults.chg ?? 0;
		}
	}
	const hasCarbon = counts.has('C');
	const order = [...counts.keys()].sort((a, b) => {
		if (hasCarbon) {
			const rank = (s: string) => (s === 'C' ? 0 : s === 'H' ? 1 : 2);
			if (rank(a) !== rank(b)) return rank(a) - rank(b);
		}
		return a.localeCompare(b);
	});
	const body = order.map((symbol) => {
		const n = counts.get(symbol) ?? 0;
		return n === 1 ? symbol : `${symbol}${n}`;
	});
	// Sign before magnitude, as PubChem writes it ("Ca+2"), so the charge never runs into a count.
	const sign = charge === 0 ? '' : `${charge > 0 ? '+' : '-'}${Math.abs(charge) === 1 ? '' : Math.abs(charge)}`;
	return body.join('') + sign;
}

/** RDKit descriptor names behind each property, and how each is shown. */
const DESCRIPTORS: Record<Exclude<PropertyKey, 'formula'>, { name: string; digits: number }> = {
	mw: { name: 'amw', digits: 2 },
	exactmw: { name: 'exactmw', digits: 4 },
	logp: { name: 'CrippenClogP', digits: 2 },
	tpsa: { name: 'tpsa', digits: 1 },
	hbd: { name: 'NumHBD', digits: 0 },
	hba: { name: 'NumHBA', digits: 0 },
	rotb: { name: 'NumRotatableBonds', digits: 0 },
	rings: { name: 'NumRings', digits: 0 },
	heavy: { name: 'NumHeavyAtoms', digits: 0 },
};

/** The RDKit-facing half of the engine: one instance per worker. */
export class Drawer {
	private readonly errors: ErrorLog;

	constructor(private readonly rdkit: MainModule) {
		this.errors = ErrorLog.capture(rdkit);
	}

	get version(): string {
		return this.rdkit.version();
	}

	draw(item: DrawItem, options: DrawOptions): DrawResult {
		switch (item.notation) {
			case 'smiles':
				return this.molecule(item, options);
			case 'smarts':
				return this.pattern(item, options);
			case 'reaction':
				return this.reaction(item, options);
		}
	}

	private molecule(item: DrawItem, options: DrawOptions): DrawResult {
		const owned: Handle[] = [];
		try {
			this.errors.clear();
			const mol = this.rdkit.get_mol(item.input);
			if (!mol) return this.failure('Not a valid SMILES string', true);
			owned.push(mol);

			const properties = item.properties?.length ? this.properties(mol, item.properties) : undefined;
			const details = drawDetails(options);
			let highlight: HighlightOutcome | undefined;

			if (item.highlight) {
				this.errors.clear();
				const query = this.rdkit.get_qmol(item.highlight);
				if (!query) {
					this.errors.clear();
					highlight = 'invalid-pattern';
				} else {
					owned.push(query);
					const matches = parseMatches(mol.get_substruct_matches(query));
					highlight = matches.atoms.length > 0 ? 'matched' : 'no-match';
					details.atoms = matches.atoms;
					details.bonds = matches.bonds;
				}
			} else if (options.compact) {
				// Abbreviating renumbers atoms, so it is skipped when atoms are to be highlighted.
				mol.condense_abbreviations();
			}

			const svg = mol.get_svg_with_highlights(JSON.stringify(details));
			return { ok: true, svg: recolourBlack(svg, options), properties, highlight };
		} finally {
			release(owned);
		}
	}

	private pattern(item: DrawItem, options: DrawOptions): DrawResult {
		this.errors.clear();
		const query = this.rdkit.get_qmol(item.input);
		if (!query) return this.failure('Not a valid SMARTS pattern', true);
		try {
			return { ok: true, svg: recolourBlack(query.get_svg_with_highlights(JSON.stringify(drawDetails(options))), options) };
		} finally {
			query.delete();
		}
	}

	private reaction(item: DrawItem, options: DrawOptions): DrawResult {
		const smarts = item.reactionMode === 'smarts';
		if (!item.input.includes('>')) {
			return { ok: false, message: 'A reaction needs ">>" (or ">agents>") between reactants and products' };
		}
		this.errors.clear();
		let rxn: Reaction | null;
		try {
			rxn = this.rdkit.get_rxn(item.input, JSON.stringify({ useSmiles: !smarts }));
		} catch {
			rxn = null;
		}
		// Positions in RDKit's reaction errors refer to one component, not the whole line.
		if (!rxn) return this.failure(smarts ? 'Not a valid reaction SMARTS' : 'Not a valid reaction SMILES', false);
		try {
			const details = drawDetails(options);
			let svg = rxn.get_svg_with_highlights(JSON.stringify(details));
			// RDKit 2026.09 cannot place agents (the part over the arrow) on a flexible canvas: their
			// coordinates come out as NaN. A fixed canvas works, so the reaction is drawn again on one,
			// with room above the arrow and bonds held to their flexible-canvas length (a fitted canvas
			// would otherwise blow a lone agent such as [H+] up to fill the space over the arrow).
			const size = NAN_COORDINATE.test(svg) ? viewBoxSize(svg) : undefined;
			if (size) {
				svg = rxn.get_svg_with_highlights(
					JSON.stringify({
						...details,
						width: Math.round(size.width * 1.2),
						height: Math.round(size.height * 1.6),
						fixedBondLength: FLEXIBLE_BOND_LENGTH * options.scale,
					}),
				);
				// The fixed canvas leaves empty bands around the drawing; trim them.
				svg = cropToDrawing(svg, 6 * options.scale);
			}
			if (NAN_COORDINATE.test(svg)) return { ok: false, message: 'RDKit could not lay out this reaction' };
			return { ok: true, svg: recolourBlack(svg, options) };
		} finally {
			rxn.delete();
		}
	}

	private properties(mol: Mol, keys: PropertyKey[]): { key: PropertyKey; value: string }[] {
		const descriptors = JSON.parse(mol.get_descriptors()) as Record<string, number>;
		return keys.map((key) => {
			// RDKit's JSON lists each heavy atom's hydrogens in `impHs`, so no hydrogens need adding.
			if (key === 'formula') return { key, value: hillFormula(mol.get_json()) };
			const { name, digits } = DESCRIPTORS[key];
			const value = descriptors[name];
			return { key, value: typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—' };
		});
	}

	private failure(fallback: string, withPosition: boolean): DrawResult {
		const { message, position } = describeParseError(this.errors.lines(), fallback);
		return withPosition && position !== undefined ? { ok: false, message, position } : { ok: false, message };
	}
}

/** RDKit returns `{}` for no match, one object for one match, and an array for several. */
export function parseMatches(json: string): { atoms: number[]; bonds: number[] } {
	const parsed = JSON.parse(json) as unknown;
	const list = Array.isArray(parsed) ? parsed : [parsed];
	const atoms = new Set<number>();
	const bonds = new Set<number>();
	for (const match of list as { atoms?: number[]; bonds?: number[] }[]) {
		for (const atom of match.atoms ?? []) atoms.add(atom);
		for (const bond of match.bonds ?? []) bonds.add(bond);
	}
	return { atoms: [...atoms].sort((a, b) => a - b), bonds: [...bonds].sort((a, b) => a - b) };
}

const NAN_COORDINATE = /\bnan\b/i;

/**
 * RDKit draws a few marks, such as radical dots, in black whatever the palette says. On a dark
 * background they would vanish, so black becomes the foreground colour.
 */
export function recolourBlack(svg: string, options: DrawOptions): string {
	const hex = `#${options.palette.foreground.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
	return hex === '#000000' ? svg : svg.replace(/#000000\b/gi, hex);
}

/** Bond length, in pixels at scale 1, that RDKit draws on a flexible canvas at BASE_SCALING. */
const FLEXIBLE_BOND_LENGTH = 40;

/** Width and height from an RDKit SVG's viewBox. */
export function viewBoxSize(svg: string): { width: number; height: number } | undefined {
	const box = /viewBox=['"]([^'"]*)['"]/.exec(svg)?.[1]?.trim().split(/[\s,]+/).map(Number);
	const width = box?.[2];
	const height = box?.[3];
	if (width === undefined || height === undefined || !(width > 0) || !(height > 0)) return undefined;
	return { width, height };
}

/**
 * Shrink an RDKit SVG's viewBox to the bounding box of its paths plus `margin`. RDKit draws
 * everything, labels included, as paths of absolute coordinate pairs. Returns `svg` unchanged
 * when nothing can be measured.
 */
export function cropToDrawing(svg: string, margin: number): string {
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const [, d = ''] of svg.matchAll(/\sd=['"]([^'"]*)['"]/g)) {
		const numbers = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
		for (let i = 0; i + 1 < numbers.length; i += 2) {
			const x = numbers[i] ?? NaN;
			const y = numbers[i + 1] ?? NaN;
			if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
			minX = Math.min(minX, x);
			maxX = Math.max(maxX, x);
			minY = Math.min(minY, y);
			maxY = Math.max(maxY, y);
		}
	}
	if (!(maxX > minX) || !(maxY > minY)) return svg;
	const x = Math.floor(minX - margin);
	const y = Math.floor(minY - margin);
	const width = Math.ceil(maxX + margin) - x;
	const height = Math.ceil(maxY + margin) - y;
	return svg
		.replace(/viewBox=['"][^'"]*['"]/, `viewBox='${x} ${y} ${width} ${height}'`)
		.replace(/(<svg[^>]*?\s)width=['"][^'"]*['"]/, `$1width='${width}px'`)
		.replace(/(<svg[^>]*?\s)height=['"][^'"]*['"]/, `$1height='${height}px'`);
}

function release(handles: Handle[]): void {
	for (const handle of handles.reverse()) {
		try {
			handle.delete();
		} catch {
			// Already released; nothing else to free.
		}
	}
}

/** Element symbols by atomic number (index 0 is a dummy/wildcard atom). */
const SYMBOLS = (
	'* H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
	'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu ' +
	'Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr ' +
	'Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'
).split(' ');
