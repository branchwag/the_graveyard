//! Direct client for DataHub's OpenAPI v3 entity endpoint.
//!
//! Neither the DataHub MCP Server's entity-detail fragment nor DataHub's GraphQL schema
//! expose the ML relationship fields this agent needs: GraphQL has no `MLModelDeployment`
//! type at all (verified via schema introspection against DataHub v1.7.0), and the MCP
//! server's fragment omits `mlFeatureProperties.sources`, `mlModelProperties.mlFeatures`,
//! `.deployments`, and `.groups` for every ML entity type. `GET
//! /openapi/v3/entity/{type}/{urn}` returns every raw aspect regardless, so it's the only
//! reliable source for this data — verified directly against a running instance.

use percent_encoding::{AsciiSet, CONTROLS, utf8_percent_encode};
use serde::Deserialize;
use serde_json::Value;

use crate::config::Config;
use crate::domain::{DeploymentStatus, MlFeature, MlFeatureTable, MlModel, MlModelDeployment, Owner};
use crate::error::{Result, SentinelError};

const PATH_ENCODE: &AsciiSet = &CONTROLS
    .add(b' ')
    .add(b'"')
    .add(b'<')
    .add(b'>')
    .add(b'`')
    .add(b'#')
    .add(b'?')
    .add(b'{')
    .add(b'}')
    .add(b'/')
    .add(b'%');

pub struct RestApiClient {
    http: reqwest::Client,
    base_url: String,
    token: String,
}

#[derive(Debug, Deserialize, Default)]
struct OwnershipAspect {
    owners: Vec<RawOwner>,
}

#[derive(Debug, Deserialize)]
struct RawOwner {
    owner: String,
    #[serde(rename = "type")]
    owner_type: String,
}

impl RestApiClient {
    pub fn new(config: &Config) -> Self {
        Self {
            http: reqwest::Client::new(),
            base_url: config.gms_url.trim_end_matches('/').to_string(),
            token: config.gms_token.clone(),
        }
    }

    async fn get_entity_json(&self, entity_type_path: &str, urn: &str) -> Result<Value> {
        let encoded_urn = utf8_percent_encode(urn, PATH_ENCODE).to_string();
        let url = format!("{}/openapi/v3/entity/{entity_type_path}/{encoded_urn}", self.base_url);

        let response = self
            .http
            .get(&url)
            .bearer_auth(&self.token)
            .send()
            .await?;

        if !response.status().is_success() {
            let status = response.status();
            let body = response.text().await.unwrap_or_default();
            return Err(SentinelError::UnexpectedShape {
                op: format!("GET {url}"),
                detail: format!("status {status}: {body}"),
            });
        }

        Ok(response.json::<Value>().await?)
    }

