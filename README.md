# RDKit Structures

Draw chemical structures in Obsidian from **SMILES**, **SMARTS** and **reaction SMILES**, rendered
by [RDKit](https://www.rdkit.org). Highlight substructures and show molecular properties, in
Reading view and Live Preview, on desktop and mobile.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/preview-dark.jpg">
  <img src="docs/preview-light.jpg" alt="An Obsidian note showing ibuprofen, naproxen and flurbiprofen with their carboxylic acid groups highlighted and their formula, molecular weight and cLogP listed below each, then a Suzuki coupling to flurbiprofen with Pd over the arrow, then a SMARTS pattern for a carboxylic acid.">
</picture>

The note behind this picture is [examples/profens.md](examples/profens.md). The smallest block is
one line:

~~~markdown
```smiles
CC(=O)Oc1ccccc1C(=O)O aspirin
```
~~~

## Features

- `smiles`, `smarts` and `reaction` code blocks.
- Several structures per block, side by side, each with its own label.
- Highlight every match of a SMARTS pattern in each molecule.
- Formula, molecular weight, cLogP, TPSA and more under each molecule.
- Reactions with reactants, agents over the arrow, and products, as reaction SMILES or SMARTS.
- Error messages point at the character where parsing stopped.
- Follows light and dark themes.
- Works offline. RDKit runs inside the plugin; nothing is sent anywhere.

## Writing structures

### Molecules

One SMILES string per line. Text after the first space is the label, as in `.smi` files:

~~~markdown
```smiles
CCO ethanol
c1ccccc1 benzene
[Na+].[Cl-] table salt
```
~~~

### SMARTS patterns

~~~markdown
```smarts
[CX3](=O)[OX2H1] carboxylic acid
[C,N;!H0]~* C or N with a hydrogen
```
~~~

RDKit draws a pattern's atoms and bonds but not every constraint (such as `X3` or `H1`), so the
pattern text is shown under each drawing.

### Reactions

Reactants, optional agents, and products, separated by `>`:

~~~markdown
```reaction
CCO.CC(=O)O>[H+]>CCOC(C)=O.O esterification
```
~~~

Lines are read as reaction SMILES. Add `@mode: smarts` to read them as reaction SMARTS (for
example, reaction templates with atom maps).

### Options

Options are lines starting with `@`, anywhere in the block:

| Option | Blocks | What it does |
| --- | --- | --- |
| `@caption: text` | all | Text under the structures. |
| `@highlight: SMARTS` | `smiles` | Colours every match of the pattern in each molecule. |
| `@props: formula, mw` | `smiles` | Properties under each molecule. `all` or `none` also work. |
| `@mode: smarts` | `reaction` | Read reaction lines as reaction SMARTS. |

~~~markdown
```smiles
@caption: Carboxylic acids
@highlight: [CX3](=O)[OX2H1]
@props: formula, mw, logp
CC(=O)Oc1ccccc1C(=O)O aspirin
OC(=O)CCC(=O)O succinic acid
```
~~~

Properties: `formula`, `mw` (average molecular weight), `exactmw` (monoisotopic mass), `logp`
(Crippen cLogP), `tpsa`, `hbd`, `hba`, `rotb` (rotatable bonds), `rings`, `heavy` (heavy atoms).

A block holds up to 50 structures, and each line up to 2,000 characters.

### Copying

Right-click (or long-press) a structure to copy its SMILES, SMARTS or reaction string, or the
drawing as SVG. This is the only time the plugin touches the clipboard: it writes to it when you
choose a copy item, and never reads it.

## Settings

| Setting | What it does |
| --- | --- |
| **Size** | Size of the drawings, 25–300 %. |
| **Follow dark themes** | Theme-coloured bonds and lighter atom colours in dark themes. Off: a white card. |
| **Abbreviate common groups** | Draw tBu, CF3, OMe and similar groups as labels. |
| **Stereo labels** | Label stereocentres (R/S) and double bonds (E/Z). |
| **Properties under molecules** | Properties shown under every molecule unless a block sets `@props`. |
| **Timeout** | How long one structure may take to draw (default 3 s). |

The command **Restart the drawing engine** starts RDKit afresh and redraws everything.

## Privacy and security

- **No network.** RDKit's WebAssembly module is embedded in `main.js`. The plugin never downloads
  code or data.
- **Clipboard only on request.** The plugin writes to the clipboard only when you choose a copy
  item from a structure's menu, and never reads it.
- **No file access.** The plugin reads only the code blocks Obsidian gives it, and never reads or
  writes vault files.
- **Isolated engine.** RDKit runs in a Web Worker with a time limit for each drawing. A structure
  that hangs or crashes RDKit cannot freeze Obsidian.
- **No HTML injection.** Drawings are parsed as XML and filtered against an allowlist of SVG
  elements and attributes before they reach the page. The plugin never uses `innerHTML`, `eval` or
  `new Function`. CI checks the built `main.js` for these and fails if they appear.
- **Verifiable releases.** GitHub Actions builds every release from its tag and attaches signed
  build provenance. To check a downloaded file:

  ```bash
  gh attestation verify main.js -R mariusrueve/obsidian-rdkit-structures
  ```

`main.js` is about 3.3 MB because it contains RDKit, with its WebAssembly gzipped so the file stays
under Obsidian Sync's 5 MB limit. RDKit starts only when a note with a chemistry block is opened.

## Installing

From Obsidian: **Settings → Community plugins → Browse**, search for **RDKit Structures**, then
**Install** and **Enable**.

Before the plugin is in the directory, install it with [BRAT](https://github.com/TfTHacker/obsidian42-brat)
using `mariusrueve/obsidian-rdkit-structures`. To install by hand, download `main.js`, `manifest.json` and
`styles.css` from the latest release into `<vault>/.obsidian/plugins/rdkit-structures/`.

Requires Obsidian 1.13 or later.

## Developing

```bash
npm ci
npm run check        # typecheck, lint (eslint-plugin-obsidianmd), tests, build, bundle check
npm run vault        # build into .dev-vault/ with the notes in examples/; open it as a vault
npm run vault:watch  # the same, rebuilding on change
```

- `src/worker/` runs in the Web Worker: `draw.ts` holds everything done with RDKit, and is tested
  in Node against the real RDKit build.
- `src/engine/host.ts` queues drawings and handles timeouts, crashes and restarts.
- `src/render/` turns results into DOM: SVG sanitizing, the block view and the cache.
- `scripts/build.mjs` builds the worker (RDKit and its WASM included) and embeds it in `main.js`.
- `scripts/browser-smoke.mjs <dir>` writes a page that runs the real worker bundle in any
  browser.

Releases: `npm version <x.y.z>`, add the version's section to `CHANGELOG.md`, then push the tag.
The release workflow builds, attests and publishes.

## Credits and license

Structures are drawn by [RDKit](https://github.com/rdkit/rdkit) through RDKit.js. The licenses of
everything bundled in `main.js` are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Released under the [MIT License](LICENSE).
