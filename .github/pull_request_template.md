## What & why

## How it was verified

- [ ] `pnpm lint && pnpm format:check && pnpm typecheck`
- [ ] `pnpm test && pnpm test:integration && pnpm test:e2e`
- [ ] New or changed tool inputs are validated (paths via `resolveInWorkspace`, shell values via `shq`, URLs via the network policy)
- [ ] `docs/mcp-tools.md` / `CHANGELOG.md` updated
