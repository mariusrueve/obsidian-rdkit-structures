import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { LruCache } from '../src/render/cache';

void test('missing or broken data gives the defaults', () => {
	assert.deepEqual(normalizeSettings(undefined), DEFAULT_SETTINGS);
	assert.deepEqual(normalizeSettings('nonsense'), DEFAULT_SETTINGS);
	assert.deepEqual(normalizeSettings({ timeoutSeconds: 'x', followDarkTheme: 'yes', defaultProperties: 'mw' }), DEFAULT_SETTINGS);
});

void test('numbers are clamped and properties filtered and ordered', () => {
	const settings = normalizeSettings({ timeoutSeconds: 1000, scalePercent: 1, defaultProperties: ['tpsa', 'bogus', 'formula'] });
	assert.equal(settings.timeoutSeconds, 60);
	assert.equal(settings.scalePercent, 25);
	assert.deepEqual(settings.defaultProperties, ['formula', 'tpsa']);
});

void test('LRU cache evicts the least recently used entry', () => {
	const cache = new LruCache<string, number>(2);
	cache.set('a', 1);
	cache.set('b', 2);
	assert.equal(cache.get('a'), 1);
	cache.set('c', 3);
	assert.equal(cache.get('b'), undefined);
	assert.equal(cache.get('a'), 1);
	assert.equal(cache.get('c'), 3);
	assert.equal(cache.size, 2);
	cache.clear();
	assert.equal(cache.size, 0);
});
