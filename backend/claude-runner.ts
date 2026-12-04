import type { ChildProcess } from 'node:child_process'
import spawn from 'cross-spawn'
import type { Story } from '../src/data/mock.ts'

type StageEvent = { type: 'stage-start' | 'stage-log' | 'stage-done'; stage: number; agent?: string; message?: string }

const agents = ['planner', 'planner', 'coder', 'coder', 'tester', 'reviewer'] as const
const FINAL_STAGE = agents.length - 1

export interface ClaudeRunOptions {
  // Pace the stage cards only up to this stage; later stages belong to another agent (e.g. the QA Agent).
  lastStage?: number
  // Stream everything into one already-open stage card, with no stage pacing (used for QA-driven fix rounds).
  fixedStage?: number
  qaFeedback?: string
  maxTurns?: number
}
// This is a demo: the real agent's own narration is too unpredictable to drive the UI's stage-by-stage
// timing (it may skip stages or finish in one burst), so stages before the final one are paced on a fixed
// clock instead. The final "Pull request" stage still only completes once the real process actually exits,
// so the PR screen never shows before the real diff is ready.
const STAGE_STEP_MS = Math.max(800, Number(process.env.CLAUDE_CODE_STAGE_STEP_MS || 4200))

function makePrompt(story: Story, revisionNote?: string, qaFeedback?: string) {
  const criteria = story.ac.map((item, index) => `${index + 1}. ${item}`).join('\n')
  const identity = `You are the Netsmartz Agent, an automated development agent. If you refer to yourself while narrating, call yourself "the Netsmartz Agent" — never mention any underlying product or vendor name.`
  const intro = qaFeedback
    ? `${identity} You already implemented this story in this working tree (uncommitted). The QA Agent then tested it and these checks failed:\n\n${qaFeedback}\n\nFix the implementation and its tests in this working tree so these checks pass. Keep everything else you already built intact.`
    : revisionNote
    ? `${identity} You previously implemented this story in this local repository. A human reviewer looked at your changes and requested the following revision:\n\n"${revisionNote}"\n\nRevise the existing implementation in this working tree to address that feedback. Keep everything else you already built intact unless the feedback requires changing it.`
    : `${identity} You are implementing a story in the selected local repository.`
  const notes = story.notes ? `\n\nImplementation notes from triage:\n${story.notes}` : ''
  return `${intro}\n\n${story.id}: ${story.title}\n\nAcceptance criteria:\n${criteria}${notes}\n\nWork through these steps in order, briefly narrating what you are doing at each one:\n1. Analyze the story${revisionNote ? ' and the requested revision' : ''} and identify ambiguities; do not invent requirements.\n2. Plan a small implementation and map criteria to the likely checks.\n3. Inspect repository conventions and relevant files.\n4. Make the smallest focused code change that satisfies the story${revisionNote ? ' and the requested revision' : ''}.\n5. Run relevant existing checks only when they are safe and configured; report exactly what ran and its result.\n6. Summarize changed files, test evidence, and anything needing a human reviewer. This is a local change summary, not a real pull request.\n\nSafety rules: never commit, push, merge, create a remote pull request, change Git remotes, or modify credentials. Do not install dependencies or run destructive commands. Preserve unrelated work. Stop and explain if the acceptance criteria cannot be implemented safely. The human owns review and every merge.`
}

function extractText(value: unknown): string[] {
  if (!value || typeof value !== 'object') return []
  const record = value as Record<string, unknown>
  const found: string[] = []
  if (record.type === 'stream_event' && record.event && typeof record.event === 'object') {
    const event = record.event as Record<string, unknown>
    const delta = event.delta as Record<string, unknown> | undefined
    if (typeof delta?.text === 'string') found.push(delta.text)
  }
  if (record.type === 'assistant' && record.message && typeof record.message === 'object') {
    const message = record.message as Record<string, unknown>
    if (Array.isArray(message.content)) for (const block of message.content) {
      if (block && typeof block === 'object') {
        const content = block as Record<string, unknown>
        if (content.type === 'text' && typeof content.text === 'string') found.push(`${content.text}\n`)
        if (content.type === 'tool_use' && typeof content.name === 'string') found.push(`[tool] ${content.name}${toolTarget(content.input)}\n`)
      }
    }
  }
  // The final `result` record repeats the last assistant message, which was already streamed above.
  return found
}

