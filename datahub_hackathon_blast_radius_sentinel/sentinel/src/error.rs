#[derive(Debug, thiserror::Error)]
pub enum SentinelError {
    #[error("failed to spawn or communicate with mcp-server-datahub: {0}")]
    McpTransport(#[from] Box<rmcp::RmcpError>),

    #[error("MCP service error: {0}")]
    McpService(#[from] Box<rmcp::ServiceError>),

    #[error("MCP tool '{tool}' returned an error: {message}")]
    McpToolError { tool: String, message: String },

    #[error("unexpected response shape from '{op}': {detail}")]
    UnexpectedShape { op: String, detail: String },

    #[error("mcp shutdown error: {0}")]
    McpShutdown(#[from] tokio::task::JoinError),

    #[error("GraphQL request failed: {0}")]
    GraphQlTransport(#[from] reqwest::Error),

    #[error("GraphQL returned errors: {0}")]
    GraphQlErrors(String),

    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
}

pub type Result<T> = std::result::Result<T, SentinelError>;
