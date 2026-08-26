# Blast Radius Sentinel

> Catch silent breaking changes in production ML systems before they cost money —
> built on [DataHub](https://datahub.com)'s ML lineage graph and MCP Server.

Entry for **The Agent Hackathon** (DataHub), Production ML Agents track.

## The problem

An upstream table changes — a column gets dropped, renamed, or its type changes — and
nothing crashes. The feature pipeline keeps running. It just starts feeding garbage into a
production model. Nobody notices until the model's behavior degrades and someone spends a
day tracing it back to a schema change three teams away.

## What it does

**Blast Radius Sentinel** is a Rust CLI agent that:

1. Reads DataHub's ML lineage graph (raw dataset → feature → feature table → model →
   deployment) through the **DataHub MCP Server** (`mcp-server-datahub`, spawned locally
   via `uvx`).
2. Given a schema change on an upstream dataset, walks the graph downstream to find exactly
   which **production** (`IN_SERVICE`) models and deployments are actually affected —
   filtering by the *specific field* that changed, not just "something changed on this
   dataset," so it doesn't cry wolf over unrelated columns.
3. **Writes the finding back into DataHub**: raises an Incident on the affected model and
   sets a structured property (`io.datahub.mlsentinel.silentBreakageRisk`) with a
   machine-parseable summary of the root cause — so the next person *or agent* who looks at
   that model inherits the context instead of it evaporating in a Slack message.

Every run also produces a local Markdown report (`out/scan-*.md`) and a colored terminal
blast-radius tree, so the finding is visible even before anyone opens DataHub.

## See it work

Three real, generated reports are in [`examples/`](examples/) — including one where a
schema change to an *unrelated* column correctly produces zero false positives, and one
showing the exact Incident + structured property that landed in DataHub after a real
`--write` run.

## Architecture

```mermaid
flowchart TD
    subgraph seed["seed/ (Python, one-time setup)"]
        S1["seed_demo_data.py<br/>creates two ML lineage chains"]
        S2["trigger_schema_change.py<br/>drops raw_transactions.txn_amount"]
    end

    subgraph dh["DataHub (Docker quickstart)"]
        GMS["GMS + GraphQL + OpenAPI v3<br/>+ Frontend UI"]
    end

    subgraph sentinel["sentinel (Rust agent)"]
        MCP["mcp_client.rs<br/>search, get_lineage,<br/>add_structured_properties"]
        REST["rest_api.rs<br/>OpenAPI v3 entity reads:<br/>MLFeature/Table/Model/Deployment"]
        GQL["graphql.rs<br/>raiseIncident"]
        BR["blast_radius.rs + lineage.rs<br/>downstream walk + field-level filter"]
        WB["writeback.rs"]
        RPT["report.rs<br/>terminal + out/*.md"]
    end

    MCPSRV["uvx mcp-server-datahub<br/>(stdio child process)"]

    S1 --> GMS
    S2 --> GMS
    MCP <--> MCPSRV
    MCPSRV <--> GMS
    REST --> GMS
    GQL --> GMS
    BR --> MCP
    BR --> REST
    BR --> WB
    WB --> MCP
    WB --> GQL
    BR --> RPT
    WB --> RPT
```

### Why three data-access paths instead of one

This split isn't incidental complexity — it's the result of hands-on testing against a real
local DataHub v1.7.0 instance, and it's worth stating plainly rather than hiding:

- **DataHub MCP Server** (`search`, `get_lineage`, `add_structured_properties`) is the
  primary interface: lineage discovery and the structured-property write-back both go
  through it, which is the "meaningful MCP use" this hackathon is judged on.
- **DataHub's GraphQL schema has no `MLModelDeployment` type at all** (confirmed by schema
  introspection: `__type(name: "MLModelDeployment")` returns `null`, and it's absent from
  the full type listing). The MCP server's own entity-detail fragment also doesn't select
  `mlFeatureProperties.sources`, `mlModelProperties.{mlFeatures,deployments,groups}` for any
  ML entity — so neither path can supply the relationship data the blast-radius walk needs.
  **DataHub's OpenAPI v3 entity endpoint** (`GET /openapi/v3/entity/{type}/{urn}`) returns
  every raw aspect regardless, so that's what `rest_api.rs` uses for all ML entity detail
  reads.
- **Incidents can only be raised via GraphQL** (the MCP server has no incident tool), and
  `raiseIncident`'s `resourceUrn` is server-side restricted to a fixed set of entity types —
  verified by calling it directly: it succeeds against an `MLModel` URN and fails against an
  `MLModelDeployment` URN with `"Entity type ... is not a valid destination"`. The same
  restriction turned up a second time in the structured-property path: the MCP
  `add_structured_properties` tool validates a property's *definition* via GraphQL before
  assigning it, and that validation call fails as soon as `mlModelDeployment` appears
  anywhere in the property's registered `entityTypes`. So both writes — the Incident and the
  structured property — land on the **model**, with every affected deployment (name, URN,
  status, owner) listed inside the Incident body. Sentinel still reads deployment status and
  ownership directly (via OpenAPI v3) to decide what's actually in production; it just can't
  attach DataHub-native governance objects to the deployment entity itself in this DataHub
  version.