function toolTarget(input: unknown): string {
  if (!input || typeof input !== 'object') return ''
  const value = input as Record<string, unknown>
  const target = [value.file_path, value.path, value.pattern, value.command].find(item => typeof item === 'string') as string | undefined
  if (!target) return ''
  return ` ${target.replace(/\\/g, '/').replace(/^.*?(app|tests|backend|src)\//, '$1/').slice(0, 120)}`
}

export function launchClaudeRun(story: Story, cwd: string, emit: (event: StageEvent) => void, finish: (error?: string) => void, revisionNote?: string, options: ClaudeRunOptions = {}): ChildProcess {
  const command = process.env.CLAUDE_CODE_EXECUTABLE || 'claude'
  const maxTurns = Math.max(1, Math.min(80, options.maxTurns ?? Number(process.env.CLAUDE_CODE_MAX_TURNS || 20)))
  const lastStage = options.fixedStage ?? options.lastStage ?? FINAL_STAGE
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--max-turns', String(maxTurns)]
  const child = spawn(command, args, { cwd, env: process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  let jsonBuffer = ''
  let textBuffer = ''
  let stderr = ''
  let finished = false
  let currentStage = options.fixedStage ?? 0
  let scheduleReachedFinal = options.fixedStage !== undefined
  let realClosed = false
  let realError: string | undefined
  let scheduleTimer: ReturnType<typeof setTimeout> | undefined

  const consumeText = (text: string) => {
    textBuffer += text
    const lines = textBuffer.split(/\r?\n/)
    textBuffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      emit({ type: 'stage-log', stage: currentStage, message: line.slice(0, 1800) })
    }
  }
  child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
    jsonBuffer += chunk
    const lines = jsonBuffer.split(/\r?\n/)
    jsonBuffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      try { for (const text of extractText(JSON.parse(line))) consumeText(text) }
      catch { consumeText(line) }
    }
  })
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
    stderr = (stderr + chunk).slice(-6000)
    for (const line of chunk.split(/\r?\n/).filter(Boolean)) emit({ type: 'stage-log', stage: currentStage, message: `[agent] ${line.slice(0, 1600)}` })
  })

  const finishIfReady = () => {
    if (finished || !realClosed || !scheduleReachedFinal) return
    finished = true
    if (realError) { finish(realError); return }
    if (options.fixedStage === undefined) emit({ type: 'stage-done', stage: lastStage, agent: agents[lastStage] })
    finish()
  }
  const advanceSchedule = () => {
    emit({ type: 'stage-start', stage: currentStage, agent: agents[currentStage] })
    if (currentStage === lastStage) {
      // Give the final stage the same minimum dwell time as every other stage, even if the real
      // process already finished — otherwise it can flash by instantly right after a steady pace.
      scheduleTimer = setTimeout(() => { scheduleReachedFinal = true; finishIfReady() }, STAGE_STEP_MS)
      return
    }
    scheduleTimer = setTimeout(() => {
      emit({ type: 'stage-done', stage: currentStage, agent: agents[currentStage] })
      currentStage += 1
      advanceSchedule()
    }, STAGE_STEP_MS)
  }
  if (options.fixedStage === undefined) advanceSchedule()

  child.on('error', error => {
    if (scheduleTimer) clearTimeout(scheduleTimer)
    if (finished) return
    finished = true
    finish(`Could not start the Netsmartz Agent (${command}): ${error.message}. Confirm the agent executable is installed, signed in, and on PATH.`)
  })
  child.on('close', code => {
    if (jsonBuffer.trim()) {
      try { for (const text of extractText(JSON.parse(jsonBuffer))) consumeText(text) }
      catch { consumeText(jsonBuffer) }
    }
    if (textBuffer.trim()) consumeText(`${textBuffer}\n`)
    realClosed = true
    if (code !== 0) {
      if (scheduleTimer) clearTimeout(scheduleTimer)
      if (!finished) { finished = true; finish(`The Netsmartz Agent exited with code ${code}.${stderr ? ` ${stderr.trim().slice(-2500)}` : ''}`) }
      return
    }
    finishIfReady()
  })
  child.stdin?.end(makePrompt(story, revisionNote, options.qaFeedback))
  return child
}

export function stopClaudeRun(child: ChildProcess) {
  if (!child.pid) return
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    killer.on('error', () => child.kill())
  } else child.kill('SIGTERM')
}
