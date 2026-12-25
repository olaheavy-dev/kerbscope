# 0003. Use .NET 11 for the Kerbscope Backend

Date: 2026-12-14
Status: Accepted

## Context

Kerbscope's backend follows the architecture of *Production Agentic AI with .NET 10 & React* (ASP.NET Core Web APIs, EF Core, PostgreSQL with `pgvector`, MCP tool servers, multi-agent orchestration, JEV verification, and durable workflow memory).

`.NET 11` (STS) shipped on 10 November 2026 alongside EF Core 11 and `Npgsql.EntityFrameworkCore.PostgreSQL` v11. Under Microsoft's updated 2-year STS policy, both `.NET 11` (STS) and `.NET 10` (LTS) reach End of Support on the exact same date: **14 November 2028**.

## Decision

Target **`.NET 11`** (`global.json` pinned to `11.0.100`, `rollForward: latestFeature`) with **EF Core 11**, **`Npgsql.EntityFrameworkCore.PostgreSQL` v11**, and **`Pgvector.EntityFrameworkCore` 0.3.0+** under `backend/`.

## Consequences

- **Same support runway as .NET 10 LTS:** Supported through 14 November 2028 with no premature upgrade penalty.
- **Better PostgreSQL JSON & AI ergonomics:** Npgsql 11 supports indexing directly over `ToJson()` complex types (ideal for `dvla_snapshots`, `mot_tests`, and `agent_runs` traces) alongside C# 15 union types for discriminated JEV and HITL results.
- **Course compatibility:** Course patterns map directly to `.NET 11` Minimal APIs and EF Core 11 with no breaking architectural differences.
- **Template alignment:** Because `house-template-base` v0.7.0 covers `nextjs` and `fastapi` stacks, `.NET 11` targets live cleanly in `mk/dotnet.mk` and `global.json` without modifying template-owned base files.
