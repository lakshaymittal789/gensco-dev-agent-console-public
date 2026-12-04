# Netsmartz Dev Agent Console

Single page Vite, React, and TypeScript proof of concept. The agent never merges; every change needs human review.

## Run the frontend demo

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev:backend
```

In a second PowerShell window, from this project folder:

```powershell
npm run dev
```

Vite prints the local URL. With `RUNNER_MODE=demo`, run events are simulated.

## Set up a local Claude Code + Ruflo runner

This runner starts Claude Code's non-interactive CLI in a target repository. Claude Code can use Ruflo tools if the Ruflo MCP server is configured for that same Windows user. It edits files only in `AGENT_WORKSPACE`; it does not commit, push, create a remote PR, or merge. The app shows a local review checkpoint, not a real GitHub PR or live diff/test report.

1. Install Node.js 20+, Git, and Claude Code if needed. Sign in to Claude Code and confirm `claude` works in PowerShell:

   ```powershell
   npm install -g @anthropic-ai/claude-code
   claude
   ```

   Complete the sign-in flow in Claude Code, then exit it.

2. Initialize Ruflo and register its MCP server:

   ```powershell
   npx ruflo@latest init wizard
   claude mcp add ruflo -- npx ruflo@latest mcp start
   claude mcp list
   npx ruflo@latest doctor --fix
   ```

   Confirm `claude mcp list` shows Ruflo. Restart Claude Code after changing MCP configuration. Ruflo MCP registration gives Claude Code tools; Ruflo tools that make their own model API calls may also need an Anthropic API key.

3. Pick a separate local Git checkout for agent work. Do not point it at a folder containing changes you care about without reviewing them first. Copy the backend environment template and edit its target path:

   ```powershell
   Copy-Item .env.backend.example .env.backend
   notepad .env.backend
   ```

   Set `RUNNER_MODE=claude-code` and `AGENT_WORKSPACE=C:/path/to/the/repository`. Leave `RUNNER_MODE=demo` to keep using simulated runs. Keep any `ANTHROPIC_API_KEY` only in this ignored backend env file.

4. Ensure `.env.local` contains `VITE_API_BASE_URL=http://localhost:8787`. Start the backend and frontend in separate PowerShell windows:

   ```powershell
   npm run dev:backend
   ```

   ```powershell
   npm run dev
   ```

The live runner uses the Claude Code CLI's existing sign-in, reads the story and acceptance criteria from the demo data, streams Claude Code output into the six stage cards, and stops the CLI process when the human kill switch is pressed. Ruflo will be used only if its MCP connection is present and the model chooses its tools; the runner reports this honestly. The backend must run on the same machine as Claude Code and the target repository. This local process adapter is not a hosted production backend.

Ruflo's official native Windows setup uses `npx ruflo@latest init wizard` and `claude mcp add ...`; cloning the Ruflo GitHub repository is not required for this setup. See the [Ruflo installation guide](https://github.com/ruvnet/ruflo/wiki/Installation) and [Claude Code CLI reference](https://docs.anthropic.com/en/docs/claude-code/cli-usage).

## Real GitHub mode: clone, edit, push, open a pull request

`RUNNER_MODE=github` is a real backend, not a simulation. A [LangChain](https://js.langchain.com) `RunnableSequence` (`backend/github/pipeline.ts`) orchestrates the workflow; Claude Code (your existing CLI sign-in, no separate API key) decides and makes the actual code edits; plain `git` and [Octokit](https://github.com/octokit/rest.js) do the real GitHub work. End to end, a run:

1. Clones (or fast-forwards an existing clone of) a repo you control into `AGENT_WORKSPACE` and checks out `GITHUB_BASE_BRANCH`.
2. Creates a new branch `agent/<story-id>-<timestamp>`.
3. Runs Claude Code non-interactively in that branch to implement the story (same prompt and six-stage streaming as Claude Code mode).
4. If any files changed: commits, pushes the branch, and opens a real pull request via the GitHub REST API.
5. If nothing changed: stops after step 3 and reports that no branch or PR was created.

The agent never merges. The GitHub token is only used for pushing a branch and opening a PR — a human merges it on GitHub.

**Use a sandbox repo**, not a repo you care about, in case the demo misbehaves.

### Setup

1. Create an empty repo on github.com (e.g. `your-user/netsmartz-agent-sandbox`) with at least one commit on its default branch.
2. Create a GitHub **fine-grained personal access token** (Settings → Developer settings → Personal access tokens → Fine-grained tokens), scoped only to that repo, with **Contents: Read and write** and **Pull requests: Read and write** permissions.
3. Add these lines to `.env.backend` (this file is git-ignored; never commit a real token):

   ```ini
   RUNNER_MODE=github
   AGENT_WORKSPACE=C:/path/to/a/local/folder/for/the/clone
   GITHUB_TOKEN=your-fine-grained-pat
   GITHUB_OWNER=your-github-username-or-org
   GITHUB_REPO=netsmartz-agent-sandbox
   GITHUB_BASE_BRANCH=main
   ```

   `AGENT_WORKSPACE` does not need to exist yet or already be a clone — the backend creates and manages it. Leave `RUNNER_MODE=demo` to keep using simulated runs instead.
4. Start the backend and frontend as in the Claude Code setup above (`npm run dev:backend`, then `npm run dev`).

Sending a story now produces a real pull request on the sandbox repo; the console's "Pull Request" panel links straight to it. Requesting a revision after a github-mode run is not yet supported — rerun the agent for a follow-up change instead.

## API contract

The frontend reads `VITE_API_BASE_URL`. If it is empty, the browser uses mock data and simulates event timers. If set, the frontend uses the local API:

- `GET /stories` returns the story list.
- `POST /runs` accepts `{ "storyId": "AB#2417" }` and returns `{ "id": "run-id" }`.
- `GET /runs/:runId/events` streams Server-Sent Events (`stage-start`, `stage-log`, `stage-done`, `complete`, `stopped`, `failed`).
- `POST /runs/:runId/stop` stops the active demo timer or Claude Code child process.
- `GET /runs/:runId/pull-request` returns a demo PR record in demo mode, a local-only review record in Claude Code mode, or the real pull request URL/number/diff in github mode.
- `POST /pull-requests/:prId/reviews` accepts `{ "decision": "approve" | "changes" }`. This always records a human review acknowledgement only; it never approves or merges anything on GitHub.
- `GET /health` reports the configured runner mode.

Backend settings are read from `.env.backend` (or the process environment): `RUNNER_MODE=demo|claude-code|github`, `AGENT_WORKSPACE`, `CLAUDE_CODE_EXECUTABLE`, optional `ANTHROPIC_API_KEY`, and for github mode `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BASE_BRANCH`. Frontend API URL belongs in `.env.local` as `VITE_API_BASE_URL`; never put credentials in a `VITE_` variable.
