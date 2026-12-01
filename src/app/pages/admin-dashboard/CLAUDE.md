# Shared folder: keep it in step in both repos

This folder is shared by two repos, which usually sit side by side:

- `resource-catalogue-ui-openaire` (`../resource-catalogue-ui-openaire`)
- `eosc-scholarly-commons-node-ui`, its fork (`../eosc-scholarly-commons-node-ui`)

It is byte-identical in both, except the files listed in `.sync-exceptions`. Work done here goes into both, so the
admin pages stay one copy that is moved across whole.

## Differing on purpose: `.sync-exceptions`
When one repo needs a file to differ, such as a tab, column, filter or action shown in only one of them, list that
file in `.sync-exceptions` with the reason: `<path relative to this folder>  <why>`. A path ending in `/` covers a
subfolder. The list itself is the same in both repos.

- Keep the difference as small as the need: everything else in a listed file still matches the other repo, and
  changes to the shared parts are brought across by hand, so the two don't drift apart.
- Remove the entry once the files match again. The hook reports entries that no longer differ, and entries without a reason.

## After changing anything in this folder
1. Finish and test the change in the repo you are in.
2. Bring it to the other repo, asking the user first unless they already asked for both. Look at `git status` there
   first, and don't overwrite uncommitted work in the other repo without asking.
   - Copy the folder over, leaving the listed files alone (rsync's `--delete` keeps excluded files):
     ```
     rsync -a --delete \
       --exclude-from=<(sed -n 's|^\([^#[:space:]][^[:space:]]*\).*|/\1|p' src/app/pages/admin-dashboard/.sync-exceptions) \
       src/app/pages/admin-dashboard/ <other repo>/src/app/pages/admin-dashboard/
     ```
   - Merge any change to a listed file by hand.
   - `node .claude/hooks/admin-sync.mjs --check <other repo>` must print nothing.
3. Port by hand anything the change needs outside this folder: services, entities, `shared/` helpers, `catalogue-ui`.
   Check that the other repo's copy of the file matches before copying it over; where they differ, merge the change in.
   The repos differ on purpose in a few places:
   - API prefix: `/oa/...` in resource-catalogue-ui-openaire, `/node/...` in the fork (the `oa` / `node` field in the services).
   - The fork has its own sign-in, `authGuard`, interceptor and header (`shared/scholarly-commons`), and an NgModule bootstrap.
   - The fork's LESS imports its theme (`src/assets/eosc-scholarly-node-theme/less`) where this repo imports `src/styles/uikit`.
   Keep those differences out of this folder; what must differ inside it goes in `.sync-exceptions`.
4. Run the checks in both repos: typecheck, `npm test`, `npm run lint:ci`, `npm run build:prod`. In the fork, use Node 24.
5. Commit in each repo separately. In the other repo, name the commits the work came from.

A hook (`.claude/hooks/admin-sync.mjs`, set in `.claude/settings.json`, the same in both repos) reports what differs
outside the listed files after an edit here or a shell command, when that changed since it last said so. If the
other repo isn't at `../<name>`, set `ADMIN_SYNC_PEER_DIR` to its path.
