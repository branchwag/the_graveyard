use clap::Args;

#[derive(Args, Debug, Clone)]
pub struct Config {
    /// Base URL of the DataHub GMS server, e.g. http://localhost:8080
    #[arg(long, env = "DATAHUB_GMS_URL")]
    pub gms_url: String,

    /// Personal access token for DataHub
    #[arg(long, env = "DATAHUB_GMS_TOKEN")]
    pub gms_token: String,

    /// Path to the `uvx` executable used to spawn the DataHub MCP server
    #[arg(long, env = "SENTINEL_UVX_PATH", default_value = "uvx")]
    pub uvx_path: String,

    /// Version pin for the mcp-server-datahub package spawned via uvx
    #[arg(long, env = "SENTINEL_MCP_SERVER_VERSION", default_value = "mcp-server-datahub==0.6.0")]
    pub mcp_server_package: String,
}

impl Config {
    pub fn graphql_endpoint(&self) -> String {
        format!("{}/api/graphql", self.gms_url.trim_end_matches('/'))
    }
}
