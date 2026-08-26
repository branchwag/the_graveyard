//! Writes scan findings back into DataHub: a structured property on the affected model, plus
//! one Incident per affected model listing every affected deployment in its body.
//!
//! Both writes land on the **model**, never the deployment — see `graphql.rs` for the
//! incident restriction. The structured property is model-only for a related but distinct
//! reason, verified by actually calling the MCP tool: `add_structured_properties` validates
//! the property's *definition* via GraphQL before assigning it, and that validation query
//! fails outright — for every target entity, not just deployments — as soon as
//! `mlModelDeployment` appears anywhere in the property definition's `entityTypes`, with
//! `"Unknown entityTypeUrn: urn:li:entityType:datahub.mlModelDeployment"`. So the property is
//! registered with `entityTypes: [mlModel]` only (see `seed/structured_properties.yaml`).

use chrono::Utc;

use crate::domain::{MlModel, MlModelDeployment, ScanResult};
use crate::error::Result;
use crate::graphql::GraphQlClient;
use crate::mcp_client::McpClient;
use crate::rest_api::RestApiClient;

const PROPERTY_URN: &str = "urn:li:structuredProperty:io.datahub.mlsentinel.silentBreakageRisk";

#[derive(Debug)]
pub struct WritebackOutcome {
    pub model_urn: String,
    pub incident_urn: Option<String>,
    pub skipped_duplicate: bool,
}

fn dataset_short_name(dataset_urn: &str) -> &str {
    dataset_urn
        .rsplit_once(',')
        .and_then(|(rest, _env)| rest.rsplit_once(','))
        .map(|(_, name)| name)
        .unwrap_or(dataset_urn)
}

fn signature(scan: &ScanResult) -> String {
    format!("field={}|change={}", scan.change.field_path, scan.change.change_kind)
}

fn incident_description(scan: &ScanResult, model: &MlModel, deployments: &[&MlModelDeployment], detected_at: &str) -> String {
    let mut out = String::new();
    out.push_str(&format!(
        "Root cause: column '{}' was {} on dataset {}.\n\n",
        scan.change.field_path, scan.change.change_kind, scan.change.dataset_urn
    ));
    out.push_str("Impact chain:\n");
    for feature in &scan.affected_features {
        out.push_str(&format!("  {} -> MLFeature: {} ({})\n", scan.change.field_path, feature.name, feature.urn));
    }
    out.push_str(&format!("    -> MLModel: {} ({})\n", model.name, model.urn));
    for deployment in deployments {
        out.push_str(&format!(
            "      -> MLModelDeployment: {} ({}, status=IN_SERVICE)\n",
            deployment.name, deployment.urn
        ));
    }
    out.push('\n');
    if !model.owners.is_empty() {
        out.push_str("Model owners: ");
        out.push_str(
            &model
                .owners
                .iter()
                .map(|o| format!("{} ({})", o.urn, o.owner_type))
                .collect::<Vec<_>>()
                .join(", "),
        );
        out.push('\n');
    }
    out.push_str(&format!("\nDetected by Blast Radius Sentinel at {detected_at}.\n"));
    out.push_str(&format!(
        "Structured property {PROPERTY_URN} has been set on this model \
         with a machine-readable summary of this finding."
    ));
    out
}

pub async fn write_findings(
    scan: &ScanResult,
    mcp: &McpClient,
    rest: &RestApiClient,
    gql: &GraphQlClient,
) -> Result<Vec<WritebackOutcome>> {
    let mut outcomes = Vec::new();
    let sig = signature(scan);

    for model in &scan.affected_models {
        let model_deployments: Vec<&MlModelDeployment> = scan
            .affected_deployments
            .iter()
            .filter(|d| d.parent_model_urn == model.urn)
            .collect();
        if model_deployments.is_empty() {
            continue;
        }

        if rest.already_flagged("mlmodel", &model.urn, PROPERTY_URN, &sig).await? {
            outcomes.push(WritebackOutcome {
                model_urn: model.urn.clone(),
                incident_urn: None,
                skipped_duplicate: true,
            });
            continue;
        }

        let detected_at = Utc::now().to_rfc3339();
        let property_value = format!(
            "BREAKING|source={}|field={}|change={}|detected={}",
            scan.change.dataset_urn, scan.change.field_path, scan.change.change_kind, detected_at
        );

        mcp.add_structured_properties(PROPERTY_URN, &property_value, &[model.urn.clone()]).await?;

        let title = format!(
            "Silent breaking change: {}.{} {} — impacts {}",
            dataset_short_name(&scan.change.dataset_urn),
            scan.change.field_path,
            scan.change.change_kind,
            model.name
        );
        let description = incident_description(scan, model, &model_deployments, &detected_at);
        let incident_urn = gql
            .raise_incident(&model.urn, &title, &description, scan.change.priority())
            .await?;

        outcomes.push(WritebackOutcome {
            model_urn: model.urn.clone(),
            incident_urn: Some(incident_urn),
            skipped_duplicate: false,
        });
    }

    Ok(outcomes)
}
