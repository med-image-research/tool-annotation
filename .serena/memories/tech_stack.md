# Runtime constraints
- Installed Next.js has Cache Components and local version-specific docs under node_modules/next/dist/docs; read those before framework changes.
- Package/runtime versions come from package.json and pnpm-lock.yaml, not memory. PostgreSQL via Neon/Drizzle is shared storage; JSON adapter is for a single local process.
