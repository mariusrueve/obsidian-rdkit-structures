/**
 * Colours for RDKit, from the current Obsidian theme. Light themes get RDKit's usual colours on a
 * transparent background; dark themes get the theme's text colour for bonds and carbon, and
 * heteroatom colours lightened just enough to read on a dark background.
 */
import type { Palette, Rgb, Rgba } from './engine/protocol';

const LIGHT_ELEMENTS: Record<number, Rgb> = {
	5: [1, 0.5, 0.5], // B
	7: [0, 0, 1], // N
	8: [1, 0, 0], // O
	9: [0.2, 0.8, 0.8], // F
	15: [1, 0.5, 0], // P
	16: [0.8, 0.8, 0], // S
	17: [0, 0.8, 0], // Cl
	35: [0.5, 0.3, 0.1], // Br
	53: [0.63, 0.12, 0.94], // I
	14: [0.94, 0.78, 0.63], // Si
	34: [1, 0.63, 0], // Se
};

const DARK_ELEMENTS: Record<number, Rgb> = {
	5: [1, 0.65, 0.65],
	7: [0.55, 0.65, 1],
	8: [1, 0.45, 0.45],
	9: [0.45, 0.9, 0.9],
	15: [1, 0.65, 0.3],
	16: [0.95, 0.85, 0.3],
	17: [0.4, 0.9, 0.4],
	35: [0.9, 0.55, 0.4],
	53: [0.8, 0.5, 1],
	14: [0.94, 0.8, 0.66],
	34: [1, 0.7, 0.3],
};

const BLACK: Rgb = [0, 0, 0];
const LIGHT_GREY: Rgb = [0.86, 0.86, 0.86];
const DEFAULT_HIGHLIGHT: Rgb = [0.48, 0.42, 0.95];

export interface ThemeColours {
	dark: boolean;
	/** The theme's text colour, when it can be read. */
	text?: Rgb;
	/** The theme's accent colour, when it can be read. */
	accent?: Rgb;
}

export function buildPalette(theme: ThemeColours, followDarkTheme: boolean): Palette {
	const dark = followDarkTheme && theme.dark;
	const accent = theme.accent ?? DEFAULT_HIGHLIGHT;
	const highlight: Rgba = [...accent, dark ? 0.55 : 0.4];
	if (!dark) return { foreground: BLACK, elements: LIGHT_ELEMENTS, highlight };
	return { foreground: theme.text && luminance(theme.text) > 0.4 ? theme.text : LIGHT_GREY, elements: DARK_ELEMENTS, highlight };
}

/** A stable string for a palette, used in cache keys and to notice theme changes. */
export function paletteKey(palette: Palette): string {
	return JSON.stringify(palette);
}

/** Parse the colour formats `getComputedStyle` returns: `rgb(…)`, `rgba(…)`, modern `rgb(r g b / a)`, `#hex`. */
export function parseCssColour(value: string): Rgb | undefined {
	const text = value.trim().toLowerCase();
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)?.[1];
	if (hex) {
		const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
		return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
	}
	const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(text);
	if (rgb) {
		const channels = [rgb[1], rgb[2], rgb[3]].map((c) => Math.min(255, Number(c)) / 255);
		if (channels.every((c) => Number.isFinite(c))) return channels as Rgb;
	}
	return undefined;
}

function luminance([r, g, b]: Rgb): number {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Read the current theme from Obsidian's CSS variables. */
export function readTheme(doc: Document): ThemeColours {
	const body = doc.body;
	const probe = body.createDiv({ cls: 'rdkit-structures-colour-probe' });
	try {
		const view = doc.defaultView;
		const read = (variable: string): Rgb | undefined => {
			probe.setCssProps({ color: `var(${variable})` });
			return view ? parseCssColour(view.getComputedStyle(probe).color) : undefined;
		};
		return { dark: body.hasClass('theme-dark'), text: read('--text-normal'), accent: read('--interactive-accent') };
	} finally {
		probe.remove();
	}
}