- One more deliberate layering: DataHub's native `MLFeature.sources` aspect is
  **dataset-level**, not column-level — a feature only declares which dataset it comes from,
  not which field. To get real field-level precision (the whole point of not paging people
  for irrelevant columns), the seed data also writes a `sourceField` custom property on each
  feature, and Sentinel reads that alongside `sources`. This is called out explicitly rather
  than dressed up as a platform capability: it's a pragmatic layer on a real gap, of exactly
  the kind a platform team would add.

These are all real, verified constraints of the current OSS release — not assumptions — and
each one is a concrete, scoped candidate for an upstream contribution back to
`mcp-server-datahub` or `datahub-project/datahub`.

### Upstream contribution

The first one of those — `mcp-server-datahub`'s `entity_details.gql` fragment never
selecting `MLFeature.properties.sources`, `MLModel.properties.mlFeatures`, or
`MLModel.properties.groups` — is fixed and submitted upstream:
[acryldata/mcp-server-datahub#189](https://github.com/acryldata/mcp-server-datahub/pull/189).
The fix also surfaced and resolved a GraphQL field-merging bug that was silently breaking
*every* `get_lineage` call through this server, not just ML entity lookups, and swaps a
field marked "No longer supported" for its replacement. Verified against a local DataHub
v1.7.0 instance with the same seeded ML entities this repo uses; full upstream test suite
passes (520 passed, 20 skipped, up from 512 passed before the fix).

## Quickstart

Prerequisites: Docker Desktop, Rust (edition 2024 toolchain), Python 3.10+ with `uv`/`uvx`
available, and a Python environment for the seed scripts (`pip install acryl-datahub` — use
a dedicated virtualenv/conda env).

### 1. Start DataHub

```bash
pip install acryl-datahub
datahub docker quickstart
```

If port `3306` is already taken by an existing local MySQL, pass `--mysql-port 3307` (or
edit the generated `~/.datahub/quickstart/docker-compose.yml`'s mysql `published` port —
the CLI flag only rewires the *internal* GMS→MySQL connection string, not the container's
host-published port).

Once it's up: GMS at `http://localhost:8080`, UI at `http://localhost:9002`.

Generate a personal access token (Settings → Access Tokens in the UI, or via GraphQL
`createAccessToken`) and put it, along with the GMS URL, in a `.env` file at the repo root:

```
DATAHUB_GMS_URL=http://localhost:8080
DATAHUB_GMS_TOKEN=<your token>
```

### 2. Register the structured property and seed demo data

```bash
cd seed
datahub properties upsert -f structured_properties.yaml
python seed_demo_data.py
python trigger_schema_change.py   # simulates the triggering schema change
```

This creates two lineage chains: `raw_transactions` → `fraud_features` (two features) →
`fraud_detector` → `fraud-detector-prod` (the one that will break), and a decoy,
`marketing_clicks` → `engagement_features` → `churn_model` → `churn-model-prod`, sharing no
lineage with the first — used to demonstrate no false positives.

### 3. Build and run Sentinel

```bash
cd sentinel
cargo build --release

./target/release/sentinel \
  --gms-url http://localhost:8080 --gms-token <your token> \
  scan --dataset "urn:li:dataset:(urn:li:dataPlatform:datahub-sentinel-demo,raw_transactions,PROD)" \
       --field txn_amount --dropped --write
```

Drop `--write` for a dry run (default) that only prints the report. `--dropped` can be
swapped for `--renamed-to <new_field>` or `--type-changed-from <old> --type-changed-to
<new>`.

## Project layout

```
LICENSE                 Apache 2.0
seed/                    Python: stands up demo ML lineage + triggers the schema change
sentinel/                Rust agent (edition 2024)
  src/mcp_client.rs        DataHub MCP Server client (search, get_lineage, writeback)
  src/rest_api.rs          OpenAPI v3 entity reads (ML relationship detail)
  src/graphql.rs           raiseIncident
  src/lineage.rs           pure filtering logic (unit tested, no network)
  src/blast_radius.rs      orchestrates the scan
  src/writeback.rs         structured property + incident write-back
  src/report.rs            terminal + markdown report rendering
examples/                Sample generated reports + what actually landed in DataHub
```

## Judging criteria, mapped

- **Use of DataHub**: MCP Server for lineage discovery + a real write-back mutation
  (`add_structured_properties`); direct GraphQL for the one write MCP doesn't cover
  (Incidents). Not just reads — the agent contributes back to the graph.
- **Technical execution**: runs end-to-end against a real local DataHub instance; every
  behavior described above (including the platform gaps) was verified by actually calling
  the APIs, not assumed from docs. `cargo clippy` clean, unit-tested filtering logic.
- **Originality**: the field-level precision layer and the model-vs-deployment write target
  are genuine engineering responses to real platform constraints, not features DataHub ships
  out of the box.
- **Real-world usefulness**: "an upstream schema change silently broke a production model
  and nobody was told" is a real, common failure mode for any team running a feature store.
- **Bonus (open-source contribution)**: the MLModelDeployment GraphQL/incident/structured-
  property gaps documented above are concrete, scoped opportunities for a real upstream
  contribution to `datahub-project/datahub` or `acryldata/mcp-server-datahub`.

## License

Apache 2.0 — see [LICENSE](LICENSE).
