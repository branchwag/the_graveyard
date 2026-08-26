//! Thin wrapper around the official DataHub MCP Server (`mcp-server-datahub`, spawned via
//! `uvx`), used for lineage discovery, search, and the structured-property write-back.
//!
//! DataHub entity reads that need ML-specific relationship fields (mlFeatures, deployments,
//! groups, sources) go through `rest_api.rs` instead — see its module doc for why.

use rmcp::model::CallToolRequestParams;
use rmcp::service::{RoleClient, RunningService, ServiceExt};
use rmcp::transport::{ConfigureCommandExt, TokioChildProcess};
use serde_json::{Map, Value, json};
use tokio::process::Command;

use crate::config::Config;
use crate::error::{Result, SentinelError};

pub struct McpClient {
    service: RunningService<RoleClient, ()>,
}

/// One entity found via a lineage traversal or search: its URN and DataHub entity type
/// (e.g. "MLFEATURE", "MLMODEL").
#[derive(Debug, Clone)]
pub struct LineageHit {
    pub urn: String,
    pub entity_type: String,
}

impl McpClient {
    pub async fn connect(config: &Config) -> Result<Self> {
        let transport = TokioChildProcess::new(Command::new(&config.uvx_path).configure(|cmd| {
            cmd.arg(&config.mcp_server_package)
                .env("DATAHUB_GMS_URL", &config.gms_url)
                .env("DATAHUB_GMS_TOKEN", &config.gms_token)
                .env("TOOLS_IS_MUTATION_ENABLED", "true")
                .env("LOGURU_LEVEL", "WARNING");
        }))
        .map_err(|e| Box::new(rmcp::RmcpError::transport_creation::<TokioChildProcess>(e)))?;

        let service = ()
            .serve(transport)
            .await
            .map_err(|e| SentinelError::McpToolError {
                tool: "connect".to_string(),
                message: e.to_string(),
            })?;

        Ok(Self { service })
    }

    async fn call_tool(&self, name: &'static str, arguments: Map<String, Value>) -> Result<Value> {
        let result = self
            .service
            .call_tool(CallToolRequestParams::new(name).with_arguments(arguments))
            .await
            .map_err(Box::new)?;

        if result.is_error == Some(true) {
            let message = result
                .content
                .first()
                .and_then(|c| c.as_text())
                .map(|t| t.text.clone())
                .unwrap_or_else(|| "unknown MCP tool error".to_string());
            return Err(SentinelError::McpToolError {
                tool: name.to_string(),
                message,
            });
        }

        if let Some(structured) = result.structured_content {
            return Ok(structured);
        }

        let text = result
            .content
            .first()
            .and_then(|c| c.as_text())
            .map(|t| t.text.as_str())
            .ok_or_else(|| SentinelError::UnexpectedShape {
                op: name.to_string(),
                detail: "tool result had neither structured_content nor text content".to_string(),
            })?;

        serde_json::from_str(text).map_err(SentinelError::from)
    }

    /// Downstream lineage from `urn`, unbounded-equivalent hop count (3, per the tool's own
    /// docs: "Setting max_hops to 3 is equivalent to unlimited hops").
    pub async fn get_lineage_downstream(&self, urn: &str) -> Result<Vec<LineageHit>> {
        let mut args = Map::new();
        args.insert("urn".to_string(), json!(urn));
        args.insert("upstream".to_string(), json!(false));
        args.insert("max_hops".to_string(), json!(3));
        args.insert("max_results".to_string(), json!(100));

        let value = self.call_tool("get_lineage", args).await?;
        parse_lineage_hits(&value)
    }

    /// Search for entities, e.g. `search("*", Some("entity_type = mlFeatureTable"))`.
    pub async fn search(&self, query: &str, filter: Option<&str>) -> Result<Vec<String>> {
        let mut args = Map::new();
        args.insert("query".to_string(), json!(query));
        if let Some(f) = filter {
            args.insert("filter".to_string(), json!(f));
        }

        let value = self.call_tool("search", args).await?;
        let results = value
            .get("searchResults")
            .or_else(|| value.get("results"))
            .and_then(Value::as_array)
            .ok_or_else(|| SentinelError::UnexpectedShape {
                op: "search".to_string(),
                detail: "missing searchResults array".to_string(),
            })?;

        Ok(results
            .iter()
            .filter_map(|r| {
                r.get("entity")
                    .and_then(|e| e.get("urn"))
                    .or_else(|| r.get("urn"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
            .collect())
    }

    /// Sets a single structured property value on a batch of entity URNs.
    pub async fn add_structured_properties(
        &self,
        property_urn: &str,
        value: &str,
        entity_urns: &[String],
    ) -> Result<()> {
        let mut property_values = Map::new();
        property_values.insert(property_urn.to_string(), json!([value]));

        let mut args = Map::new();
        args.insert("property_values".to_string(), Value::Object(property_values));
        args.insert("entity_urns".to_string(), json!(entity_urns));

        self.call_tool("add_structured_properties", args).await?;
        Ok(())
    }

    pub async fn shutdown(self) -> Result<()> {
        self.service.cancel().await?;
        Ok(())
    }
}

fn parse_lineage_hits(value: &Value) -> Result<Vec<LineageHit>> {
    let mut hits = Vec::new();
    let Some(downstreams) = value.get("downstreams") else {
        return Ok(hits);
    };
    let Some(results) = downstreams.get("searchResults").and_then(Value::as_array) else {
        return Ok(hits);
    };

    for result in results {
        let entity = result.get("entity").ok_or_else(|| SentinelError::UnexpectedShape {
            op: "get_lineage".to_string(),
            detail: "search result missing 'entity'".to_string(),
        })?;
        let urn = entity
            .get("urn")
            .and_then(Value::as_str)
            .ok_or_else(|| SentinelError::UnexpectedShape {
                op: "get_lineage".to_string(),
                detail: "entity missing 'urn'".to_string(),
            })?;
        let entity_type = entity
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or("UNKNOWN");

        hits.push(LineageHit {
            urn: urn.to_string(),
            entity_type: entity_type.to_string(),
        });
    }

    Ok(hits)
}
