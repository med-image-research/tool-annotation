# Module boundaries
- Domain owns review/annotation rules; services orchestrate; repositories own SQL/files. UI uses existing components and lib/types. Source details: docs/architecture.md.
- Trace private versus canonical data and all call sites before changing review contracts. Source map: docs/code-navigation.md.
