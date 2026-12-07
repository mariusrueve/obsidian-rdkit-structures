/**
 * The DOM of one smiles, smarts or reaction code block. Built with Obsidian's `createDiv`/`createEl`
 * helpers only; structures arrive as sanitized SVG nodes (see sanitize.ts), never as HTML strings.
 */
import { MarkdownRenderChild, Menu, Notice } from 'obsidian';
import type { DrawItem, DrawResult, Notation } from '../engine/protocol';
import { parseBlock, type ParsedBlock, type StructureLine } from '../parse/block';
import { PROPERTY_DESCRIPTIONS, PROPERTY_LABELS, type PluginSettings } from '../settings';
import { formulaParts } from './formula';
import { sanitizeSvg } from './sanitize';

/** What a block needs from the plugin. */
export interface BlockHost {
	draw(item: DrawItem): Promise<DrawResult>;
	settings(): PluginSettings;
	/** True when structures should sit on a white card in a dark theme. */
	lightCard(): boolean;
	register(block: StructureBlock): void;
	unregister(block: StructureBlock): void;
}

const NOTATION_NAMES: Record<Notation, string> = { smiles: 'SMILES', smarts: 'SMARTS', reaction: 'reaction' };

export class StructureBlock extends MarkdownRenderChild {
	/** Bumped on every render and on unload, so a late result never lands in a stale DOM. */
	private generation = 0;

	constructor(
		containerEl: HTMLElement,
		private readonly source: string,
		private readonly notation: Notation,
		private readonly host: BlockHost,
	) {
		super(containerEl);
	}

	override onload(): void {
		this.host.register(this);
		void this.render();
	}

	override onunload(): void {
		this.generation++;
		this.host.unregister(this);
	}

	/** Draw (or redraw, after a theme or settings change) every structure of the block. */
	async render(): Promise<void> {
		const generation = ++this.generation;
		const settings = this.host.settings();
		const block = parseBlock(this.source, this.notation);
		const root = this.containerEl;
		root.empty();
		root.addClass('rdkit-structures');
		root.toggleClass('rdkit-light-card', this.host.lightCard());

		const warnings = root.createDiv({ cls: 'rdkit-warnings' });
		for (const warning of block.warnings) warnings.createDiv({ cls: 'rdkit-warning', text: warning });

		if (block.structures.length === 0) {
			root.createDiv({ cls: 'rdkit-empty', text: `This ${NOTATION_NAMES[this.notation]} block has no structures yet.` });
			return;
		}

		const grid = root.createDiv({ cls: `rdkit-grid rdkit-${this.notation}` });
		const cells = block.structures.map((structure) => {
			const cell = grid.createDiv({ cls: 'rdkit-cell is-loading' });
			cell.createDiv({ cls: 'rdkit-loading', text: 'Drawing…' });
			this.registerDomEvent(cell, 'contextmenu', (event) => this.showMenu(event, structure, cell));
			return cell;
		});
		if (block.caption) root.createDiv({ cls: 'rdkit-caption', text: block.caption });

		const properties = block.properties ?? (this.notation === 'smiles' ? settings.defaultProperties : []);
		let reportedInvalidPattern = false;

		await Promise.all(
			block.structures.map(async (structure, index) => {
				const item: DrawItem = {
					notation: this.notation,
					input: structure.input,
					highlight: block.highlight,
					properties: properties.length ? properties : undefined,
					reactionMode: this.notation === 'reaction' ? block.reactionMode : undefined,
				};
				const result = await this.host.draw(item);
				const cell = cells[index];
				if (generation !== this.generation || !cell) return;
				cell.empty();
				cell.removeClass('is-loading');
				if (result.ok) {
					this.fillCell(cell, structure, result);
					if (result.highlight === 'invalid-pattern' && !reportedInvalidPattern) {
						reportedInvalidPattern = true;
						warnings.createDiv({ cls: 'rdkit-warning', text: `The @highlight pattern "${block.highlight ?? ''}" is not valid SMARTS.` });
					}
				} else {
					this.fillError(cell, structure, result, block);
				}
			}),
		);
	}

