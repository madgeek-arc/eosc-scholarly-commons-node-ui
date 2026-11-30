# Shared folder: keep it identical in both repos

This folder is byte-identical in two repos, which usually sit side by side:

- `resource-catalogue-ui-openaire` (`../resource-catalogue-ui-openaire`)
- `eosc-scholarly-commons-node-ui`, its fork (`../eosc-scholarly-commons-node-ui`)

Work done here goes into both, so the admin pages stay one copy that is moved across whole.

## After changing anything in this folder
1. Finish and test the change in the repo you are in.
2. Bring it to the other repo, asking the user first unless they already asked for both:
   - Copy the folder over: `rsync -a --delete src/app/pages/admin-dashboard/ <other repo>/src/app/pages/admin-dashboard/`.
     Look at `git status` there first, and don't overwrite uncommitted work in the other repo without asking.
   - `diff -r` the two folders: it must print nothing.
3. Port by hand anything the change needs outside this folder: services, entities, `shared/` helpers, `catalogue-ui`.
   Check that the other repo's copy of the file matches before copying it over; where they differ, merge the change in.
   The repos differ on purpose in a few places:
   - API prefix: `/oa/...` in resource-catalogue-ui-openaire, `/node/...` in the fork (the `oa` / `node` field in the services).
   - The fork has its own sign-in, `authGuard`, interceptor and header (`shared/scholarly-commons`), and an NgModule bootstrap.
   - The fork's LESS imports its theme (`src/assets/eosc-scholarly-node-theme/less`) where this repo imports `src/styles/uikit`.
   Keep those differences out of this folder, so it can stay identical.
4. Run the checks in both repos: typecheck, `npm test`, `npm run lint:ci`, `npm run build:prod`. In the fork, use Node 24.
5. Commit in each repo separately. In the other repo, name the commits the work came from.

A hook (`.claude/hooks/admin-sync.mjs`, set in `.claude/settings.json`) lists the files that differ after each edit
here. If the other repo isn't at `../<name>`, set `ADMIN_SYNC_PEER_DIR` to its path.
