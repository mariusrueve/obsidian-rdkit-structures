/**
 * Messages between the plugin (main thread) and the RDKit worker. Everything here is plain data,
 * so it survives structured cloning and can be shared by the worker bundle and the tests.
 */

/** The three code block languages the plugin handles. */
export type Notation = 'smiles' | 'smarts' | 'reaction';

/** How a reaction line is read: as reaction SMILES (default) or as reaction SMARTS. */
export type ReactionMode = 'smiles' | 'smarts';

/** Properties that can be shown under a molecule, in display order. */
export const PROPERTY_KEYS = ['formula', 'mw', 'exactmw', 'logp', 'tpsa', 'hbd', 'hba', 'rotb', 'rings', 'heavy'] as const;
export type PropertyKey = (typeof PROPERTY_KEYS)[number];

/** An RGB(A) colour with channels in 0..1, as RDKit's drawing options expect. */
export type Rgba = [number, number, number, number];
export type Rgb = [number, number, number];

/** The colours RDKit draws with; built on the main thread from the current Obsidian theme. */
export interface Palette {
	/** Bonds, carbon and any element without its own colour. */
	foreground: Rgb;
	/** Per-element colours keyed by atomic number. */
	elements: Record<number, Rgb>;
	highlight: Rgba;
}

export interface DrawOptions {
	palette: Palette;
	/** Replace common groups (tBu, CF3, …) with abbreviations. Ignored when highlighting. */
	compact: boolean;
	/** Show R/S and E/Z labels. */
	stereoAnnotations: boolean;
	/** Drawing scale; 1 is the default size. RDKit draws at this scale, so lines stay crisp. */
	scale: number;
}

/** One structure to draw: one line of a code block. */
export interface DrawItem {
	notation: Notation;
	input: string;
	/** SMARTS pattern whose matches are highlighted (smiles blocks only). */
	highlight?: string;
	/** Properties to compute (smiles blocks only). */
	properties?: PropertyKey[];
	/** How to read a reaction line (reaction blocks only). */
	reactionMode?: ReactionMode;
}

export type HighlightOutcome = 'matched' | 'no-match' | 'invalid-pattern';

export interface DrawSuccess {
	ok: true;
	svg: string;
	/** Formatted values, in the order requested. */
	properties?: { key: PropertyKey; value: string }[];
	highlight?: HighlightOutcome;
}

export interface DrawFailure {
	ok: false;
	message: string;
	/** 0-based character index in the input where the parser stopped, when RDKit reports one. */
	position?: number;
	/** True when the failure is the engine's (timeout, crash), not the input's. */
	engine?: boolean;
}

export type DrawResult = DrawSuccess | DrawFailure;

/** Main thread → worker. */
export interface DrawRequest {
	id: number;
	item: DrawItem;
	options: DrawOptions;
}

/** Worker → main thread. */
export type WorkerMessage =
	| { type: 'ready'; version: string }
	| { type: 'init-failed'; reason: string }
	| { type: 'result'; id: number; result: DrawResult };
