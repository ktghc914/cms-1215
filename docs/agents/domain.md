# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`docs/adr/`**: read ADRs that touch the area you're about to work in.

If this folder doesn't exist, **proceed silently**. Don't flag its absence; don't suggest creating it upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates domain docs lazily when terms or decisions actually get resolved.

## File structure

Single-context repo:

```
/
├── docs/adr/
│   └── 0001-<decision>.md
└── src/
```

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (some decision), but worth reopening because…_
