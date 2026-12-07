import { PROPERTY_KEYS, type PropertyKey } from './engine/protocol';

export interface PluginSettings {
	/** Seconds one structure may take to draw. */
	timeoutSeconds: number;
	/** Drawing size in percent of RDKit's natural size. */
	scalePercent: number;
	/** Recolour structures for dark themes. */
	followDarkTheme: boolean;
	/** Abbreviate common groups (tBu, CF3, OMe, …). */
	compactAbbreviations: boolean;
	/** Label stereocentres (R/S) and double bonds (E/Z). */
	stereoAnnotations: boolean;
	/** Properties shown under every molecule unless a block says otherwise with @props. */
	defaultProperties: PropertyKey[];
}

export const DEFAULT_SETTINGS: PluginSettings = {
	timeoutSeconds: 3,
	scalePercent: 100,
	followDarkTheme: true,
	compactAbbreviations: false,
	stereoAnnotations: false,
	defaultProperties: [],
};

export const LIMITS = {
	timeoutSeconds: { min: 0.5, max: 60 },
	scalePercent: { min: 25, max: 300 },
} as const;

function clamp(value: unknown, fallback: number, { min, max }: { min: number; max: number }): number {
	return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/** Settings from `data.json`, which may be missing, old or hand-edited, made safe to use. */
export function normalizeSettings(raw: unknown): PluginSettings {
	const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
	const flag = (key: keyof PluginSettings, fallback: boolean) => (typeof data[key] === 'boolean' ? data[key] : fallback);
	const properties = Array.isArray(data.defaultProperties)
		? PROPERTY_KEYS.filter((key) => (data.defaultProperties as unknown[]).includes(key))
		: DEFAULT_SETTINGS.defaultProperties;
	return {
		timeoutSeconds: clamp(data.timeoutSeconds, DEFAULT_SETTINGS.timeoutSeconds, LIMITS.timeoutSeconds),
		scalePercent: clamp(data.scalePercent, DEFAULT_SETTINGS.scalePercent, LIMITS.scalePercent),
		followDarkTheme: flag('followDarkTheme', DEFAULT_SETTINGS.followDarkTheme),
		compactAbbreviations: flag('compactAbbreviations', DEFAULT_SETTINGS.compactAbbreviations),
		stereoAnnotations: flag('stereoAnnotations', DEFAULT_SETTINGS.stereoAnnotations),
		defaultProperties: properties,
	};
}

export const PROPERTY_LABELS: Record<PropertyKey, string> = {
	formula: 'Formula',
	mw: 'MW',
	exactmw: 'Exact mass',
	logp: 'cLogP',
	tpsa: 'TPSA',
	hbd: 'HBD',
	hba: 'HBA',
	rotb: 'Rot. bonds',
	rings: 'Rings',
	heavy: 'Heavy atoms',
};

export const PROPERTY_DESCRIPTIONS: Record<PropertyKey, string> = {
	formula: 'Molecular formula (Hill order)',
	mw: 'Average molecular weight (g/mol)',
	exactmw: 'Monoisotopic mass',
	logp: 'Crippen cLogP',
	tpsa: 'Topological polar surface area (Å²)',
	hbd: 'Hydrogen-bond donors',
	hba: 'Hydrogen-bond acceptors',
	rotb: 'Rotatable bonds',
	rings: 'Number of rings',
	heavy: 'Number of heavy atoms',
};
