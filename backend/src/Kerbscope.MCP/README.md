# Kerbscope.MCP

Model Context Protocol (MCP) tool servers and capability resources for Kerbscope, following the Streamable HTTP pattern from Rahul Sahay's *Production Agentic AI with .NET & React* course (Module 08) on `.NET 11` with the `ModelContextProtocol` package.

## Published Read-Only Tools (Allowlisted)

| Tool Group | Tool Name | Purpose |
| :--- | :--- | :--- |
| `UkVehicleDataMcpTools` | `dvla_ves_lookup` | Live/cached DVLA VES v1 lookup (or mock when unconfigured) with OGL v3.0 attribution |
| `UkVehicleDataMcpTools` | `dvsa_mot_history` | Live/cached DVSA MOT History v6 lookup with OAuth 2.0 token caching |
| `UkVehicleDataMcpTools` | `lookup_obd_code` | Seeded SAE J2012 / ISO 15031-6 OBD-II code lookup with grounded DVSA MOT manual evidence where available |
| `UkVehicleDataMcpTools` | `search_uk_knowledge` | Grounded hybrid RRF search across Kerbscope's 9 OGL 3.0 UK primary-source docs |
| `CarVerifierMcpTools` | `verify_mileage_and_ulez` | Deterministic JEV odometer clocking detection (`ClockingFlagged`, `NoDropFound`, `InsufficientHistory`, `NotChecked`) and ULEZ check (`Compliant`, `NotCompliant`, `Unknown`). `NoDropFound` needs readings at least 330 days apart and one from the newest test day; with `InsufficientHistory`, `mileageGap` says why |
| `CarVerifierMcpTools` | `verify_quote_math` | Deterministic JEV 20% UK VAT subtotal, VAT, total, and unmatched savings calculation |
| `CarVerifierMcpTools` | `verify_cra_eligibility` | Deterministic Consumer Rights Act 2015 `s.2`, `s.9`, `s.19`, `s.20`, `s.22`, `s.23` remedy tier, and credit card liability under Consumer Credit Act 1974 `s.75`, which takes an optional cash price |
| `CarVerifierMcpTools` | `verify_pcp_deal` | Deterministic PCP and hire purchase sums from typed figures: total amount payable in parts, halfway point and early end under Consumer Credit Act 1974 `s.100` and `s.189` |

## Published Resources

- `kerbscope://capabilities` (`application/json`): Describes Kerbscope's service boundary, OGL 3.0 grounding guarantees, and allowlisted read-only tools.

## Inspecting Locally

Outside Development and Testing, `/mcp` answers 404; when `Mcp__EndpointEnabled=true` turns it on there, it answers 401 to every call. A sign-in token for saved cars does not open it.

Start `Kerbscope.Api` on port `8000`, then inspect `/v1/mcp/status` or run the official MCP Inspector against `/mcp`:

```bash
curl -s http://127.0.0.1:8000/v1/mcp/status | jq
npx --yes @modelcontextprotocol/inspector@2.5.0 --cli --transport http --server-url http://127.0.0.1:8000/mcp --method tools/list
```
