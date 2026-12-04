import type { ChildProcess } from 'node:child_process'
import { STAGES, type Story } from '../../src/data/mock.ts'
import { launchClaudeRun, stopClaudeRun, type ClaudeRunOptions } from '../claude-runner.ts'
import { prepareWorkspacePipeline, finalizePipeline, type RevisionTarget } from './pipeline.ts'
import type { RepoConfig } from './git-ops.ts'
import { buildPlan, measureBaseline, runQaAgent, type QaSink } from '../qa/run-qa.ts'
import type { QaReport } from '../qa/report.ts'
import type { QaLiveEvent } from '../../src/data/qa.ts'

type StageEvent = { type: 'stage-start' | 'stage-log' | 'stage-done' | 'qa'; stage: number; agent?: string; message?: string; qa?: QaLiveEvent }
const FINAL_STAGE = STAGES.length - 1
const CODE_STAGE = 3
const QA_STAGE = 4
const MAX_QA_ATTEMPTS = Math.max(1, Number(process.env.QA_MAX_ATTEMPTS || 2))

export interface GithubRunResult { changed: boolean; prUrl?: string; prNumber?: number; diff?: string; stat?: string; branch: string; qaReport?: QaReport; qaCommentUrl?: string }
export interface GithubRunHandle { stop: () => void }

export function launchGithubRun(
  story: Story,
  workspaceDir: string,
  config: RepoConfig,
  emit: (event: StageEvent) => void,
  finish: (error: string | undefined, result?: GithubRunResult) => void,
  revisionNote?: string,
  revisionTarget?: RevisionTarget,
): GithubRunHandle {
  let child: ChildProcess | undefined
  let stopped = false
  const prepareLog = (message: string) => emit({ type: 'stage-log', stage: 0, message })
  const finalizeLog = (message: string) => emit({ type: 'stage-log', stage: FINAL_STAGE, message })
  const qaLog = (message: string) => emit({ type: 'stage-log', stage: QA_STAGE, message })
  const sink: QaSink = { log: qaLog, qa: event => emit({ type: 'qa', stage: QA_STAGE, qa: event }) }

  const runDeveloper = (options: ClaudeRunOptions) => new Promise<string | undefined>(resolve => {
    child = launchClaudeRun(story, workspaceDir, emit, error => resolve(error), revisionNote, options)
  })

  const finalize = async (branch: string, qaReport?: QaReport) => {
    try {
      const result = await finalizePipeline.invoke({ workspaceDir, config, story, branch, revisionNote, emit: finalizeLog, revisionTarget, qaReport })
      if (qaReport && result.qaCommentUrl) qaReport.commentUrl = result.qaCommentUrl
      if (story.qa) emit({ type: 'stage-done', stage: FINAL_STAGE, agent: 'reviewer' })
      finish(undefined, { ...result, branch, qaReport })
    } catch (finalizeError) {
      finish(`The Netsmartz Agent made its changes, but pushing the branch or opening the pull request failed: ${finalizeError instanceof Error ? finalizeError.message : String(finalizeError)}. Confirm the token has permission to push and open pull requests on this repository.`)
    }
  }

  void (async () => {
    let branch: string
    try {
      const prepared = await prepareWorkspacePipeline.invoke({ workspaceDir, config, story, emit: prepareLog, revisionTarget })
      branch = prepared.branch
    } catch (error) {
      finish(`Could not prepare the GitHub workspace: ${error instanceof Error ? error.message : String(error)}. Confirm GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, and GITHUB_BASE_BRANCH are correct and the token can read this repository.`)
      return
    }
    if (stopped) return

    if (!story.qa) {
      const claudeError = await runDeveloper({})
      if (stopped) return
      if (claudeError) { finish(claudeError); return }
      await finalize(branch)
      return
    }

    const baseRef = `origin/${config.baseBranch}`
    sink.qa({ kind: 'plan', plan: buildPlan(story), storyId: story.id })
    const baseline = measureBaseline(workspaceDir, baseRef, sink, () => stopped)
    const developerError = await runDeveloper({ lastStage: CODE_STAGE, maxTurns: 60 })
    if (stopped) return
    if (developerError) { finish(developerError); return }

    emit({ type: 'stage-start', stage: QA_STAGE, agent: 'tester' })
    let report: QaReport | undefined
    for (let attempt = 1; attempt <= MAX_QA_ATTEMPTS; attempt++) {
      try {
        report = await runQaAgent({ workspaceDir, story, branch, baseRef, attempt, sink, isStopped: () => stopped, baseline })
      } catch (error) {
        if (stopped) return
        finish(`The QA Agent could not run: ${error instanceof Error ? error.message : String(error)}. Confirm Docker Desktop is running and QA_PYTHON points at a Python environment with the repository's requirements.`)
        return
      }
      if (stopped) return
      if (report.verdict === 'PASS' || attempt === MAX_QA_ATTEMPTS) break
      qaLog(`QA Agent is sending ${report.findings.length} finding(s) back to the developer agent for a fix round.`)
      const fixError = await runDeveloper({ fixedStage: QA_STAGE, qaFeedback: report.findings.map(item => `- ${item}`).join('\n'), maxTurns: 40 })
      if (stopped) return
      if (fixError) { finish(fixError); return }
      qaLog('Developer agent finished its fix round. QA Agent is re-running every check.')
    }
    emit({ type: 'stage-done', stage: QA_STAGE, agent: 'tester' })
    emit({ type: 'stage-start', stage: FINAL_STAGE, agent: 'reviewer' })
    if (report?.verdict === 'FAIL') finalizeLog('QA verdict is FAIL: opening the pull request as a draft so a human sees the evidence before anything else happens.')
    await finalize(branch, report)
  })()

  return { stop: () => { stopped = true; if (child) stopClaudeRun(child) } }
}
