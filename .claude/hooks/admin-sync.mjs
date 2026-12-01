#!/usr/bin/env node
// Keeps src/app/pages/admin-dashboard in step between resource-catalogue-ui-openaire and eosc-scholarly-commons-node-ui.
// The folder is identical in both repos except the files listed in its .sync-exceptions. The same script is in both.
//
// As a PostToolUse hook (from .claude/settings.json): node admin-sync.mjs <path of the other repo, relative to this one>
//   After an edit in the folder, or any Bash command, tells the agent what differs from the other repo's copy, but only
//   when that changed since it last said so in this session: read-only commands stay quiet, a git checkout is noticed.
// By hand: node .claude/hooks/admin-sync.mjs --check <path of the other repo>
//   Prints what differs and exits 1, or prints nothing and exits 0.
// ADMIN_SYNC_PEER_DIR overrides the path, for checkouts that are not side by side.
import {createHash} from 'node:crypto';
import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, relative, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const FOLDER = 'src/app/pages/admin-dashboard';
const EXCEPTIONS = '.sync-exceptions';
const SHOWN = 15;

const here = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const check = process.argv[2] === '--check';
const peerArg = process.env.ADMIN_SYNC_PEER_DIR ?? process.argv[check ? 3 : 2] ?? '';

if (check) {
  const {problems} = compare(resolve(process.cwd(), peerArg));
  if (problems) {
    process.stdout.write(`${problems}\n`);
    process.exit(1);
  }
  process.exit(0);
}

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const tool = input.tool_input ?? {};
if (input.tool_name !== 'Bash' && !String(tool.file_path ?? tool.notebook_path ?? '').includes(`/${FOLDER}/`)) {
  process.exit(0);
}

const peer = resolve(here, peerArg);
const {problems, state} = compare(peer);
// The state last told in this session, so a command that changes nothing in the folder says nothing.
const memo = join(tmpdir(), `admin-sync-${hash(`${here}\n${peer}\n${input.session_id ?? ''}`)}`);
const told = existsSync(memo) ? readFileSync(memo, 'utf8') : hash('');
const now = hash(state);
if (now === told) {
  process.exit(0);
}
writeFileSync(memo, now);
if (problems) {
  process.stdout.write(JSON.stringify({hookSpecificOutput: {hookEventName: 'PostToolUse', additionalContext:
    `${problems}\nWhen this piece of work is done, follow ${FOLDER}/CLAUDE.md: bring the change to the other repo too `
    + `(ask the user first if they have not asked for that), and port any change it needs outside the folder.`}}));
}

/**
 * What differs from the other repo's copy: `problems`, as text for the agent ('' when the folders are in step), and
 * `state`, which also holds the differing files' contents, so that editing an already differing file is told again.
 */
function compare(peer) {
  const ours = join(here, FOLDER);
  const theirs = join(peer, FOLDER);
  if (!existsSync(theirs)) {
    const problems = `admin-dashboard sync: the other repo's copy was not found at ${theirs}. Set ADMIN_SYNC_PEER_DIR `
      + `to that repo's path, or tell the user the change still has to be copied there (see ${FOLDER}/CLAUDE.md).`;
    return {problems, state: problems};
  }

  const exceptions = readExceptions(join(ours, EXCEPTIONS));
  const all = [...new Set([...files(ours), ...files(theirs)])].sort();
  const differs = file => {
    const a = join(ours, file);
    const b = join(theirs, file);
    return !existsSync(a) || !existsSync(b) || !readFileSync(a).equals(readFileSync(b));
  };
  const differing = all.filter(file => !exceptions.some(entry => covers(entry, file)) && differs(file));
  const stale = exceptions.filter(entry => !all.some(file => covers(entry, file) && differs(file)));
  const unexplained = exceptions.filter(entry => !entry.reason);

  const sections = [];
  if (differing.length) {
    const shown = differing.slice(0, SHOWN).map(file => `  ${file}`).join('\n');
    const more = differing.length > SHOWN ? `\n  …and ${differing.length - SHOWN} more` : '';
    sections.push(`${FOLDER} differs from the copy in ${peer}, outside the files ${EXCEPTIONS} lists:\n${shown}${more}`);
  }
  if (stale.length) {
    sections.push(`${EXCEPTIONS} lists files that no longer differ (or don't exist); remove these entries:\n`
      + stale.map(entry => `  ${entry.path}`).join('\n'));
  }
  if (unexplained.length) {
    sections.push(`${EXCEPTIONS} entries without a reason; add one after the path:\n`
      + unexplained.map(entry => `  ${entry.path}`).join('\n'));
  }
  const problems = sections.length ? `admin-dashboard sync: ${sections.join('\n')}` : '';
  const contents = differing.map(file => `${file} ${hash(read(join(ours, file)))} ${hash(read(join(theirs, file)))}`);
  return {problems, state: [problems, ...contents].join('\n')};
}

/** The entries of .sync-exceptions: `<path relative to the folder>  <reason>`; a path ending in / covers a subfolder. */
function readExceptions(path) {
  return read(path).split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => {
      const [entry, ...reason] = line.split(/\s+/);
      return {path: entry.replace(/^\.\//, ''), reason: reason.join(' ')};
    });
}

function covers(entry, file) {
  return entry.path.endsWith('/') ? file.startsWith(entry.path) : file === entry.path;
}

function files(dir) {
  return existsSync(dir)
    ? readdirSync(dir, {recursive: true, withFileTypes: true})
      .filter(entry => entry.isFile())
      .map(entry => relative(dir, join(entry.parentPath, entry.name)))
    : [];
}

function read(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

function hash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}
