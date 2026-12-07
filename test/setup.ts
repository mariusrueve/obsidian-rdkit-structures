// The plugin uses `window.setTimeout` (as Obsidian's lint asks, for popout windows); Node has none.
(globalThis as { window?: unknown }).window ??= globalThis;
