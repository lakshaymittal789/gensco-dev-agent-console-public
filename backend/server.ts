import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync, type ChildProcess } from 'node:child_process'
import { STORIES, STAGES, type Story } from '../src/data/mock.ts'
import { launchClaudeRun, stopClaudeRun } from './claude-runner.ts'
import { createSession, validateSession } from './auth.ts'
import { launchGithubRun, type GithubRunResult } from './github/run-github-agent.ts'
import type { RepoConfig } from './github/git-ops.ts'
import { finalizePipeline, prepareWorkspacePipeline, type RevisionTarget } from './github/pipeline.ts'
import { applyPatch } from './github/git-ops.ts'
import type { QaLiveEvent } from '../src/data/qa.ts'
import { buildPlayback, playbackAvailable } from './qa/playback.ts'

function loadBackendEnv() {
  const file = resolve(process.cwd(), '.env.backend')
  if (!existsSync(file)) return
  // A real, pre-set environment variable always wins over the file. Within the file itself, the
  // last occurrence of a key wins (not the first) so editing or appending a corrected line works.
  const presetKeys = new Set(Object.keys(process.env))
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match || presetKeys.has(match[1])) continue
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    process.env[match[1]] = value
  }
}
loadBackendEnv()

type RunEvent = { type: 'stage-start' | 'stage-log' | 'stage-done' | 'complete' | 'stopped' | 'failed' | 'qa'; stage: number; agent?: string; message?: string; tokens?: number; qa?: QaLiveEvent }
type RunRecord = {
  id: string
  storyId: string
  status: 'running' | 'complete' | 'stopped' | 'failed'
  events: RunEvent[]
  listeners: Set<(event: RunEvent) => void>
  timers: Set<ReturnType<typeof setTimeout>>
  child?: ChildProcess
  localOnly?: boolean
  review?: 'approve' | 'changes'
  workspace?: string
  sourceRepo?: string
  baseBranch?: string
  githubStop?: () => void
  githubPr?: GithubRunResult
  story?: Story
}

