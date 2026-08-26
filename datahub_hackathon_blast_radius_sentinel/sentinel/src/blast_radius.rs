use std::collections::HashSet;

use crate::domain::{MlModelDeployment, ScanResult, SchemaChange};
use crate::error::Result;
use crate::lineage;
use crate::mcp_client::McpClient;
use crate::rest_api::RestApiClient;

pub async fn run_scan(mcp: &McpClient, rest: &RestApiClient, change: SchemaChange) -> Result<ScanResult> {
    let lineage_hits = mcp.get_lineage_downstream(&change.dataset_urn).await?;

    let feature_urns: Vec<&str> = lineage_hits
        .iter()
        .filter(|h| h.entity_type == "MLFEATURE")
        .map(|h| h.urn.as_str())
        .collect();
    let model_urns: Vec<&str> = lineage_hits
        .iter()
        .filter(|h| h.entity_type == "MLMODEL")
        .map(|h| h.urn.as_str())
        .collect();

    let mut candidate_features = Vec::with_capacity(feature_urns.len());
    for urn in &feature_urns {
        candidate_features.push(rest.get_ml_feature(urn).await?);
    }

    let affected_features = lineage::filter_affected_features(&candidate_features, &change);
    if affected_features.is_empty() {
        return Ok(ScanResult {
            change,
            affected_features,
            affected_tables: Vec::new(),
            affected_models: Vec::new(),
            affected_deployments: Vec::new(),
        });
    }
    let affected_feature_urns: HashSet<&str> = affected_features.iter().map(|f| f.urn.as_str()).collect();

    let table_urns = mcp.search("*", Some("entity_type = mlFeatureTable")).await?;
    let mut candidate_tables = Vec::with_capacity(table_urns.len());
    for urn in &table_urns {
        candidate_tables.push(rest.get_ml_feature_table(urn).await?);
    }
    let affected_tables = lineage::filter_affected_tables(&candidate_tables, &affected_feature_urns);

    let mut candidate_models = Vec::with_capacity(model_urns.len());
    for urn in &model_urns {
        candidate_models.push(rest.get_ml_model(urn).await?);
    }
    let affected_models = lineage::filter_affected_models(&candidate_models, &affected_feature_urns);

    let mut candidate_deployments: Vec<MlModelDeployment> = Vec::new();
    for model in &affected_models {
        for deployment_urn in &model.deployment_urns {
            candidate_deployments.push(rest.get_ml_model_deployment(deployment_urn, &model.urn).await?);
        }
    }
    let affected_deployments = lineage::filter_in_service(&candidate_deployments);

    Ok(ScanResult {
        change,
        affected_features,
        affected_tables,
        affected_models,
        affected_deployments,
    })
}
