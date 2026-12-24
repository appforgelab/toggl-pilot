# Publishing

## Identity

- **npm package**: `toggl-pilot`
- **Binary command**: `tgp`

## Releasing

### PR Title Convention

Prefix PR titles with the type of change:

- `feat:` — new feature or enhancement (included in release notes)
- `fix:` — bug fix (included in release notes)
- `chore:`, `docs:`, `refactor:`, `test:` — excluded from release notes

### Release Process (via GitHub Actions)

The release uses two manual workflows.

#### Step 1: Prepare Release

1. Go to **Actions → Prepare Release → Run workflow**
2. Select bump type: `patch`, `minor`, or `major`
3. The workflow will:
   - Create a `release/vX.Y.Z` branch with the version bump
   - Create a PR with auto-generated release notes from `feat:`/`fix:` commits
   - Create a **draft** GitHub Release

#### Step 2: Review & Merge

1. Review the PR (package.json + package-lock.json version bump)
2. Review the generated release notes under **Releases → draft** and edit as needed.
3. For each change in the draft, check the merged PR and credit external contributors by
   GitHub handle and PR number. The number in the commit subject may refer to an issue.
   For example:
   `Validate track and entry-edit input before spending API quota. Thanks to @jay23606 (#312).`
4. Merge the PR

#### Step 3: Publish

1. Go to **Actions → Publish → Run workflow** and select `main` after merging the version bump.
2. The workflow runs checks, builds once, packs the CLI and runs `--help` from the unpacked tarball.
3. It checks the package name, version and binary against the intended release, then looks up the
   GitHub Release, remote tag and npm version before making any remote changes.
4. It pushes the tag for the workflow commit and publishes the tested tarball without rebuilding.
   Only after verifying the tag and npm's SHA-512 integrity does it publish the reviewed draft.

#### Recover a failed Publish run

Open the **original Publish run** and choose **Re-run failed jobs**. This uses the original commit
even if `main` has advanced. Do not run Prepare Release again or delete a tag to unblock a retry.
Only one Publish run executes at a time.

- **Checks, build or packaging failed:** no new tag was pushed. Retry transient failures.
  If a code fix is needed, merge it and start a new Publish run only if nothing was tagged or published.
- **Tag pushed, npm missing:** the run reuses the tag if it points to the same commit and publishes the tarball.
- **npm upload succeeded or its outcome is uncertain:** check that the version is visible on npm before retrying.
  The run skips uploading when the rebuilt tarball matches npm and finishes the draft.
- **Already complete:** a matching tag, matching npm package and public GitHub Release need no changes.

If a lookup fails, restore access or wait for the service to recover, then retry. A registry error
(including a package-level 404) is not evidence that a version is absent.
If the draft is missing, check the prepared release and its notes. If a tag points elsewhere, the package
integrity differs, or a published release is missing an earlier step, stop and investigate the original
run and artifacts. Never move a tag or overwrite a published version; use a new version for corrected contents.

### Prerequisites

- npm trusted publisher configured on npmjs.com for this repo and `publish.yaml` workflow
- No `NPM_TOKEN` secret needed — OIDC handles authentication automatically

## Future Interface Expansion

The `toggl-pilot` name scales beyond CLI:

- `tgp` — CLI mode (current)
- `tgp` — TUI mode (just `tgp` with no args, see interactive-mode.md)
- Desktop app — `toggl-pilot` works as an app name too
