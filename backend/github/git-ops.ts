import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export interface RepoConfig {
  owner: string
  repo: string
  token: string
  baseBranch: string
}

function authHeader(token: string): string {
  return `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`
}

// Passes the token as a transient `-c http.<url>.extraheader` config value rather than embedding it in
// the remote URL, so it never lands in .git/config or shows up in `git remote -v` output.
function git(args: string[], cwd: string, token?: string): string {
  const configArgs = token ? ['-c', `http.https://github.com/.extraheader=${authHeader(token)}`] : []
  return execFileSync('git', [...configArgs, ...args], { cwd, encoding: 'utf8', maxBuffer: 20_000_000, windowsHide: true })
}

export function remoteUrl(config: RepoConfig): string {
  return `https://github.com/${config.owner}/${config.repo}.git`
}

export function ensureWorkspace(workspaceDir: string, config: RepoConfig): void {
  const url = remoteUrl(config)
  if (existsSync(`${workspaceDir}/.git`)) {
    git(['remote', 'set-url', 'origin', url], workspaceDir)
    git(['fetch', 'origin', config.baseBranch], workspaceDir, config.token)
    git(['checkout', config.baseBranch], workspaceDir)
    git(['reset', '--hard', `origin/${config.baseBranch}`], workspaceDir)
    // Excludes node_modules so a one-time `npm install` in the workspace survives across runs,
    // letting the agent actually execute the project's test suite instead of skipping it.
    git(['clean', '-fd', '--exclude=node_modules'], workspaceDir)
    return
  }
  mkdirSync(dirname(workspaceDir), { recursive: true })
  git(['clone', '--branch', config.baseBranch, url, workspaceDir], dirname(workspaceDir), config.token)
}

export function trackedFileCount(cwd: string): number {
  return git(['ls-files'], cwd).split('\n').filter(Boolean).length
}

export function applyPatch(cwd: string, patchFile: string): void {
  git(['apply', '--whitespace=nowarn', patchFile], cwd)
}

export function createBranch(cwd: string, branch: string): void {
  git(['checkout', '-B', branch], cwd)
}

// A revision reuses the open PR's own branch instead of branching from the base again, so the new
// commit lands as an update to the existing pull request rather than starting a second one.
export function checkoutExistingBranch(workspaceDir: string, config: RepoConfig, branch: string): void {
  const url = remoteUrl(config)
  if (!existsSync(`${workspaceDir}/.git`)) {
    mkdirSync(dirname(workspaceDir), { recursive: true })
    git(['clone', '--branch', branch, url, workspaceDir], dirname(workspaceDir), config.token)
    return
  }
  git(['remote', 'set-url', 'origin', url], workspaceDir)
  git(['fetch', 'origin', branch], workspaceDir, config.token)
  git(['checkout', '-B', branch, `origin/${branch}`], workspaceDir)
  git(['clean', '-fd', '--exclude=node_modules'], workspaceDir)
}

export function hasChanges(cwd: string): boolean {
  git(['add', '-A'], cwd)
  return git(['status', '--porcelain'], cwd).trim().length > 0
}

export function commitAll(cwd: string, message: string): void {
  git(['-c', 'user.email=netsmartz-agent@users.noreply.github.com', '-c', 'user.name=Netsmartz Agent', 'commit', '-m', message], cwd)
}

export function pushBranch(cwd: string, branch: string, token: string): void {
  git(['push', '-u', 'origin', branch, '--force-with-lease'], cwd, token)
}

export function diffStat(cwd: string, baseBranch: string, branch: string): { diff: string; stat: string } {
  const diff = git(['diff', '--no-color', `origin/${baseBranch}...${branch}`], cwd)
  const stat = git(['diff', '--no-color', '--stat', `origin/${baseBranch}...${branch}`], cwd)
  return { diff, stat }
}
