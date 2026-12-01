# Agents working in this repo

Read `SPEC.md` first. It is the contract. Ownership is in SPEC.md section 1: edit only your paths.

Rules for parallel work:
- Several agents share this working tree at the same time. Never run `git checkout`, `git reset`,
  `git stash`, `git clean` or anything that rewrites files you do not own. Do not commit; the
  coordinator commits.
- Wrap every pnpm command that changes dependencies or node_modules with the shared lock:
  `flock /home/claude/mulligan/.pnpm.lock pnpm --filter <your-app> add <pkg>`.
  Prefer the dependencies already installed (see each package.json).
- Shared contracts are read-only for you: `SPEC.md`, `packages/schemas/**`,
  `backend/src/contracts/**`, `backend/src/app.module.ts`, root configs, `frontend/tsconfig.json`,
  `frontend/next.config.ts`. If you need a change, write it in `NOTES/<area>.md`, then keep
  building against the current contract.
- Build `@mulligan/schemas` (and `@mulligan/sdk` once it has code) before typechecking an app:
  `pnpm --filter @mulligan/schemas build`.
- Quality bar is SPEC.md section 7. Finish with a short hand-off in `NOTES/<area>.md`: what you
  built, how to run it, what is verified, what is not.

Shared machine (2 CPUs, one working tree), so avoid stepping on each other:
- Backend: verify with `pnpm exec tsc --noEmit --incremental false -p tsconfig.json` and
  `pnpm exec vitest run <your paths>`. Never run `nest build` or `nest start` (shared dist/).
  If you must boot the server, use port 4100 (A2) or 4200 (A3) with `node --import tsx`-style
  runs only if you added tsx; otherwise skip booting.
- Frontend: only A4 runs `next dev` / `next build` (port 3100). A5 verifies with
  `pnpm exec tsc --noEmit --incremental false -p tsconfig.json` and vitest.
- Screenshots: `python3 tools/screenshot.py <url> <out.png> [w] [h] [wait_ms] [full]` (system Chrome).
- Network: npm and crates.io work; `git clone` of public GitHub repos works; GitHub release
  downloads, ui.shadcn.com, Google Fonts and Docker Hub are blocked. There is no Solana
  SBF toolchain, so programs can be `cargo check`ed and host-tested but not built to .so here.
