use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Owner {
    pub urn: String,
    pub display_name: Option<String>,
    pub owner_type: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct MlFeature {
    pub urn: String,
    pub name: String,
    /// Dataset(s) this feature's native `sources` aspect points at (dataset-level only).
    pub source_dataset_urns: Vec<String>,
    /// The specific source field, read from `customProperties.sourceField` — see README
    /// for why this exists: DataHub's native MLFeature.sources is dataset-granular, not
    /// field-granular, so this is a deliberate, documented layer on top of it.
    pub source_field: Option<String>,
}

impl MlFeature {
    pub fn touches(&self, change: &SchemaChange) -> bool {
        self.source_dataset_urns
            .iter()
            .any(|urn| urn == &change.dataset_urn)
            && self.source_field.as_deref() == Some(change.field_path.as_str())
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct MlFeatureTable {
    pub urn: String,
    pub name: String,
    pub feature_urns: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct MlModel {
    pub urn: String,
    pub name: String,
    pub feature_urns: Vec<String>,
    pub deployment_urns: Vec<String>,
    pub owners: Vec<Owner>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DeploymentStatus {
    InService,
    OutOfService,
    Creating,
    Updating,
    RollingBack,
    Deleting,
    Failed,
    Unknown,
}

impl DeploymentStatus {
    pub fn parse(raw: &str) -> Self {
        match raw {
            "IN_SERVICE" => Self::InService,
            "OUT_OF_SERVICE" => Self::OutOfService,
            "CREATING" => Self::Creating,
            "UPDATING" => Self::Updating,
            "ROLLING_BACK" => Self::RollingBack,
            "DELETING" => Self::Deleting,
            "FAILED" => Self::Failed,
            _ => Self::Unknown,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct MlModelDeployment {
    pub urn: String,
    pub name: String,
    pub status: DeploymentStatus,
    pub owners: Vec<Owner>,
    pub parent_model_urn: String,
}

#[derive(Debug, Clone, Serialize)]
pub enum ChangeKind {
    Dropped,
    Renamed { new_field_path: String },
    TypeChanged { old_type: String, new_type: String },
}

impl std::fmt::Display for ChangeKind {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Dropped => write!(f, "DROPPED"),
            Self::Renamed { new_field_path } => write!(f, "RENAMED to '{new_field_path}'"),
            Self::TypeChanged { old_type, new_type } => {
                write!(f, "TYPE_CHANGED from '{old_type}' to '{new_type}'")
            }
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct SchemaChange {
    pub dataset_urn: String,
    pub field_path: String,
    pub change_kind: ChangeKind,
}

impl SchemaChange {
    pub fn priority(&self) -> &'static str {
        match self.change_kind {
            ChangeKind::Dropped => "CRITICAL",
            ChangeKind::TypeChanged { .. } => "HIGH",
            ChangeKind::Renamed { .. } => "MEDIUM",
        }
    }
}

#[derive(Debug, Serialize)]
pub struct ScanResult {
    pub change: SchemaChange,
    pub affected_features: Vec<MlFeature>,
    pub affected_tables: Vec<MlFeatureTable>,
    pub affected_models: Vec<MlModel>,
    pub affected_deployments: Vec<MlModelDeployment>,
}
