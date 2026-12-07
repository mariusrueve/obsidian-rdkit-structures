import { PluginSettingTab, type App, type SettingDefinitionItem } from 'obsidian';
import { PROPERTY_KEYS, type PropertyKey } from './engine/protocol';
import type RdkitStructuresPlugin from './main';
import { DEFAULT_SETTINGS, LIMITS, PROPERTY_DESCRIPTIONS } from './settings';

type ScalarKey = 'scalePercent' | 'followDarkTheme' | 'compactAbbreviations' | 'stereoAnnotations' | 'timeoutSeconds';
const PROPERTY_PREFIX = 'property:';

/**
 * Declarative settings (Obsidian 1.13+), so every option is found by Obsidian's settings search.
 * Values are read and written through the plugin rather than a `settings` field on it.
 */
export class RdkitSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: RdkitStructuresPlugin,
	) {
		super(app, plugin);
	}

	override getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: 'group',
				heading: 'Drawing',
				items: [
					{
						name: 'Size',
						desc: `Size of structures, in percent. Default ${DEFAULT_SETTINGS.scalePercent} %.`,
						aliases: ['scale', 'zoom'],
						control: {
							type: 'slider',
							key: 'scalePercent',
							min: LIMITS.scalePercent.min,
							max: LIMITS.scalePercent.max,
							step: 5,
							displayFormat: (value) => `${value} %`,
							defaultValue: DEFAULT_SETTINGS.scalePercent,
						},
					},
					{
						name: 'Follow dark themes',
						desc: 'Draw bonds in the theme text colour and lighten atom colours in dark themes. Turn off to show structures on a white card.',
						control: { type: 'toggle', key: 'followDarkTheme', defaultValue: DEFAULT_SETTINGS.followDarkTheme },
					},
					{
						name: 'Abbreviate common groups',
						desc: 'Draw groups such as tBu, CF3 and OMe as labels. Not applied to molecules with highlighting.',
						control: { type: 'toggle', key: 'compactAbbreviations', defaultValue: DEFAULT_SETTINGS.compactAbbreviations },
					},
					{
						name: 'Stereo labels',
						desc: 'Label stereocentres (R/S) and double bonds (E/Z).',
						aliases: ['chirality', 'cip'],
						control: { type: 'toggle', key: 'stereoAnnotations', defaultValue: DEFAULT_SETTINGS.stereoAnnotations },
					},
				],
			},
			{
				type: 'group',
				heading: 'Properties under molecules',
				items: [
					{
						name: 'Shown by default',
						desc: 'Shown under every molecule in smiles blocks. A block can choose its own with "@props: formula, mw", or none with "@props: none".',
					},
					...PROPERTY_KEYS.map((key) => ({
						name: PROPERTY_DESCRIPTIONS[key],
						control: { type: 'toggle' as const, key: `${PROPERTY_PREFIX}${key}`, defaultValue: false },
					})),
				],
			},
			{
				type: 'group',
				heading: 'Engine',
				items: [
					{
						name: 'Timeout',
						desc: `Seconds one structure may take to draw before it is shown as an error. ${LIMITS.timeoutSeconds.min} to ${LIMITS.timeoutSeconds.max}; default ${DEFAULT_SETTINGS.timeoutSeconds}.`,
						control: {
							type: 'number',
							key: 'timeoutSeconds',
							min: LIMITS.timeoutSeconds.min,
							max: LIMITS.timeoutSeconds.max,
							step: 'any',
							defaultValue: DEFAULT_SETTINGS.timeoutSeconds,
							validate: (value) =>
								Number.isFinite(value) && value >= LIMITS.timeoutSeconds.min && value <= LIMITS.timeoutSeconds.max
									? undefined
									: `Enter a number from ${LIMITS.timeoutSeconds.min} to ${LIMITS.timeoutSeconds.max}.`,
						},
					},
					{
						name: 'RDKit',
						searchable: false,
						desc: this.plugin.rdkitVersion
							? `RDKit ${this.plugin.rdkitVersion}, running on this device. Nothing is sent over the network.`
							: 'RDKit starts when the first structure is drawn. It runs on this device; nothing is sent over the network.',
					},
				],
			},
		];
	}

	override getControlValue(key: string): unknown {
		const settings = this.plugin.getSettings();
		if (key.startsWith(PROPERTY_PREFIX)) return settings.defaultProperties.includes(key.slice(PROPERTY_PREFIX.length) as PropertyKey);
		return settings[key as ScalarKey];
	}

	override async setControlValue(key: string, value: unknown): Promise<void> {
		if (key.startsWith(PROPERTY_PREFIX)) {
			const property = key.slice(PROPERTY_PREFIX.length) as PropertyKey;
			const current = this.plugin.getSettings().defaultProperties;
			const next = PROPERTY_KEYS.filter((k) => (k === property ? value === true : current.includes(k)));
			await this.plugin.updateSettings({ defaultProperties: next });
			return;
		}
		await this.plugin.updateSettings({ [key as ScalarKey]: value });
	}
}
