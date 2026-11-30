#!/usr/bin/env node
// PostToolUse hook: after a change to src/app/pages/admin-dashboard, tells the agent which files differ from the
// other repo's copy of that folder, which is kept byte-identical in resource-catalogue-ui-openaire and
// eosc-scholarly-commons-node-ui. The same script is in both repos.
//
// Usage (from .claude/settings.json): node admin-sync.mjs <default path of the other repo, relative to this one>
// ADMIN_SYNC_PEER_DIR overrides that path, for checkouts that are not side by side.
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';

const FOLDER = 'src/app/pages/admin-dashboard';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const tool = input.tool_input ?? {};
const touched = input.tool_name === 'Bash'
  ? String(tool.command ?? '').includes('admin-dashboard')
  : String(tool.file_path ?? tool.notebook_path ?? '').includes(`/${FOLDER}/`);
if (!touched) {
  process.exit(0);
}

const here = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
const peer = resolve(here, process.env.ADMIN_SYNC_PEER_DIR ?? process.argv[2] ?? '');
const ours = join(here, FOLDER);
const theirs = join(peer, FOLDER);

const say = text => {
  process.stdout.write(JSON.stringify({hookSpecificOutput: {hookEventName: 'PostToolUse', additionalContext: text}}));
  process.exit(0);
};

if (!existsSync(theirs)) {
  say(`admin-dashboard sync: the other repo's copy was not found at ${theirs}. Set ADMIN_SYNC_PEER_DIR to that repo's `
    + `path, or tell the user the change still has to be copied there (see ${FOLDER}/CLAUDE.md).`);
}

const files = dir => existsSync(dir)
  ? readdirSync(dir, {recursive: true, withFileTypes: true})
    .filter(entry => entry.isFile())
    .map(entry => relative(dir, join(entry.parentPath, entry.name)))
  : [];

const differing = [...new Set([...files(ours), ...files(theirs)])].sort().filter(file => {
  const a = join(ours, file);
  const b = join(theirs, file);
  return !existsSync(a) || !existsSync(b) || !readFileSync(a).equals(readFileSync(b));
});

if (differing.length === 0) {
  process.exit(0);
}

const shown = differing.slice(0, 15).map(file => `  ${file}`).join('\n');
const more = differing.length > 15 ? `\n  …and ${differing.length - 15} more` : '';
say(`admin-dashboard sync: ${FOLDER} now differs from the copy in ${peer}:\n${shown}${more}\n`
  + `When this piece of work is done, follow ${FOLDER}/CLAUDE.md: bring the change to the other repo too (ask the `
  + `user first if they have not asked for that), and port any change it needs outside the folder.`);
