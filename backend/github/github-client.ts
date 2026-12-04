import { Octokit } from '@octokit/rest'

export interface OpenPullRequestInput {
  token: string
  owner: string
  repo: string
  head: string
  base: string
  title: string
  body: string
  draft?: boolean
}

export interface PullRequestResult {
  number: number
  url: string
}

export async function openPullRequest(input: OpenPullRequestInput): Promise<PullRequestResult> {
  const octokit = new Octokit({ auth: input.token })
  const { data } = await octokit.pulls.create({
    owner: input.owner,
    repo: input.repo,
    head: input.head,
    base: input.base,
    title: input.title,
    body: input.body,
    draft: input.draft,
  })
  return { number: data.number, url: data.html_url }
}

export async function commentOnPullRequest(input: { token: string; owner: string; repo: string; number: number; body: string }): Promise<string> {
  const octokit = new Octokit({ auth: input.token })
  const { data } = await octokit.issues.createComment({ owner: input.owner, repo: input.repo, issue_number: input.number, body: input.body })
  return data.html_url
}
