//! Direct GraphQL client for the one operation nothing else covers: raising incidents (the
//! MCP server has no incident tool at all).
//!
//! `raiseIncident`'s `resourceUrn` is server-side restricted to a fixed set of entity types
//! (dataset, dashboard, chart, dataJob, dataFlow, mlModel — verified by calling it: it
//! succeeds for an `MLModel` urn and fails for an `MLModelDeployment` urn with "Entity type
//! ... is not a valid destination"). So incidents are always raised on the affected
//! **model**, never the deployment — see `writeback.rs`.

use serde_json::{Value, json};

use crate::config::Config;
use crate::error::{Result, SentinelError};

pub struct GraphQlClient {
    http: reqwest::Client,
    endpoint: String,
    token: String,
}

const RAISE_INCIDENT_MUTATION: &str = r#"
mutation raiseIncident($input: RaiseIncidentInput!) {
  raiseIncident(input: $input)
}
"#;

impl GraphQlClient {
    pub fn new(config: &Config) -> Self {
        Self {
            http: reqwest::Client::new(),
            endpoint: config.graphql_endpoint(),
            token: config.gms_token.clone(),
        }
    }

    async fn execute(&self, query: &str, variables: Value) -> Result<Value> {
        let response = self
            .http
            .post(&self.endpoint)
            .bearer_auth(&self.token)
            .json(&json!({ "query": query, "variables": variables }))
            .send()
            .await?
            .json::<Value>()
            .await?;

        if let Some(errors) = response.get("errors").and_then(Value::as_array)
            && !errors.is_empty()
        {
            let messages = errors.iter().map(Value::to_string).collect::<Vec<_>>().join("; ");
            return Err(SentinelError::GraphQlErrors(messages));
        }

        response
            .get("data")
            .cloned()
            .ok_or_else(|| SentinelError::UnexpectedShape {
                op: "graphql".to_string(),
                detail: "response missing 'data'".to_string(),
            })
    }

    pub async fn raise_incident(
        &self,
        resource_urn: &str,
        title: &str,
        description: &str,
        priority: &str,
    ) -> Result<String> {
        let variables = json!({
            "input": {
                "resourceUrn": resource_urn,
                "type": "DATA_SCHEMA",
                "title": title,
                "description": description,
                "priority": priority,
            }
        });

        let data = self.execute(RAISE_INCIDENT_MUTATION, variables).await?;
        data.get("raiseIncident")
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or_else(|| SentinelError::UnexpectedShape {
                op: "raiseIncident".to_string(),
                detail: "response missing incident urn".to_string(),
            })
    }
}
