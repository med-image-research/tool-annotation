<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Repository navigation and review

Read [docs/code-navigation.md](docs/code-navigation.md) and [docs/architecture.md](docs/architecture.md) before changing application behavior. Start with the affected feature and trace its component, hook/client, route, service, domain and repository; use scoped `rg` searches rather than loading the whole repository.

Reuse existing components and data types. Keep business rules in domain modules and SQL/file access in persistence. When changing review or role behavior, check both UI and API permissions, private versus canonical data, cache reconciliation and writes that overlap adjudication. Keep the navigation docs current when moving modules or changing their responsibilities.

## Serena MCP usage

For nontrivial TypeScript/TSX work, use Serena as the default code-navigation tool when it is available. At session start/resume, activate the repository requested by the user and read `initial_instructions`; verify the active project path, especially when several workspaces are open. Read `mem:core` for the source-map entry point after activation.

Use `get_symbols_overview` to locate responsibilities, `find_symbol` to inspect the relevant symbol, and `find_referencing_symbols` before changing a shared function, prop, payload or type. For renames/removals, prefer reference-aware operations where supported and inspect the final diff. Run appropriate checks for behavior changes; a successful MCP edit is not proof that behavior is correct.

Use scoped `rg` for UI text, docs, SQL, configuration and unknown symbol names. Do not call Serena merely to satisfy a tool count, or reload an entire file already read. If MCP is unavailable or its index is stale, state the limitation and continue using scoped searches; do not claim semantic verification occurred. See [docs/serena.md](docs/serena.md) for setup, verification and recovery.
