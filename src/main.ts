import { Plugin } from 'obsidian';
import { WORKER_SOURCE } from 'virtual:rdkit-worker';
import { EngineHost, type WorkerLike } from './engine/host';
import type { DrawItem, DrawOptions, DrawResult, Notation } from './engine/protocol';
import { StructureBlock, type BlockHost } from './render/blockView';
import { LruCache } from './render/cache';
import { normalizeSettings, type PluginSettings } from './settings';
import { RdkitSettingTab } from './settingsTab';
import { buildPalette, paletteKey, readTheme, type ThemeColours } from './theme';

const NOTATIONS: Notation[] = ['smiles', 'smarts', 'reaction'];

export default class RdkitStructuresPlugin extends Plugin {
	private current: PluginSettings = normalizeSettings(undefined);
	private engine!: EngineHost;
	private workerUrl: string | undefined;
	private readonly cache = new LruCache<string, DrawResult>(500);
	private readonly blocks = new Set<StructureBlock>();
	private theme: ThemeColours | undefined;
	/** What the blocks on screen were last drawn with; a theme change that alters it redraws them. */
	private lastAppearance: string | undefined;

	override async onload(): Promise<void> {
		this.current = normalizeSettings(await this.loadData());
		this.engine = new EngineHost(() => this.spawnWorker(), { timeout: () => this.current.timeoutSeconds * 1000 });

		const host: BlockHost = {
			draw: (item) => this.drawStructure(item),
			settings: () => this.current,
			lightCard: () => this.lightCard(),
			register: (block) => this.blocks.add(block),
			unregister: (block) => this.blocks.delete(block),
		};
		for (const notation of NOTATIONS) {
			this.registerMarkdownCodeBlockProcessor(notation, (source, el, ctx) => {
				ctx.addChild(new StructureBlock(el, source, notation, host));
			});
		}

		this.addSettingTab(new RdkitSettingTab(this.app, this));

		this.addCommand({
			id: 'restart-engine',
			name: 'Restart the drawing engine',
			callback: () => {
				this.engine.restart();
				this.cache.clear();
				this.redrawAll();
			},
		});

		// Theme switches, accent colour changes and CSS snippets all fire css-change.
		this.registerEvent(
			this.app.workspace.on('css-change', () => {
				this.theme = undefined;
				if (this.lastAppearance !== undefined && this.appearance() !== this.lastAppearance) this.redrawAll();
			}),
		);
	}

	override onunload(): void {
		this.engine.dispose();
		if (this.workerUrl) URL.revokeObjectURL(this.workerUrl);
		this.workerUrl = undefined;
		this.blocks.clear();
		this.cache.clear();
	}

	// ── Drawing ──────────────────────────────────────────────────────────────────

	private lightCard(): boolean {
		return !this.current.followDarkTheme && this.readTheme().dark;
	}

	private async drawStructure(item: DrawItem): Promise<DrawResult> {
		const options = this.drawOptions();
		this.lastAppearance = this.appearance();
		const key = JSON.stringify([item, optionsKey(options)]);
		const cached = this.cache.get(key);
		if (cached) return cached;
		const result = await this.engine.draw(item, options);
		// Engine failures (timeouts, crashes) may not happen next time, so only real answers are kept.
		if (result.ok || !result.engine) this.cache.set(key, result);
		return result;
	}

	// ── Settings ─────────────────────────────────────────────────────────────────

	getSettings(): PluginSettings {
		return this.current;
	}

	get rdkitVersion(): string | undefined {
		return this.engine.rdkitVersion;
	}

	async updateSettings(change: Partial<PluginSettings>): Promise<void> {
		const before = JSON.stringify(this.current);
		this.current = normalizeSettings({ ...this.current, ...change });
		await this.saveData(this.current);
		if (JSON.stringify(this.current) !== before) this.redrawAll();
	}

	// ── Internals ────────────────────────────────────────────────────────────────

	private readTheme(): ThemeColours {
		this.theme ??= readTheme(activeDocument);
		return this.theme;
	}

	private drawOptions(): DrawOptions {
		return {
			palette: buildPalette(this.readTheme(), this.current.followDarkTheme),
			compact: this.current.compactAbbreviations,
			stereoAnnotations: this.current.stereoAnnotations,
			scale: this.current.scalePercent / 100,
		};
	}

	/** Everything about the current look that a drawn block depends on. */
	private appearance(): string {
		return JSON.stringify([optionsKey(this.drawOptions()), this.lightCard()]);
	}

	private redrawAll(): void {
		for (const block of this.blocks) void block.render();
	}

	private spawnWorker(): WorkerLike {
		this.workerUrl ??= URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
		return new Worker(this.workerUrl, { name: 'rdkit-structures' }) as unknown as WorkerLike;
	}
}

function optionsKey(options: DrawOptions): string {
	return JSON.stringify([paletteKey(options.palette), options.compact, options.stereoAnnotations, options.scale]);
}