	private fillCell(cell: HTMLElement, structure: StructureLine, result: Extract<DrawResult, { ok: true }>): void {
		const sanitized = sanitizeSvg(result.svg, cell.doc);
		if (!sanitized) {
			cell.addClass('is-error');
			cell.createDiv({ cls: 'rdkit-error-message', text: 'RDKit returned a drawing that could not be shown.' });
			return;
		}
		const { svg, width, height } = sanitized;
		svg.setAttribute('width', String(Math.round(width)));
		svg.setAttribute('height', String(Math.round(height)));
		svg.setAttribute('role', 'img');
		svg.setAttribute('aria-label', structure.label ? `${structure.label}: ${structure.input}` : structure.input);
		svg.classList.add('rdkit-svg');
		cell.createDiv({ cls: 'rdkit-drawing' }).appendChild(svg);

		// RDKit draws a pattern's atoms and bonds but not every constraint (X3, H1, …), so the
		// pattern itself is shown with it.
		if (this.notation === 'smarts') cell.createEl('code', { cls: 'rdkit-pattern', text: structure.input });
		if (structure.label) cell.createDiv({ cls: 'rdkit-label', text: structure.label });
		if (result.highlight === 'no-match') cell.createDiv({ cls: 'rdkit-note', text: 'No match for the highlight pattern' });

		if (result.properties?.length) {
			const table = cell.createEl('table', { cls: 'rdkit-props' });
			const body = table.createEl('tbody');
			for (const { key, value } of result.properties) {
				const row = body.createEl('tr');
				row.createEl('th', { text: PROPERTY_LABELS[key], attr: { title: PROPERTY_DESCRIPTIONS[key], scope: 'row' } });
				const cellEl = row.createEl('td');
				if (key === 'formula') {
					for (const part of formulaParts(value)) {
						if (part.kind === 'symbol') cellEl.appendText(part.text);
						else cellEl.createEl(part.kind === 'count' ? 'sub' : 'sup', { text: part.text });
					}
				} else {
					cellEl.setText(value);
				}
			}
		}
	}

	private fillError(cell: HTMLElement, structure: StructureLine, result: Extract<DrawResult, { ok: false }>, block: ParsedBlock): void {
		cell.addClass('is-error');
		const where = block.structures.length > 1 ? `Line ${structure.line}: ` : '';
		cell.createDiv({ cls: 'rdkit-error-message', text: where + result.message });
		const pre = cell.createEl('pre', { cls: 'rdkit-error-source' });
		pre.createEl('code', { text: structure.input });
		if (result.position !== undefined && result.position <= structure.input.length) {
			pre.appendText('\n');
			pre.createEl('code', { cls: 'rdkit-caret', text: `${' '.repeat(result.position)}^` });
		}
		if (result.engine) {
			cell.createDiv({ cls: 'rdkit-note', text: 'Raise the timeout in settings, or run "Restart the drawing engine", to try again.' });
		}
	}

	private showMenu(event: MouseEvent, structure: StructureLine, cell: HTMLElement): void {
		const menu = new Menu();
		menu.addItem((item) =>
			item
				.setTitle(`Copy ${NOTATION_NAMES[this.notation]}`)
				.setIcon('copy')
				.onClick(() => void copy(structure.input)),
		);
		const svg = cell.querySelector('svg.rdkit-svg');
		if (svg) {
			menu.addItem((item) =>
				item
					.setTitle('Copy as SVG')
					.setIcon('image')
					.onClick(() => void copy(new XMLSerializer().serializeToString(svg))),
			);
		}
		menu.showAtMouseEvent(event);
		event.preventDefault();
	}
}

async function copy(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		new Notice('Copied to the clipboard');
	} catch {
		new Notice('Could not copy to the clipboard');
	}
}
