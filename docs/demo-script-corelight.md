# Corelight Demo — Run of Show

**Call:** Today, 2026-10-22, 10:30 AM Pacific
**Attendees (them):** Sundher Narayan (Chief Architect) + his senior architect (owns their ASDLC framework)
**Attendees (us):** Hannah Smith, Rahul Miglani, Atif Khan

## Read this first — audience constraints

- **Google-stack, no Microsoft tooling.** They don't use Teams, Azure, or anything Microsoft-branded. They treat GitHub as a standalone product, not "Microsoft's." Don't say "Azure DevOps," "Azure Pipelines," or similar — even in passing.
- **FedRAMP / Fed-focused.** All contractors must be US citizens; offshore/India delivery is a non-starter for them. This is **not** a staff-aug or offshore pitch — frame everything as an AI teammate/product, not services.
- **What they want:** an AI agent that plugs into their own in-house ASDLC (AI Software Development Lifecycle) framework, product-definition through delivery, GitHub-centered. GitHub Copilot-style integration is what hooked them.

### Copy fixes made for this call (already applied in the app)

I found and removed three Microsoft/Azure references baked into the product narrative, since they directly contradict the "no Microsoft tooling" stance:
- Landing page → Stories section: "sandbox Azure DevOps project" → now "sandbox GitHub project"
- Landing page → Metrics section: "come from Azure Pipelines" → now "come from GitHub Actions"
- Landing page → Safety & Deployment grid: reordered so **GCP-Hosted Deployment** leads (was Azure first)

**Not yet touched — avoid clicking:** the `/kpis` dashboard page (reachable from the top nav, both landing and console) still has footnote copy mentioning Azure Pipelines, Azure DevOps, and "access controlled through Microsoft tools" (`src/data/kpiSample.ts`). That page was built for a different prospect's dashboard use case. **Don't navigate to KPI Dashboard during this call.** If they ask about metrics/dashboards, speak to the on-screen Metrics section (GitHub Actions, already fixed) instead, and offer to follow up separately on a tailored dashboard.

## Pre-call checklist (do 20–30 min before)

1. Confirm the sandbox repo is in its "broken" state so the demo story actually produces a real fix:
   ```bash
   cd "C:/AgentWorkspaces/sandbox-env"
   git fetch origin && git log --oneline -3 main
   git show main:src/app.ts | grep -n "logAccessDenied\|403"
   ```
   You want **no** `logAccessDenied`/403 match on `main`. If the bug's already fixed (e.g. from a prior test run), revert it — see the "No diff" contingency below.
2. Close any stray open PRs on `lakshaymittal789/sandbox-env` from earlier testing, so the PR list looks clean if anyone clicks through to GitHub.
3. Start both servers:
   ```bash
   npm run dev:backend   # tsx backend/server.ts — RUNNER_MODE=github
   npm run dev           # vite, http://localhost:5173
   ```
4. Open the app in a clean browser profile/tab (no leftover `netsmartz-demo-authed` session banner weirdness) and have the GitHub sandbox repo's **Pull requests** tab open in a second tab, ready to flip to.
5. Do **one** silent dry run of the SEC-101 story end-to-end before the call, then reset the sandbox again (see contingency) so the live run isn't a no-op.

## Opening (1–2 min)

Position it as: *"a small team that ships like a big one"* — an AI teammate that plans, codes, tests, and opens a pull request, with a human approving every single change. Nothing merges on its own. This is the product, not a services engagement.

## Landing page walkthrough (scroll top to bottom)

