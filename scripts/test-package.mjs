// Packs the CLI, installs the tarball and scaffolds a bot from it
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BOT_NAME = 'smoke-test-bot';
const repoDir = path.join(import.meta.dirname, '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'create-bot-test-'));
const botDir = path.join(tmpDir, BOT_NAME);

const run = (cwd, command, ...args) => {
	console.log(`\n$ ${command} ${args.join(' ')}`);
	execFileSync(command, args, { cwd, stdio: 'inherit' });
};

try {
	run(repoDir, 'npm', 'pack', '--pack-destination', tmpDir);
	const tarball = fs.readdirSync(tmpDir).find((f) => f.endsWith('.tgz'));
	assert.ok(tarball, 'npm pack produced no tarball');

	const cliDir = path.join(tmpDir, 'cli');
	fs.mkdirSync(cliDir);
	run(cliDir, 'npm', 'install', '--prefix', cliDir, path.join(tmpDir, tarball));
	run(
		tmpDir,
		path.join(cliDir, 'node_modules', '.bin', 'create-cloudflare-grammy-bot'),
		BOT_NAME
	);

	// Without a working .gitignore, users would commit their bot token.
	assert.ok(
		fs.existsSync(path.join(botDir, '.gitignore')),
		'scaffolded project has no .gitignore'
	);
	// The developer's global gitignore is disabled so it can't mask a missing rule.
	for (const file of ['.dev.vars', 'node_modules']) {
		run(
			botDir,
			'git',
			'-c',
			'core.excludesFile=/dev/null',
			'check-ignore',
			file
		);
	}
	assert.ok(
		!fs.existsSync(path.join(botDir, '_gitignore')),
		'_gitignore was not renamed'
	);

	const pkg = JSON.parse(
		fs.readFileSync(path.join(botDir, 'package.json'), 'utf8')
	);
	assert.equal(pkg.name, BOT_NAME);
	assert.match(
		fs.readFileSync(path.join(botDir, 'wrangler.jsonc'), 'utf8'),
		new RegExp(`"name": "${BOT_NAME}"`)
	);

	run(botDir, 'npm', 'test');
	run(botDir, 'npm', 'run', 'typecheck');

	console.log('\nPackage test passed.');
} finally {
	fs.rmSync(tmpDir, { recursive: true, force: true });
}
