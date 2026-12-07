# Changelog

## 0.1.1

- `main.js` is 3.3 MB instead of 10 MB: RDKit's WebAssembly is embedded gzipped, so the plugin
  syncs with Obsidian Sync's Standard plan (5 MB per file). RDKit also starts faster.
- README: the clipboard is written only when you choose a copy item, and never read.

## 0.1.0

First release.

- `smiles`, `smarts` and `reaction` code blocks, drawn by RDKit 2026.09.3.
- Several structures per block, each with an optional label.
- `@highlight: <SMARTS>` colours every match in each molecule.
- `@props:` shows formula, molecular weight, exact mass, cLogP, TPSA, HBD, HBA, rotatable bonds,
  rings and heavy atoms; defaults can be set in settings.
- `@caption:` and `@mode: smarts` (reaction SMARTS).
- Dark-theme colours, adjustable size, abbreviations and stereo labels.
- Errors point at the character where parsing stopped.
- RDKit runs in a Web Worker inside the plugin: no network access, no files read or written.
