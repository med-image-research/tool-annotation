# Verification
- Run checks appropriate to the behavior change. Standard commands: pnpm.cmd lint, pnpm.cmd typecheck, pnpm.cmd test, pnpm.cmd build. Type generation and build run sequentially.
- Review/role/cache changes require state, API permissions and interleaved-write coverage. Browser probes must not modify real annotations. Consult tests/README.md and docs/code-navigation.md.
