import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const PG_CONTAINER = 'netsmartz-qa-pg'
const REDIS_CONTAINER = 'netsmartz-qa-redis'
const PG_PORT = Number(process.env.QA_PG_PORT || 55433)
const REDIS_PORT = Number(process.env.QA_REDIS_PORT || 56379)
const DB_NAME = 'oneagent_qa'
export const QA_DIR = dirname(fileURLToPath(import.meta.url))
const LAUNCHER = join(QA_DIR, 'qa_server.py')

export const pythonPath = () => process.env.QA_PYTHON || 'C:/Users/cityf/OneDrive/Desktop/oneagent/AI-Marketplace/venv/Scripts/python.exe'

export function appEnv(port?: number): NodeJS.ProcessEnv {
  return {
    ...process.env,
    DATABASE_URL: `postgresql://postgres:qa@127.0.0.1:${PG_PORT}/${DB_NAME}`,
    REDIS_URL: `redis://127.0.0.1:${REDIS_PORT}/0`,
    SECRET_KEY: 'qa-harness-secret',
    GROQ_API_KEY: 'qa-harness-no-llm',
    PYTHONIOENCODING: 'utf-8',
    PYTHONDONTWRITEBYTECODE: '1',
    ...(port ? { QA_PORT: String(port) } : {}),
  }
}

function docker(args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
}

function containerRunning(name: string): boolean {
  try { return docker(['inspect', '-f', '{{.State.Running}}', name]).trim() === 'true' } catch { return false }
}

function ensureContainer(name: string, runArgs: string[]) {
  if (containerRunning(name)) return
  try { docker(['start', name]); return } catch { /* not created yet */ }
  docker(['run', '-d', '--name', name, ...runArgs])
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export async function ensureInfrastructure(): Promise<void> {
  ensureContainer(PG_CONTAINER, ['-e', 'POSTGRES_PASSWORD=qa', '-p', `${PG_PORT}:5432`, 'pgvector/pgvector:pg15'])
  ensureContainer(REDIS_CONTAINER, ['-p', `${REDIS_PORT}:6379`, 'redis:7-alpine'])
  for (let i = 0; i < 60; i++) {
    try { docker(['exec', PG_CONTAINER, 'pg_isready', '-U', 'postgres', '-q']); return } catch { await sleep(1000) }
  }
  throw new Error('QA Postgres container did not become ready')
}

export function resetData(): void {
  docker(['exec', PG_CONTAINER, 'psql', '-U', 'postgres', '-q', '-c', `DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE);`])
  docker(['exec', PG_CONTAINER, 'psql', '-U', 'postgres', '-q', '-c', `CREATE DATABASE ${DB_NAME};`])
  docker(['exec', REDIS_CONTAINER, 'redis-cli', 'FLUSHALL'])
}

export function sql(statement: string): void {
  docker(['exec', PG_CONTAINER, 'psql', '-U', 'postgres', '-d', DB_NAME, '-q', '-c', statement])
}

export interface RunningApp { url: string; stop: () => void }

export async function startApp(cwd: string, port: number): Promise<RunningApp> {
  const child: ChildProcess = spawn(pythonPath(), [LAUNCHER], { cwd, env: appEnv(port), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let stderr = ''
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => { stderr = (stderr + chunk).slice(-4000) })
  child.stdout?.resume()
  const url = `http://127.0.0.1:${port}`
  const stop = () => {
    if (child.exitCode !== null || !child.pid) return
    if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }) } catch { child.kill() } }
    else child.kill('SIGTERM')
  }
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`The application failed to start: ${stderr.trim().split(/\r?\n/).slice(-6).join(' | ')}`)
    try { const response = await fetch(`${url}/`); if (response.ok) return { url, stop } } catch { /* still booting */ }
    await sleep(500)
  }
  stop()
  throw new Error('The application did not start within 60 seconds')
}
