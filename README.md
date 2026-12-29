# CodeShift

**Agentic Code Migrator**

CodeShift takes a set of source files and a migration goal, such as "Migrate from JavaScript to TypeScript", and walks you through the migration in the browser: analyze, plan, rewrite, validate, then download the result as a zip with a report.

It runs on your own machine. Analysis, planning and review use a local model through [Ollama](https://ollama.com). The rewrite step can use Ollama or, if you add an API key, Anthropic's Claude API.

## How it works

| Step     | Done by code (repeatable)                                                                                  | Done by the model                                        |
| -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Analyze  | Line and import counts, language, complexity, key patterns, effort estimate                                | Patterns that matter for your goal, and a short summary  |
| Plan     | Matching the file names in the plan to your uploaded paths                                                 | The ordered steps, based on each file's imports and first lines |
| Rewrite  | Which files are rewritten, TypeScript file names (picked from the output), removing markdown, rejecting empty or cut off output | The new file contents                                    |
| Validate | Syntax check, leftover pattern rules, pass or fail, score                                                  | Optional notes                                           |

By default only code files (`ts`, `tsx`, `js`, `jsx`, `mjs`, `cjs`, `mts`, `cts`) are rewritten. JSON, CSS and Markdown files are analyzed and given to the planner, then left as they are and listed in the report as not changed. A checkbox on the rewrite page includes them.

Files are rewritten one at a time. If one fails, the others carry on and you can retry it. Cancel stops the current request and the run.

Files are renamed only when the goal points to TypeScript, for example "to TypeScript" or "into TS": `.js` to `.ts`, `.jsx` to `.tsx`, `.mjs` to `.mts` and `.cjs` to `.cts`. A `.js` file whose rewritten code contains JSX becomes `.tsx` instead. A file keeps its name if the new one belongs to another file.

## Providers and privacy

- **Ollama** is the default. Requests go from the app's server to your Ollama instance. With the default `OLLAMA_API` your files stay on your machine.
- **Claude API** is optional and applies to the rewrite step only. When you pick it, the contents of each file being rewritten are sent to Anthropic, along with your goal and the plan notes. The key is read on the server and is never sent to the browser.

The browser keeps your files and results in `sessionStorage` so a reload does not lose them. They are cleared when you finish or close the tab.

The app is meant to run on your own machine. **Hosting it publicly is not supported**: the API routes have no sign-in, so anyone who can reach them can use your model and your API key. Claude rewrites have a simple in-memory rate limit, which is not a substitute for authentication.

## Install and run

You need Node.js 20.9 or newer, [pnpm](https://pnpm.io) and Ollama.

```bash
git clone https://github.com/Prabodh-dev/agentic-code-migrator.git
cd agentic-code-migrator
pnpm install
```

Start Ollama and download the default model:

```bash
ollama serve
```

```bash
ollama pull codellama:7b
```

Optionally copy the example settings and edit them:

```bash
cp .env.example .env.local
```

Run the app and open http://localhost:3000:

```bash
pnpm dev
```

For a production build, run `pnpm build` and then `pnpm start`.

## Usage

1. Drop files or folders on the first page, or use the folder picker. To try it out, choose the [`examples/legacy-app`](examples/legacy-app) folder.
2. Describe the goal or pick a preset.
3. Run the analysis, then generate the plan.
4. Choose a provider and rewrite. Only code files are rewritten unless you tick "Also rewrite JSON, CSS and Markdown files", which is off by default because it can break configuration files.
5. Validate the results.
6. Download the zip. It keeps your folder structure, contains only the files that were rewritten, and includes `MIGRATION_REPORT.md`.

## Environment variables

All are optional.

| Variable              | Default                  | Purpose                                     |
| --------------------- | ------------------------ | ------------------------------------------- |
| `OLLAMA_API`          | `http://localhost:11434` | Ollama server URL                           |
| `OLLAMA_MODEL`        | `codellama:7b`           | Model used by Ollama                        |
| `OLLAMA_NUM_CTX`      | `8192`                   | Context window in tokens                    |
| `OLLAMA_NUM_PREDICT`  | `4096`                   | Longest answer in tokens                    |
| `ANTHROPIC_API_KEY`   | none                     | Enables the Claude option                   |
| `ANTHROPIC_MODEL`     | `claude-sonnet-5-5`      | Claude model                                |
| `RATE_LIMIT_PER_HOUR` | `60`                     | Claude rewrite requests per address per hour |

The rate limit applies to Claude only and counts one request per file, including retries, so raise it if you rewrite more than 60 files with Claude within an hour. Ollama rewrites are not limited.

## Validation

Validation is a **syntax check, not a type check**. `.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`, `.mjs` and `.cjs` files are parsed with the TypeScript compiler, and `.json` files with `JSON.parse`. CSS and Markdown are not checked, and the result says so. Code that parses can still have type errors, missing imports or changed behaviour.

Each file starts at 100:

| Finding                  | Effect                              |
| ------------------------ | ----------------------------------- |
| Empty output             | score 0, fails                      |
| Each syntax error        | minus 30, fails                     |
| Each kind of leftover    | minus 10, at most 30 in total       |
| Each note from the model | minus 5, at most 10 in total        |

The score never goes below 0. A file passes when it is not empty and has no syntax errors.

Leftover rules depend on the goal, for example `require()` after a move to ES modules, class components or `this.setState` after a move to hooks, or explicit `any` after a move to TypeScript.

The model review is advisory. It can lower the score by the amount above but cannot make a broken file pass. It sees the start and end of long files, and validation still works when Ollama is not running.

## Limits

- At most 50 files, 200 KB per file and 1 MB in total
- Supported types: `ts`, `tsx`, `js`, `jsx`, `mjs`, `cjs`, `mts`, `cts`, `json`, `css`, `md`
- `node_modules` and `.git` folders are ignored
- With Ollama, a file and its rewrite both have to fit the context window. At the defaults that means files up to roughly 13 KB, far below the upload limit. Larger files are reported as failed instead of being saved half finished; raise `OLLAMA_NUM_CTX` and `OLLAMA_NUM_PREDICT` if your model and machine allow it
- With Claude, answers are capped at 16,000 tokens and cut off answers are reported as failed

## Testing

```bash
pnpm test
```

```bash
pnpm lint
```

```bash
pnpm typecheck
```

The tests run offline. They need neither Ollama nor an API key.

## Project structure

```
src/
  app/
    page.tsx              upload and goal
    migrate/              analyze, plan, rewrite, validate and export pages
    api/                  analyze, plan, migrate, validate and providers routes
  components/             analysis results and plan stepper
  hooks/                  session restore and provider status
  lib/
    llm/                  Ollama and Claude clients, output cleaning, JSON parsing
    analysis/             static analysis
    validation/           syntax check, leftover rules, score
    api/                  request parsing, errors, rate limit
    export/               report and zip
  store/                  Zustand store
tests/                    Vitest tests
examples/legacy-app/      sample input
```

## Known limitations

- Small local models make mistakes. Review every rewritten file before using it.
- The syntax check does not check types, and nothing runs or tests the migrated code.
- Files are rewritten one at a time, and each rewrite sees only its own file and the plan notes, so imports between files can drift.
- Renaming a file does not update configuration such as `package.json` entry points.
- Very large sessions may not fit in `sessionStorage`. The app warns you, and results then last only until a reload.

## Author

Prabodh
