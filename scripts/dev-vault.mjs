// Builds the plugin into a ready-to-open test vault (.dev-vault/ by default) with the plugin enabled
// and examples/demo.md as its only note. Pass --watch to rebuild on change.
//   node scripts/dev-vault.mjs [--watch] [vault-dir]
import { spawn } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const watch = args.includes('--watch');
const vault = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(root, '.dev-vault'));
const { id } = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'));

await mkdir(path.join(vault, '.obsidian'), { recursive: true });
await writeFile(path.join(vault, '.obsidian', 'community-plugins.json'), JSON.stringify([id], null, 2));
await copyFile(path.join(root, 'examples', 'demo.md'), path.join(vault, 'Demo.md'));

const build = spawn(process.execPath, [path.join(root, 'scripts', 'build.mjs'), '--vault', vault, ...(watch ? ['--watch'] : [])], {
	stdio: 'inherit',
});
build.on('exit', (code) => {
	if (code === 0 && !watch) console.log(`\nVault ready: ${vault}\nOpen it in Obsidian with "Open folder as vault".`);
	process.exitCode = code ?? 1;
});
