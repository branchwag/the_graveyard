mod blast_radius;
mod config;
mod domain;
mod error;
mod graphql;
mod lineage;
mod mcp_client;
mod report;
mod rest_api;
mod writeback;

use clap::{Parser, Subcommand};

use config::Config;
use domain::{ChangeKind, SchemaChange};
use graphql::GraphQlClient;
use mcp_client::McpClient;
use rest_api::RestApiClient;

#[derive(Parser)]
#[command(name = "sentinel", about = "Blast Radius Sentinel: catches silent schema breakage in production ML lineage")]
struct Cli {
    #[command(flatten)]
    config: Config,

    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Scan for the blast radius of a schema change on an upstream dataset.
    Scan {
        /// URN of the dataset whose schema changed.
        #[arg(long)]
        dataset: String,

        /// Name of the field that changed.
        #[arg(long)]
        field: String,

        /// The field was dropped.
        #[arg(long)]
        dropped: bool,

        /// The field was renamed to this new field path.
        #[arg(long)]
        renamed_to: Option<String>,

        /// The field's type changed from this old type.
        #[arg(long, requires = "type_changed_to")]
        type_changed_from: Option<String>,

        /// The field's type changed to this new type.
        #[arg(long, requires = "type_changed_from")]
        type_changed_to: Option<String>,

        /// Actually write findings back to DataHub (structured properties + incidents).
        /// Without this flag, sentinel only reports what it would do.
        #[arg(long)]
        write: bool,
    },
}

fn build_change(
    dataset: String,
    field: String,
    dropped: bool,
    renamed_to: Option<String>,
    type_changed_from: Option<String>,
    type_changed_to: Option<String>,
) -> anyhow::Result<SchemaChange> {
    let change_kind = match (dropped, renamed_to, type_changed_from, type_changed_to) {
        (true, None, None, None) => ChangeKind::Dropped,
        (false, Some(new_field_path), None, None) => ChangeKind::Renamed { new_field_path },
        (false, None, Some(old_type), Some(new_type)) => ChangeKind::TypeChanged { old_type, new_type },
        _ => anyhow::bail!("specify exactly one of --dropped, --renamed-to, or --type-changed-from/--type-changed-to"),
    };

    Ok(SchemaChange {
        dataset_urn: dataset,
        field_path: field,
        change_kind,
    })
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    let cli = Cli::parse();

    match cli.command {
        Command::Scan {
            dataset,
            field,
            dropped,
            renamed_to,
            type_changed_from,
            type_changed_to,
            write,
        } => {
            let change = build_change(dataset, field, dropped, renamed_to, type_changed_from, type_changed_to)?;

            let mcp = McpClient::connect(&cli.config).await?;
            let rest = RestApiClient::new(&cli.config);
            let gql = GraphQlClient::new(&cli.config);

            let scan_result = blast_radius::run_scan(&mcp, &rest, change).await?;

            let outcomes = if write {
                Some(writeback::write_findings(&scan_result, &mcp, &rest, &gql).await?)
            } else {
                None
            };

            report::render_terminal(&scan_result, outcomes.as_deref());
            let path = report::write_markdown(&scan_result, outcomes.as_deref())?;
            println!("\nReport written to {}", path.display());

            mcp.shutdown().await?;
        }
    }

    Ok(())
}
