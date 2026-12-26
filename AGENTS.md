# AGENTS.md

## Project

CLI tool for Toggl Track time management. TypeScript, runs via `tsx`.

## Stack

- Node 22 + TypeScript (strict mode, ES modules)
- `tsx` for running TS directly
- Config via `~/.config/tgp/config.env` (macOS/Linux) or `%APPDATA%\tgp\config.env` (Windows)
- No framework — plain `fetch` for HTTP, no CLI parser yet

## Commands

See README.md for available commands and usage.

## Guidelines

- **Never commit directly to `main`** — always create a feature branch first
- **Never amend commits** that have been pushed to remote — create a new commit instead
- **After merging a PR**, switch to `main`, run `git pull && git fetch --prune`,
  then delete the local branch (`git branch -D <branch>` — use `-D` since squash
  merges require force delete)
- **When squash-merging a PR**, use `--subject` and `--body` to keep a clean commit
  message. The default includes all commit titles as bullet points in the body, which
  is messy. Example:
  `gh pr merge <number> --squash --subject "feat: add project-rename (#21)" --body "" --delete-branch`
- **Run `gh` commands outside the sandbox**. Sandboxed `gh` may report invalid auth
  or fail to reach GitHub even when the host keychain token is valid.
- **Publishing**: don't assume `npm pack --json` returns an array. npm 12 returned
  an object keyed by package name here. Verify the packed manifest and hash the
  tarball itself, as in `scripts/publish.ts`.
- **Prefer the installed `tgp` CLI** when exercising the tool (`tgp entry-list`, etc.).
  `tsx` is not on PATH; use `tgp` or `npx tsx src/index.ts`. Only drop to a
  one-off script hitting `src/api.ts` directly when no command covers the need
  (e.g. a rolling multi-day window). Use `tgp current` for the running timer.
  `entry-list` selects entries by their local start day, so today's list excludes
  timers started yesterday that are still running. Use `getTimeEntriesForDays`
  in `src/time-entries.ts` for local calendar windows: Toggl's timezone for bare
  dates is unconfirmed, and a local day isn't always 24 hours.
- **Historical moves**: `/me/time_entries` rejects start dates older than about
  three months. Use the Detailed Reports API for older entries and check the
  running timer separately. Even a project/tag-only bulk edit can recalculate
  duration from unchanged timestamps. Compare both against a backup. Budget
  one `tgp project-archive <id>` request per project; bulk PATCH rejects `/active`.

This file describes common mistakes and confusion points that an agent may encounter as
they work on this project. If you ever encounter something that surprises you or
confuses you, please alert the developer working with you and edit AGENTS.md to prevent
future agents from having the issue.

## PR Title Convention

Prefix PR titles with the type of change using conventional commit format:

- `feat:` — new feature or enhancement
- `fix:` — bug fix
- `chore:` — maintenance, tooling, dependency updates
- `docs:` — documentation changes
- `refactor:` — code restructuring without behavior change
- `test:` — adding or updating tests

This matters because CI will use `feat:` and `fix:` PRs for auto-generated release notes, while other types are excluded.

Example PR title: `feat: set up version management and workflow (#42)`

## Code Conventions

- **Usage messages** should use `tgp <command>` (user-facing), not `tsx src/index.ts <command>` (dev-facing)
- **New commands** must be added to `COMMANDS` in `src/registry.ts` — it drives both dispatch
  (`src/cli.ts`) and `tgp --help`. `--help`/`-h` is intercepted before dispatch, so commands
  never see it as an argument. `help` itself is not a registry command: `src/cli.ts` rewrites
  `tgp help <command>` to `tgp <command> --help`.
- **Usage strings and flags are defined once, in the command file.** A command that prints a
  usage line exports `<command>Usage` (e.g. `trackUsage`, without the `Usage:` prefix) and
  uses it in its error; a command with flags exports `<command>Options` (e.g. `trackOptions`)
  parses with `parseCommandLine` in `src/utils.ts`, which returns `positionals`, option
  `values`, and boolean `flags` (keyed by long flag), rejects unknown and repeated flags, and
  supports `--` (end of options) and `--long=value`. Option-only commands use `parseOptions`,
  which also rejects positionals. Value rules live on the option (`allowEmpty`,
  `negativeNumber`); mark options whose value is free text (names, descriptions, notes) with
  `text: true` so a missing-value error can suggest `--long=-value`. The registry references
  both exports, so `--help` can't drift from the parser.
- **`src/cli.ts` checks every command's arguments** with `parseCommandLine` against the
  registry before dispatch, so syntax errors never reach a command: a command without
  `options` takes no flags, and the number of positionals must match `arguments` (mark
  optional ones with `optional: true` and write them in brackets, like `[<entry_id>]`; a test
  keeps the two in sync). Commands with options
  get the raw arguments and parse them again for the values; the others get just the
  positionals. Mark free-text arguments (names, not IDs) with `text: true` so an unknown flag
  in that position suggests `--`, and sensitive ones (API tokens) with `secret: true` so a
  surplus argument isn't echoed in the error. Help flags show help even after `--`.
- **To add a flag**, add it to `<command>Options`, read it from `values`/`flags` in the
  parser, update `<command>Usage`, and add a sample value to `SAMPLE_VALUES` in
  `tests/help.test.ts` (that test fails if a documented option doesn't change the parse
  result). Help text must fit in 80 columns (the `Usage:` line is exempt); break
  `description` lines with `\n`.
- **Bash completion**: test both shapes of `COMP_WORDS` for `--option=value`. macOS
  Bash 3.2 can keep it intact; other setups split out `=` and the value as separate words.
  An attached value like `--tags` is not itself a used flag.

- **Project lookups**: use `getWorkspaceProjects` in `src/projects.ts` for workspace lists.
  A name match on the first page is not necessarily unique: a later page can contain
  another match, including an archived project. Use `findProjectsByName` for name lookups.
- **Entry IDs**: validate supplied IDs with `parseEntryId` in `src/time-entries.ts` before
  any API request. Use the validated string for both lookup and write URLs: a numeric
  ID from a JSON response can round to a different entry above `Number.MAX_SAFE_INTEGER`.
- **API errors**: `src/api.ts` throws `ApiError` (status + body). Branch on the status with
  `isApiStatus(e, 404)`, never by matching digits in `e.message` (a body can contain `1404`).
  `ApiError` lives in `src/api-error.ts`, not `src/api.ts`, because tests mock `../src/api.js`
  wholesale; tests reject with `new ApiError(404, '...')` so `instanceof` works.
- **Failure exit codes**: a command that prints an error to stderr and returns must set
  `process.exitCode = 1` (prefer it to `process.exit(1)`, which can cut off piped stderr).
  Exception: `stop` with no running timer exits 0, since nothing running is the goal.
  `tests/setup.ts` resets `process.exitCode` after each test.

## API Quota (Free Plan)

30 requests per hour, per user, per organization. When developing/testing, be mindful
of this limit. During testing you may see 402 errors — wait for the quota reset
(time shown in the error message).
