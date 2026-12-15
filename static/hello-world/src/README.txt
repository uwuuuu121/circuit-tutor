Circuit Tutor V4 — Cloud learning records and dashboard

1. Extract the ZIP into Downloads, preserving the Circuit-Tutor-V4 folder.
2. Save and close any unsaved changes in VS Code. In Terminal run:
   bash ~/Downloads/Circuit-Tutor-V4/apply-update.sh
   This updates static/hello-world/src/App.js, src/index.js and manifest.yml,
   and backs up the originals on your Desktop. Your Forge app ID is preserved.
   If your existing manifest already has permissions but not storage:app,
   the script stops. Add storage:app under permissions.scopes, then rerun.
3. Run separately, stopping if a command reports an error:
   cd ~/Desktop/circuit-tutor
   npm install @forge/kvs
   cd static/hello-world
   npm run build
   cd ../..
   forge deploy
   forge install --upgrade
   Select Confluence, your existing site, development environment if asked,
   and approve the new storage:app scope.
4. Refresh Confluence. Complete all three practice questions and click
   Finish practice. Wait for the saved confirmation. Open Learning Dashboard,
   verify the record, refresh the browser and check again. KVS queries can lag
   briefly; use Refresh progress if needed.
5. After testing, commit the updated source, manifest, package.json and lockfile.

Record semantics: One immutable summary per finished practice circuit, scoped
by the authenticated account and app installation. No previous session-only
records are imported. First-check success is measured among all three stages
of finished circuits; a revealed stage is unsuccessful. Solved without reveal
allows hints and retries. A chapter is mastered when a single circuit has 3/3
unrevealed solutions. Dashboard progress is the best score, not curriculum
coverage or certified proficiency. Incomplete practice is not persisted.
Scores are client-reported and not suitable for graded/certified assessment.
Development and production storage are separate. Records have no explicit
expiry, but remain subject to app installation lifecycle and Forge limits.
No external services or tokens are added. Queries are paginated; the dashboard
loads the history, so very large histories may need a rollup design later.
