/**
 * Splits a code block into structures and `@directives`.
 *
 *   @caption: Figure 1
 *   @highlight: [CX3](=O)[OX2H1]
 *   @props: formula, mw
 *   CC(=O)Oc1ccccc1C(=O)O aspirin
 *
 * Directives are lines of the block body rather than options after the fence tag, because
 * Obsidian does not give a code block processor its fence line in embeds, hover previews or PDF
 * export. No SMILES, SMARTS or reaction line can start with `@`, so the two never collide.
 */
import { PROPERTY_KEYS, type Notation, type PropertyKey, type ReactionMode } from '../engine/protocol';

export const LIMITS = { structures: 50, lineLength: 2000 } as const;

export interface StructureLine {
	/** The SMILES, SMARTS or reaction string. */
	input: string;
	/** Text after the first whitespace, as in `.smi` files. */
	label?: string;
	/** 1-based line of the block body. */
	line: number;
}

export interface ParsedBlock {
	notation: Notation;
	structures: StructureLine[];
	caption?: string;
	highlight?: string;
	/** `undefined` means "use the default from settings"; an empty list means none. */
	properties?: PropertyKey[];
	reactionMode: ReactionMode;
	/** Problems with directives or limits; shown above the structures, which still draw. */
	warnings: string[];
}

const PROPERTY_ALIASES: Record<string, PropertyKey> = {
	formula: 'formula',
	mf: 'formula',
	mw: 'mw',
	weight: 'mw',
	exactmw: 'exactmw',
	'exact-mw': 'exactmw',
	mass: 'exactmw',
	logp: 'logp',
	clogp: 'logp',
	tpsa: 'tpsa',
	psa: 'tpsa',
	hbd: 'hbd',
	hba: 'hba',
	rotb: 'rotb',
	rotatable: 'rotb',
	rings: 'rings',
	heavy: 'heavy',
	'heavy-atoms': 'heavy',
};

export function parseBlock(source: string, notation: Notation): ParsedBlock {
	const block: ParsedBlock = { notation, structures: [], reactionMode: 'smiles', warnings: [] };
	let skipped = 0;

	source.split(/\r?\n/).forEach((raw, index) => {
		const text = raw.trim();
		if (!text) return;
		const line = index + 1;

		if (text.startsWith('@')) {
			directive(block, text, line);
			return;
		}
		if (block.structures.length >= LIMITS.structures) {
			skipped++;
			return;
		}
		if (text.length > LIMITS.lineLength) {
			block.warnings.push(`Line ${line} is longer than ${LIMITS.lineLength} characters and was skipped.`);
			return;
		}
		const space = /\s/.exec(text);
		if (!space) {
			block.structures.push({ input: text, line });
		} else {
			const label = text.slice(space.index).trim();
			block.structures.push({ input: text.slice(0, space.index), label, line });
		}
	});

	if (skipped > 0) {
		block.warnings.push(`Only the first ${LIMITS.structures} structures are drawn; ${skipped} more were skipped.`);
	}
	return block;
}

function directive(block: ParsedBlock, text: string, line: number): void {
	const match = /^@([A-Za-z-]+)\s*:?\s*(.*)$/.exec(text);
	const name = match?.[1]?.toLowerCase();
	const value = match?.[2]?.trim() ?? '';
	if (!name) {
		block.warnings.push(`Line ${line}: "${text}" is not an option. Options look like "@caption: text".`);
		return;
	}

	switch (name) {
		case 'caption':
			block.caption = value;
			return;
		case 'highlight':
			if (block.notation !== 'smiles') {
				block.warnings.push(`Line ${line}: @highlight only works in smiles blocks.`);
			} else if (!value) {
				block.warnings.push(`Line ${line}: @highlight needs a SMARTS pattern.`);
			} else {
				block.highlight = value;
			}
			return;
		case 'props':
		case 'properties':
			if (block.notation !== 'smiles') {
				block.warnings.push(`Line ${line}: @props only works in smiles blocks.`);
				return;
			}
			block.properties = parseProperties(value, line, block.warnings);
			return;
		case 'mode':
			if (block.notation !== 'reaction') {
				block.warnings.push(`Line ${line}: @mode only works in reaction blocks.`);
			} else if (value === 'smiles' || value === 'smarts') {
				block.reactionMode = value;
			} else {
				block.warnings.push(`Line ${line}: @mode is "smiles" or "smarts", not "${value}".`);
			}
			return;
		default:
			block.warnings.push(`Line ${line}: unknown option @${name}. Known options: @caption, @highlight, @props, @mode.`);
	}
}

function parseProperties(value: string, line: number, warnings: string[]): PropertyKey[] {
	const words = value
		.split(/[\s,]+/)
		.map((word) => word.toLowerCase())
		.filter(Boolean);
	if (words.length === 0 || words.includes('none')) return [];
	if (words.includes('all')) return [...PROPERTY_KEYS];
	const keys: PropertyKey[] = [];
	for (const word of words) {
		const key = PROPERTY_ALIASES[word];
		if (!key) {
			warnings.push(`Line ${line}: unknown property "${word}". Known: ${PROPERTY_KEYS.join(', ')}, all, none.`);
		} else if (!keys.includes(key)) {
			keys.push(key);
		}
	}
	return keys;
}
