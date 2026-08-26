use std::fs;
use std::path::PathBuf;

use chrono::Utc;
use comfy_table::{Cell, Color, ContentArrangement, Table};
use owo_colors::OwoColorize;

use crate::domain::ScanResult;
use crate::error::Result;
use crate::writeback::WritebackOutcome;

pub fn render_terminal(scan: &ScanResult, outcomes: Option<&[WritebackOutcome]>) {
    println!(
        "\n{} {}.{} {}\n",
        "Schema change:".bold(),
        scan.change.dataset_urn,
        scan.change.field_path,
        scan.change.change_kind.to_string().red().bold()
    );

    let mut features_table = Table::new();
    features_table.set_content_arrangement(ContentArrangement::Dynamic);
    features_table.set_header(vec!["Affected Feature", "URN"]);
    for feature in &scan.affected_features {
        features_table.add_row(vec![feature.name.clone(), feature.urn.clone()]);
    }
    println!("{}", "Affected Features".bold());
    println!("{features_table}\n");

    let mut blast_table = Table::new();
    blast_table.set_content_arrangement(ContentArrangement::Dynamic);
    blast_table.set_header(vec!["Model", "Deployment", "Status", "Owners", "Incident"]);

    for deployment in &scan.affected_deployments {
        let model_name = scan
            .affected_models
            .iter()
            .find(|m| m.urn == deployment.parent_model_urn)
            .map(|m| m.name.as_str())
            .unwrap_or("?");
        let owners = if deployment.owners.is_empty() {
            "-".to_string()
        } else {
            deployment.owners.iter().map(|o| o.urn.as_str()).collect::<Vec<_>>().join(", ")
        };
        let incident_cell = outcomes
            .and_then(|outs| outs.iter().find(|o| o.model_urn == deployment.parent_model_urn))
            .map(|o| {
                if o.skipped_duplicate {
                    "SKIPPED (duplicate)".to_string()
                } else {
                    o.incident_urn.clone().unwrap_or_else(|| "DRY RUN".to_string())
                }
            })
            .unwrap_or_else(|| "DRY RUN".to_string());

        blast_table.add_row(vec![
            Cell::new(model_name),
            Cell::new(&deployment.name),
            Cell::new("IN_SERVICE").fg(Color::Red),
            Cell::new(owners),
            Cell::new(incident_cell),
        ]);
    }
    println!("{}", "Blast Radius (production deployments only)".bold());
    println!("{blast_table}\n");

    println!(
        "{} {} feature(s) -> {} table(s) -> {} model(s) -> {} IN_SERVICE deployment(s)",
        "Summary:".bold(),
        scan.affected_features.len(),
        scan.affected_tables.len(),
        scan.affected_models.len(),
        scan.affected_deployments.len()
    );
}

pub fn write_markdown(scan: &ScanResult, outcomes: Option<&[WritebackOutcome]>) -> Result<PathBuf> {
    fs::create_dir_all("out")?;

    let dataset_slug = scan
        .change
        .dataset_urn
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '_' })
        .collect::<String>();
    let timestamp = Utc::now().format("%Y%m%dT%H%M%SZ");
    let path = PathBuf::from(format!("out/scan-{dataset_slug}-{}-{timestamp}.md", scan.change.field_path));

    let mut md = String::new();
    md.push_str("# Blast Radius Sentinel report\n\n");
    md.push_str(&format!(
        "**Change:** `{}`.`{}` {}\n\n",
        scan.change.dataset_urn, scan.change.field_path, scan.change.change_kind
    ));

    md.push_str("## Affected features\n\n| Feature | URN |\n|---|---|\n");
    for feature in &scan.affected_features {
        md.push_str(&format!("| {} | `{}` |\n", feature.name, feature.urn));
    }

    md.push_str("\n## Blast radius\n\n| Model | Deployment | Status | Owners | Incident |\n|---|---|---|---|---|\n");
    for deployment in &scan.affected_deployments {
        let model_name = scan
            .affected_models
            .iter()
            .find(|m| m.urn == deployment.parent_model_urn)
            .map(|m| m.name.as_str())
            .unwrap_or("?");
        let owners = if deployment.owners.is_empty() {
            "-".to_string()
        } else {
            deployment.owners.iter().map(|o| o.urn.as_str()).collect::<Vec<_>>().join(", ")
        };
        let incident_cell = outcomes
            .and_then(|outs| outs.iter().find(|o| o.model_urn == deployment.parent_model_urn))
            .map(|o| {
                if o.skipped_duplicate {
                    "SKIPPED (duplicate)".to_string()
                } else {
                    o.incident_urn.clone().unwrap_or_else(|| "DRY RUN".to_string())
                }
            })
            .unwrap_or_else(|| "DRY RUN".to_string());
        md.push_str(&format!(
            "| {model_name} | {} | IN_SERVICE | {owners} | {incident_cell} |\n",
            deployment.name
        ));
    }

    md.push_str(&format!(
        "\n**Summary:** {} feature(s) -> {} table(s) -> {} model(s) -> {} IN_SERVICE deployment(s)\n",
        scan.affected_features.len(),
        scan.affected_tables.len(),
        scan.affected_models.len(),
        scan.affected_deployments.len()
    ));

    fs::write(&path, md)?;
    Ok(path)
}
