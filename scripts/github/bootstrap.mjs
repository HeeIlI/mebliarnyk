#!/usr/bin/env node
// Sets up the GitHub repo for the team. Needs the GitHub CLI (`gh auth login`) and admin rights.
//
//   node scripts/github/bootstrap.mjs labels   # labels + "Build 1" milestone
//   node scripts/github/bootstrap.mjs issues   # build-1 issues from docs/issues/build-1
//   node scripts/github/bootstrap.mjs protect  # protect main: PR + 1 review + green CI
//   node scripts/github/bootstrap.mjs all
//
// Flags: --repo owner/name (default: current repo), --dry-run (print, change nothing).
// Re-running is safe: labels are upserted, already created issues are skipped (created.json).

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ISSUES_DIR = join(ROOT, 'docs', 'issues', 'build-1');
const CREATED = join(ISSUES_DIR, 'created.json');
const MILESTONE = 'Build 1 — vertical slice';
const REQUIRED_CHECKS = ['typecheck · lint · test · build · size', 'e2e (Playwright)'];

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const repoIdx = args.indexOf('--repo');
const repoArg = repoIdx >= 0 ? args[repoIdx + 1] : undefined;
const command = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--repo') ?? 'help';

function gh(ghArgs, { input } = {}) {
  const full = repoArg && !ghArgs.includes('api') ? [...ghArgs, '--repo', repoArg] : ghArgs;
  if (dryRun) {
    console.log(
      '[dry-run] gh',
      full.map((a) => (a.includes(' ') ? JSON.stringify(a) : a)).join(' '),
    );
    return '';
  }
  return execFileSync('gh', full, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] });
}

function repo() {
  if (repoArg) return repoArg;
  if (dryRun) return 'OWNER/REPO';
  return gh(['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner']).trim();
}

const LABELS = [
  ['role:A', '1d76db', 'Geometry & 2D'],
  ['role:B', '5319e7', '3D'],
  ['role:C', '0e8a16', 'Frontend, UX, infra'],
  ['role:D', 'd93f0b', 'Data & App'],
  ['build-1', 'fbca04', 'Build 1: vertical slice'],
  ['build-2', 'fef2c0', 'Build 2: Alpha'],
  ...[1, 2, 3, 4, 5].map((n) => [`session-${n}`, 'c5def5', `Session ${n} of build 1`]),
  ['type:codex', '0052cc', 'Ready prompt for Codex'],
  ['type:spike', 'bfdadc', 'Time-boxed spike, draft PR'],
  ['type:human', 'e4e669', 'Done by people'],
  ['effort:high', 'b60205', 'Codex reasoning: high'],
  ['effort:medium', 'f9d0c4', 'Codex reasoning: medium'],
  ['codex', '0052cc', 'Created from the Codex task template'],
  ['bug', 'd73a4a', 'Something does not work as planned'],
];

function labels() {
  for (const [name, color, description] of LABELS) {
    gh(['label', 'create', name, '--color', color, '--description', description, '--force']);
  }
  const r = repo();
  const existing = dryRun
    ? []
    : JSON.parse(gh(['api', `repos/${r}/milestones?state=all&per_page=100`]));
  if (!existing.some((m) => m.title === MILESTONE)) {
    gh(['api', '-X', 'POST', `repos/${r}/milestones`, '-f', `title=${MILESTONE}`]);
  }
  console.log(`Labels and milestone ready in ${r}.`);
}

function issues() {
  const index = JSON.parse(readFileSync(join(ISSUES_DIR, 'index.json'), 'utf8'));
  const created = existsSync(CREATED) ? JSON.parse(readFileSync(CREATED, 'utf8')) : {};
  for (const issue of index) {
    if (created[issue.id]) {
      console.log(`skip ${issue.id} (already #${created[issue.id]})`);
      continue;
    }
    let body = readFileSync(join(ISSUES_DIR, issue.file), 'utf8');
    // Dependencies are created first (sorted by session), so replace their ids with links.
    for (const [id, number] of Object.entries(created)) {
      body = body.replaceAll(new RegExp(`\\b${id}\\b`, 'g'), `#${number} (${id})`);
    }
    const url = gh(
      [
        'issue',
        'create',
        '--title',
        issue.title,
        '--body-file',
        '-',
        '--label',
        issue.labels,
        '--milestone',
        MILESTONE,
      ],
      { input: body },
    ).trim();
    const number = Number(url.split('/').pop());
    if (!dryRun) {
      created[issue.id] = number;
      writeFileSync(CREATED, JSON.stringify(created, null, 2) + '\n');
    }
    console.log(`${issue.id} → ${url || '(dry run)'}`);
  }
}

function protect() {
  const r = repo();
  const payload = {
    required_status_checks: { strict: true, contexts: REQUIRED_CHECKS },
    enforce_admins: false,
    required_pull_request_reviews: {
      required_approving_review_count: 1,
      dismiss_stale_reviews: true,
      require_code_owner_reviews: false,
    },
    restrictions: null,
    required_linear_history: true,
    allow_force_pushes: false,
    allow_deletions: false,
    required_conversation_resolution: true,
  };
  gh(['api', '-X', 'PUT', `repos/${r}/branches/main/protection`, '--input', '-'], {
    input: JSON.stringify(payload),
  });
  console.log(`main is protected in ${r}: PR + 1 approval + checks: ${REQUIRED_CHECKS.join(', ')}`);
}

const commands = { labels, issues, protect, all: () => (labels(), issues(), protect()) };
const run = commands[command];
if (!run) {
  console.log(
    'Usage: node scripts/github/bootstrap.mjs <labels|issues|protect|all> [--repo o/r] [--dry-run]',
  );
  process.exit(command === 'help' ? 0 : 1);
}
run();