// Stories picked from the hardcoded demo backlog are looked up by id; a story a user typed into the
// "Create story" form lives only in the browser, so it rides along on the request body instead.
function parseCustomStory(storyId: string, raw: unknown): Story | undefined {
  if (!storyId || !raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  if (value.id !== storyId) return undefined
  if (typeof value.title !== 'string' || !value.title.trim()) return undefined
  if (!Array.isArray(value.ac) || !value.ac.length || !value.ac.every(item => typeof item === 'string' && item.trim())) return undefined
  const pts = typeof value.pts === 'number' && Number.isFinite(value.pts) ? value.pts : 3
  return { id: storyId, title: value.title.trim().slice(0, 200), pts, ac: value.ac.map(item => (item as string).trim().slice(0, 500)).slice(0, 20) }
}

function getWorkspaceDiff(cwd: string): { diff: string; stat: string } {
  try {
    execFileSync('git', ['add', '--intent-to-add', '--all'], { cwd, stdio: 'ignore' })
    const diff = execFileSync('git', ['diff', '--no-color'], { cwd, encoding: 'utf8', maxBuffer: 10_000_000 })
    const stat = execFileSync('git', ['diff', '--no-color', '--stat'], { cwd, encoding: 'utf8', maxBuffer: 10_000_000 })
    return { diff, stat }
  } catch {
    return { diff: '', stat: '' }
  }
}

const runs = new Map<string, RunRecord>()
const PUBLIC_PATHS = new Set(['/health', '/auth/session'])
const port = Number(process.env.PORT ?? 8787)
const host = process.env.HOST ?? '127.0.0.1'
const runnerMode = process.env.RUNNER_MODE ?? 'demo'
const allowedOrigins = new Set((process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173,https://netsmartz-dev-agent-console.vercel.app').split(',').map(value => value.trim()).filter(Boolean))

function sendJson(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  let body = ''
  for await (const chunk of request) {
    body += chunk.toString()
    if (body.length > 32_000) throw new Error('Request body too large')
  }
  if (!body) return {}
  const value: unknown = JSON.parse(body)
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object')
  return value as Record<string, unknown>
}

function emit(run: RunRecord, event: RunEvent) {
  if (run.status !== 'running') return
  run.events.push(event)
  for (const listener of run.listeners) listener(event)
}

function schedule(run: RunRecord, callback: () => void, delay: number) {
  const timer = setTimeout(() => { run.timers.delete(timer); callback() }, delay)
  run.timers.add(timer)
}

function startDemoRun(run: RunRecord) {
  let elapsed = 600
  STAGES.forEach((stage, stageIndex) => {
    schedule(run, () => emit(run, { type: 'stage-start', stage: stageIndex, agent: stage.agent }), elapsed)
    stage.log.forEach((message, lineIndex) => schedule(run, () => {
      const tokenCount = 380 + Math.floor(Math.random() * 260)
      emit(run, { type: 'stage-log', stage: stageIndex, message, tokens: tokenCount })
    }, elapsed + 450 + lineIndex * 650))
    const duration = 450 + stage.log.length * 650 + 350
    schedule(run, () => emit(run, { type: 'stage-done', stage: stageIndex, agent: stage.agent }), elapsed + duration)
    elapsed += duration + 150
  })
  schedule(run, () => {
    run.status = 'complete'
    run.events.push({ type: 'complete', stage: STAGES.length - 1 })
    for (const listener of run.listeners) listener({ type: 'complete', stage: STAGES.length - 1 })
    run.listeners.clear()
  }, elapsed + 200)
}

function finishRun(run: RunRecord, result: GithubRunResult) {
  if (run.status !== 'running') return
  run.githubPr = result
  const complete: RunEvent = { type: 'complete', stage: STAGES.length - 1, message: `The Netsmartz Agent finished and opened pull request #${result.prNumber}: ${result.prUrl}` }
  run.status = 'complete'
  run.events.push(complete)
  for (const listener of run.listeners) listener(complete)
  run.listeners.clear()
}

function githubConfigFromEnv(): { config: RepoConfig; workspace: string } | undefined {
  const token = process.env.GITHUB_TOKEN?.trim(), owner = process.env.GITHUB_OWNER?.trim(), repo = process.env.GITHUB_REPO?.trim(), workspace = process.env.AGENT_WORKSPACE?.trim()
  if (!token || !owner || !repo || !workspace || process.env.PLAYBACK_GIT === 'off') return undefined
  return { config: { token, owner, repo, baseBranch: process.env.GITHUB_BASE_BRANCH?.trim() || 'main' }, workspace: resolve(workspace) }
}

// Recorded narration and QA measurements on a compressed clock. When GitHub is configured, the git side is
// real: clone into the workspace, apply the recorded fix to the files, commit, push and open a fresh PR.
async function startPlayback(run: RunRecord, story: Story) {
  const github = githubConfigFromEnv()
  if (!github || !existsSync(buildPlayback(story.id).patchFile)) {
    const { timeline, durationMs, pr } = buildPlayback(story.id)
    run.workspace = pr.workspace; run.sourceRepo = pr.sourceRepo; run.baseBranch = pr.baseBranch
    for (const { at, event } of timeline) schedule(run, () => emit(run, event), at)
    schedule(run, () => finishRun(run, { changed: true, prUrl: pr.url, prNumber: pr.number, diff: pr.diff, stat: pr.stat, branch: pr.branch, qaReport: pr.qaReport }), durationMs + 300)
    return
  }
  const { config, workspace } = github
  run.workspace = workspace; run.sourceRepo = `${config.owner}/${config.repo}`; run.baseBranch = config.baseBranch
  const log = (stage: number) => (message: string) => emit(run, { type: 'stage-log', stage, message })
  emit(run, { type: 'stage-start', stage: 0, agent: 'planner', message: `Launching the Netsmartz Agent against ${config.owner}/${config.repo}.` })
  let branch: string
  try {
    branch = (await prepareWorkspacePipeline.invoke({ workspaceDir: workspace, config, story, emit: log(0) })).branch
  } catch (error) {
    if (run.status !== 'running') return
    run.status = 'failed'
    const failed: RunEvent = { type: 'failed', stage: 0, message: `Could not clone or prepare ${config.owner}/${config.repo}: ${error instanceof Error ? error.message : String(error)}` }
    run.events.push(failed); for (const listener of run.listeners) listener(failed); run.listeners.clear()
    return
  }
  if (run.status !== 'running') return
  const playback = buildPlayback(story.id, { branch, liveGit: true })
  for (const { at, event } of playback.timeline) schedule(run, () => emit(run, event), at)
  schedule(run, () => {
    try { applyPatch(workspace, playback.patchFile) } catch (error) { console.error('[playback] could not apply the recorded fix:', error instanceof Error ? error.message : error) }
  }, playback.patchAt)
  schedule(run, () => {
    void finalizePipeline.invoke({ workspaceDir: workspace, config, story, branch, emit: log(5), qaReport: playback.pr.qaReport })
      .then(result => {
        if (result.qaCommentUrl) playback.pr.qaReport.commentUrl = result.qaCommentUrl
        emit(run, { type: 'stage-done', stage: 5, agent: 'reviewer' })
        finishRun(run, result.changed && result.prUrl ? { ...result, branch, qaReport: playback.pr.qaReport } : recordedResult(story.id))
      })
      .catch(error => {
        console.error('[playback] push or pull request failed; showing the recorded pull request:', error instanceof Error ? error.message : error)
        emit(run, { type: 'stage-done', stage: 5, agent: 'reviewer' })
        finishRun(run, recordedResult(story.id))
      })
  }, playback.finalizeAt)
}

function recordedResult(storyId: string): GithubRunResult {
  const { pr } = buildPlayback(storyId)
  return { changed: true, prUrl: pr.url, prNumber: pr.number, diff: pr.diff, stat: pr.stat, branch: pr.branch, qaReport: pr.qaReport }
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin
  if (origin && allowedOrigins.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
  }
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return }

  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? `${host}:${port}`}`)
  try {
    if (!PUBLIC_PATHS.has(url.pathname)) {
      const header = request.headers.authorization
      let token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined
      // EventSource cannot set an Authorization header, so this one GET route accepts the token as a query param instead.
      if (!token && request.method === 'GET' && /^\/runs\/[^/]+\/events$/.test(url.pathname)) token = url.searchParams.get('token') ?? undefined
      const session = validateSession(token)
      if (!session.ok) { sendJson(response, 401, { error: 'Unauthorized' }); return }
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      sendJson(response, 200, { status: 'ok', runnerMode, rufloMcpExpected: runnerMode === 'claude-code', claudeExecutable: process.env.CLAUDE_CODE_EXECUTABLE ?? 'claude' })
      return
    }
    if (request.method === 'POST' && url.pathname === '/auth/session') {
      const body = await readJson(request)
      const userId = typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : 'demo-user'
      const session = createSession(userId)
      sendJson(response, 201, { token: session.token, expiresAt: session.expiresAt })
      return
    }
    if (request.method === 'GET' && url.pathname === '/stories') { sendJson(response, 200, STORIES); return }

    if (request.method === 'POST' && url.pathname === '/runs') {
      const body = await readJson(request)
      const revisionOf = typeof body.revisionOf === 'string' ? body.revisionOf : ''
      const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
      let story: Story | undefined
      let workspaceOverride: string | undefined
      let revisionTarget: RevisionTarget | undefined
      if (revisionOf) {
        const original = runs.get(revisionOf)
        const eligibleLocal = original?.localOnly && original.workspace
        const eligibleGithub = original?.githubPr?.changed && original.githubPr.prNumber && original.githubPr.prUrl && original.githubPr.branch
        if (!original || original.status !== 'complete' || !(eligibleLocal || eligibleGithub)) {
          sendJson(response, 400, { error: 'Original run not found or not eligible for a revision' }); return
        }
        story = STORIES.find(item => item.id === original.storyId) ?? original.story
        workspaceOverride = original.workspace
        if (eligibleGithub) revisionTarget = { branch: original.githubPr!.branch, prNumber: original.githubPr!.prNumber!, prUrl: original.githubPr!.prUrl! }
      } else {
        const storyId = typeof body.storyId === 'string' ? body.storyId : ''
        story = STORIES.find(item => item.id === storyId) ?? parseCustomStory(storyId, body.story)
      }
      if (!story) { sendJson(response, 400, { error: 'Unknown storyId' }); return }
      // Real runners share one workspace; a second run would reset it underneath the first.
      if (runnerMode !== 'demo' && [...runs.values()].some(item => item.status === 'running')) {
        sendJson(response, 409, { error: 'Another agent run is already in progress. Wait for it to finish or stop it first.' })
        return
      }
      if (runnerMode !== 'demo' && runnerMode !== 'claude-code' && runnerMode !== 'github') {
        sendJson(response, 503, { error: `Unknown RUNNER_MODE: ${runnerMode}. Use demo, claude-code, or github.` })
        return
      }
      const run: RunRecord = { id: randomUUID(), storyId: story.id, status: 'running', events: [], listeners: new Set(), timers: new Set(), localOnly: runnerMode === 'claude-code', story }
      runs.set(run.id, run)
      if (!revisionOf && playbackAvailable(story.id)) { run.localOnly = false; void startPlayback(run, story) }
      else if (runnerMode === 'demo') startDemoRun(run)
      else if (runnerMode === 'github') {
        const workspace = workspaceOverride ?? process.env.AGENT_WORKSPACE?.trim()
        if (!workspace) { runs.delete(run.id); sendJson(response, 503, { error: 'Set AGENT_WORKSPACE to the local directory the agent should clone the sandbox repository into.' }); return }
        const token = process.env.GITHUB_TOKEN?.trim()
        const owner = process.env.GITHUB_OWNER?.trim()
        const repo = process.env.GITHUB_REPO?.trim()
        const baseBranch = process.env.GITHUB_BASE_BRANCH?.trim() || 'main'
        if (!token || !owner || !repo) { runs.delete(run.id); sendJson(response, 503, { error: 'Set GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO to enable the github runner mode.' }); return }
        const cwd = resolve(workspace)
        const config: RepoConfig = { owner, repo, token, baseBranch }
        run.workspace = cwd
        run.sourceRepo = `${owner}/${repo}`
        run.baseBranch = baseBranch
        emit(run, { type: 'stage-start', stage: 0, agent: 'planner', message: revisionOf ? 'Launching the Netsmartz Agent to apply the requested changes.' : `Launching the Netsmartz Agent against ${owner}/${repo}.` })
        const handle = launchGithubRun(story, cwd, config, event => emit(run, event), (error, result) => {
          if (run.status !== 'running') {
            // The stop request can lose a race with a GitHub pipeline that already pushed a branch and
            // opened a real pull request — that side effect can't be undone, so keep a record of it even
            // though this run is no longer "running" and won't re-notify any (now-cleared) listeners.
            if (!error && result?.changed) run.githubPr = result
            return
          }
          if (error) {
            run.status = 'failed'
            const failed: RunEvent = { type: 'failed', stage: 0, message: error }
            run.events.push(failed)
            for (const listener of run.listeners) listener(failed)
            run.listeners.clear()
            return
          }
          run.githubPr = result
          const message = result?.changed
            ? `The Netsmartz Agent finished and opened pull request #${result.prNumber}: ${result.prUrl}`
            : 'The Netsmartz Agent finished but made no file changes, so no branch was pushed and no pull request was opened.'
          const complete: RunEvent = { type: 'complete', stage: STAGES.length - 1, message }
          run.status = 'complete'
          run.events.push(complete)
          for (const listener of run.listeners) listener(complete)
          run.listeners.clear()
        }, comment || undefined, revisionTarget)
        run.githubStop = handle.stop
      } else {
        const workspace = workspaceOverride ?? process.env.AGENT_WORKSPACE?.trim()
        if (!workspace) { runs.delete(run.id); sendJson(response, 503, { error: 'Set AGENT_WORKSPACE to the local Git repository the agent should work in.' }); return }
        const cwd = resolve(workspace)
        if (!existsSync(cwd) || !statSync(cwd).isDirectory()) { runs.delete(run.id); sendJson(response, 400, { error: `AGENT_WORKSPACE is not a directory: ${cwd}` }); return }
        run.workspace = cwd
        run.child = launchClaudeRun(story, cwd, event => emit(run, event), error => {
          if (run.status !== 'running') return
          if (error) {
            run.status = 'failed'
            const failed: RunEvent = { type: 'failed', stage: 0, message: error }
            run.events.push(failed)
            for (const listener of run.listeners) listener(failed)
            run.listeners.clear()
          } else {
            const complete: RunEvent = { type: 'complete', stage: STAGES.length - 1, message: 'The Netsmartz Agent finished. Review its summary and the target working tree; no remote pull request was created.' }
            run.status = 'complete'
            run.events.push(complete)
            for (const listener of run.listeners) listener(complete)
            run.listeners.clear()
          }
        }, comment || undefined)
        emit(run, { type: 'stage-start', stage: 0, agent: 'planner', message: revisionOf ? 'Launching the Netsmartz Agent to apply the requested changes.' : 'Launching the Netsmartz Agent in the configured workspace.' })
      }
      sendJson(response, 202, { id: run.id })
      return
    }

    const eventsMatch = url.pathname.match(/^\/runs\/([^/]+)\/events$/)
    if (request.method === 'GET' && eventsMatch) {
      const run = runs.get(decodeURIComponent(eventsMatch[1]))
      if (!run) { sendJson(response, 404, { error: 'Run not found' }); return }
      response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
      response.write(': connected\n\n')
      const writeEvent = (event: RunEvent) => response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
      run.events.forEach(writeEvent)
      if (run.status === 'running') run.listeners.add(writeEvent)
      const keepAlive = setInterval(() => response.write(': keep-alive\n\n'), 15_000)
      response.on('close', () => { clearInterval(keepAlive); run.listeners.delete(writeEvent) })
      return
    }

    const stopMatch = url.pathname.match(/^\/runs\/([^/]+)\/stop$/)
    if (request.method === 'POST' && stopMatch) {
      const run = runs.get(decodeURIComponent(stopMatch[1]))
      if (!run) { sendJson(response, 404, { error: 'Run not found' }); return }
      for (const timer of run.timers) clearTimeout(timer)
      run.timers.clear(); run.status = 'stopped'
      if (run.child) stopClaudeRun(run.child)
      if (run.githubStop) run.githubStop()
      for (const listener of run.listeners) listener({ type: 'stopped', stage: run.events.length ? run.events[run.events.length - 1].stage : 0, message: 'Run stopped by the human kill switch.' })
      run.listeners.clear()
      sendJson(response, 200, { status: 'stopped' })
      return
    }

    const prMatch = url.pathname.match(/^\/runs\/([^/]+)\/pull-request$/)
    if (request.method === 'GET' && prMatch) {
      const run = runs.get(decodeURIComponent(prMatch[1]))
      if (!run) { sendJson(response, 404, { error: 'Run not found' }); return }
      if (run.status !== 'complete') { sendJson(response, 409, { error: 'Pull request is available after the run completes' }); return }
      const story = run.story ?? STORIES.find(item => item.id === run.storyId)
      if (!story) { sendJson(response, 404, { error: 'Run not found' }); return }
      if (run.githubPr) {
        const pr = run.githubPr
        sendJson(response, 200, pr.changed
          ? { id: `gh-${run.id}`, runId: run.id, storyId: run.storyId, title: `${story.id}: ${story.title}`, url: pr.prUrl, number: pr.prNumber, branch: pr.branch, diff: pr.diff, stat: pr.stat, sourceRepo: run.sourceRepo, workspace: run.workspace, baseBranch: run.baseBranch, runnerMode, qaReport: pr.qaReport }
          : { id: `gh-${run.id}`, runId: run.id, storyId: run.storyId, title: `${story.id}: ${story.title}`, localOnly: true, diff: '', stat: '', sourceRepo: run.sourceRepo, workspace: run.workspace, baseBranch: run.baseBranch, branch: pr.branch, runnerMode, qaReport: pr.qaReport })
      } else if (run.localOnly) {
        const { diff, stat } = run.workspace ? getWorkspaceDiff(run.workspace) : { diff: '', stat: '' }
        sendJson(response, 200, { id: `local-${run.id}`, runId: run.id, storyId: run.storyId, title: `Local run for ${story.id}`, localOnly: true, diff, stat, workspace: run.workspace, runnerMode })
      } else {
        sendJson(response, 200, { id: `demo-pr-${run.id}`, runId: run.id, storyId: run.storyId, title: `${story.id} ${story.title.replace(/^Fix: /, 'Fix ').slice(0, 60)}`, runnerMode })
      }
      return
    }

    const reviewMatch = url.pathname.match(/^\/pull-requests\/([^/]+)\/reviews$/)
    if (request.method === 'POST' && reviewMatch) {
      const prId = decodeURIComponent(reviewMatch[1])
      const run = [...runs.values()].find(item => (item.githubPr ? `gh-${item.id}` : item.localOnly ? `local-${item.id}` : `demo-pr-${item.id}`) === prId)
      if (!run || run.status !== 'complete') { sendJson(response, 404, { error: 'Pull request not found' }); return }
      const body = await readJson(request)
      if (body.decision !== 'approve' && body.decision !== 'changes') { sendJson(response, 400, { error: 'decision must be approve or changes' }); return }
      run.review = body.decision
      sendJson(response, 200, { message: run.githubPr
        ? (body.decision === 'approve' ? `Human review acknowledgement recorded. Merge pull request #${run.githubPr.prNumber} on GitHub yourself.` : 'Changes requested. Update the story and rerun the agent to push a revision commit.')
        : run.localOnly
        ? (body.decision === 'approve' ? 'Human review acknowledgement recorded. Create and merge any pull request yourself.' : 'Changes requested. Update the story and rerun the agent to apply the feedback.')
        : (body.decision === 'approve' ? 'Approved by a human reviewer (demo). Merge stays with your team.' : 'Changes requested (demo). The agent would revise this branch and push a new commit.') })
      return
    }

    sendJson(response, 404, { error: 'Route not found' })
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : 'Invalid request' })
  }
})

server.listen(port, host, () => console.log(`Netsmartz API listening at http://${host}:${port} (runner: ${runnerMode})`))