    fn aspect<'a>(entity_json: &'a Value, aspect_name: &str, source: &str) -> Result<&'a Value> {
        entity_json
            .get(aspect_name)
            .and_then(|a| a.get("value"))
            .ok_or_else(|| SentinelError::UnexpectedShape {
                op: source.to_string(),
                detail: format!("missing aspect '{aspect_name}'"),
            })
    }

    fn parse_owners(entity_json: &Value) -> Vec<Owner> {
        entity_json
            .get("ownership")
            .and_then(|a| a.get("value"))
            .and_then(|v| serde_json::from_value::<OwnershipAspect>(v.clone()).ok())
            .unwrap_or_default()
            .owners
            .into_iter()
            .map(|o| Owner {
                urn: o.owner,
                display_name: None,
                owner_type: o.owner_type,
            })
            .collect()
    }

    fn urn_array(value: &Value, field: &str) -> Vec<String> {
        value
            .get(field)
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(|v| v.as_str().map(str::to_string)).collect())
            .unwrap_or_default()
    }

    pub async fn get_ml_feature(&self, urn: &str) -> Result<MlFeature> {
        let json = self.get_entity_json("mlfeature", urn).await?;
        let props = Self::aspect(&json, "mlFeatureProperties", urn)?;

        let name = json
            .get("mlFeatureKey")
            .and_then(|k| k.get("value"))
            .and_then(|v| v.get("name"))
            .and_then(Value::as_str)
            .unwrap_or(urn)
            .to_string();

        Ok(MlFeature {
            urn: urn.to_string(),
            name,
            source_dataset_urns: Self::urn_array(props, "sources"),
            source_field: props
                .get("customProperties")
                .and_then(|cp| cp.get("sourceField"))
                .and_then(Value::as_str)
                .map(str::to_string),
        })
    }

    pub async fn get_ml_feature_table(&self, urn: &str) -> Result<MlFeatureTable> {
        let json = self.get_entity_json("mlfeaturetable", urn).await?;
        let props = Self::aspect(&json, "mlFeatureTableProperties", urn)?;

        let name = json
            .get("mlFeatureTableKey")
            .and_then(|k| k.get("value"))
            .and_then(|v| v.get("name"))
            .and_then(Value::as_str)
            .unwrap_or(urn)
            .to_string();

        Ok(MlFeatureTable {
            urn: urn.to_string(),
            name,
            feature_urns: Self::urn_array(props, "mlFeatures"),
        })
    }

    pub async fn get_ml_model(&self, urn: &str) -> Result<MlModel> {
        let json = self.get_entity_json("mlmodel", urn).await?;
        let props = Self::aspect(&json, "mlModelProperties", urn)?;

        let name = json
            .get("mlModelKey")
            .and_then(|k| k.get("value"))
            .and_then(|v| v.get("name"))
            .and_then(Value::as_str)
            .unwrap_or(urn)
            .to_string();

        Ok(MlModel {
            urn: urn.to_string(),
            name,
            feature_urns: Self::urn_array(props, "mlFeatures"),
            deployment_urns: Self::urn_array(props, "deployments"),
            owners: Self::parse_owners(&json),
        })
    }

    /// Whether `entity_urn` already carries a `property_urn` value containing `signature` —
    /// used as the duplicate-incident guard, since neither `MLModel` nor `MLModelDeployment`
    /// has a usable GraphQL `incidents` field to query instead (see `graphql.rs`).
    pub async fn already_flagged(&self, entity_type_path: &str, entity_urn: &str, property_urn: &str, signature: &str) -> Result<bool> {
        let json = self.get_entity_json(entity_type_path, entity_urn).await?;
        let Some(props) = json.get("structuredProperties").and_then(|a| a.get("value")) else {
            return Ok(false);
        };
        let Some(properties) = props.get("properties").and_then(Value::as_array) else {
            return Ok(false);
        };

        Ok(properties.iter().any(|p| {
            p.get("propertyUrn").and_then(Value::as_str) == Some(property_urn)
                && p.get("values")
                    .and_then(Value::as_array)
                    .is_some_and(|values| {
                        values.iter().any(|v| {
                            v.get("string")
                                .and_then(Value::as_str)
                                .is_some_and(|s| s.contains(signature))
                        })
                    })
        }))
    }

    pub async fn get_ml_model_deployment(&self, urn: &str, parent_model_urn: &str) -> Result<MlModelDeployment> {
        let json = self.get_entity_json("mlmodeldeployment", urn).await?;
        let props = Self::aspect(&json, "mlModelDeploymentProperties", urn)?;

        let name = json
            .get("mlModelDeploymentKey")
            .and_then(|k| k.get("value"))
            .and_then(|v| v.get("name"))
            .and_then(Value::as_str)
            .unwrap_or(urn)
            .to_string();

        let status = props
            .get("status")
            .and_then(Value::as_str)
            .map(DeploymentStatus::parse)
            .unwrap_or(DeploymentStatus::Unknown);

        Ok(MlModelDeployment {
            urn: urn.to_string(),
            name,
            status,
            owners: Self::parse_owners(&json),
            parent_model_urn: parent_model_urn.to_string(),
        })
    }
}