1. **Hero** — "AI agents that plan, code, test and review, so your engineers can focus on the work that matters. Every change still gets a human sign-off." Click **"Watch the six stages run"** later, not yet.
2. **Context showcase** ("Best-in-class context") — show the tabs (story / repo / human review). Point out this is how the agent ties a GitHub issue, the code, and review evidence together — this is your hook into their ASDLC narrative: the agent isn't just autocompleting, it's tracking the full lifecycle.
3. **How it works** — six stages: Story analysis → Task planning → Repo context → Code generation → Tests and validation → Pull request. Say explicitly: *"Six stages run end to end on every story. A developer approves the pull request at the end, every time."*
4. **Example runs** — real diffs with reviewer notes. These are earlier real agent runs, not screenshots.
5. **Safety & deployment grid** — now leads with **GCP-Hosted Deployment**, then AWS, Azure, Open Source, Self-Hosted, SOC 2 Compliance, Enterprise Ready. Emphasize: *"Runs inside your own cloud project, with your identity and secrets — including fully open-source and self-hosted options if that's a better fit for your environment."* Let Open Source and GCP do the talking; don't dwell on Azure.
6. **Test wave section** — "Tests run automatically, every time... only opens a pull request once everything is green."
7. **Connect your repo (new)** — a dummy, no-backend-call preview: type a repo (e.g. `github.com/corelight/accounts-api`) and a story, hit **Send to agent**. It echoes back what it "received" and is explicit that this is preview-only — *"In a live deployment, the agent clones this repository, opens a branch, and comes back here with a real pull request for you to review."* This is your answer to "can this plug into our own repos" — show it, then click **Launch console** to move into the real, working flow against the sandbox repo.

## Login → Console

Demo login — any email/password. Once in: point out the kill switch (Enabled/Disabled) in the nav — a human can hard-stop the agent at any time.

## The main event: send SEC-101 to the agent

**Why this story:** it's a real access-control vulnerability fix (`GET /accounts/:id` missing an ownership check, cross-account access returns 403, denial is audit-logged). For a FedRAMP-minded architect, a security bug fix is a much stronger proof point than a UI tweak.

1. In **Stories**, select **SEC-101: Fix: broken access control on GET /accounts/:id**. Note the acceptance criteria on screen before sending.
2. Click **Send to agent**. Narrate each stage as it streams:
   - Story analysis → finds the existing failing regression test for this bug
   - Task planning → breaks it into linked tasks
   - Repo context → detects Express + TypeScript, traces the route to its session lookup
   - Code generation → branches from `main`, adds the ownership check
   - Tests and validation → runs the existing Vitest suite, previously-failing cross-account test now passes
   - Pull request → **branch pushed to origin, real PR opened on GitHub** (this is the moment — flip to the GitHub tab and show the actual PR, the diff, the branch name)
3. In the **Pull Request** panel: point out the badge — *"REAL PULL REQUEST · GITHUB"* — and the explicit copy: *"The agent can comment. It cannot approve or merge."* Click through to GitHub and show the PR live if they want to see it outside the app.
4. Use **Record human review** or **Request changes** to show the human-in-the-loop gate is a real, required step, not cosmetic.

## Close / Q&A anchors

- **ASDLC fit:** the six-stage pipeline maps cleanly onto their own framework's stages (product definition → delivery) — invite them to tell you where their framework's stages diverge from this one; that's the discovery hook for a follow-up.
- **Compliance:** SOC 2 card is already on screen if compliance comes up; don't over-promise FedRAMP-specific certifications you haven't verified — offer to follow up in writing.
- **Deployment:** GCP/AWS/Azure/Open Source/Self-hosted are all real options — let them pick the one that matches their environment rather than you leading with a cloud they don't use.
- **Offshore/staffing question (if it comes up):** redirect immediately — this is a product they run in their own environment with their own engineers reviewing every change, not an outsourced team.

## Contingencies

**"No diff was found" / no PR opens:** this means `main` in the sandbox repo already has SEC-101's fix merged from a prior run (it's a persistent sandbox, not reset automatically). Fix before the call:
```bash
cd "C:/AgentWorkspaces/sandbox-env"
git checkout main && git pull
git log --oneline -5   # find the "Merge pull request #N ... sec-101" commit hash
git revert -m 1 <that-hash>
git push origin main
```
Do **not** test-run SEC-101 again after this without re-reverting — each successful run re-fixes and re-merges it.

**GitHub/network hiccup during the live run:** have a already-completed run's PR link bookmarked in the GitHub tab as a fallback talking point — you can walk through a previously-opened real PR instead of the live one without missing a beat.
