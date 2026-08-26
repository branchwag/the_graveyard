//! Pure, network-free filtering logic for the blast-radius walk. Kept separate from
//! `blast_radius.rs` so it's unit-testable without a live DataHub instance.

use std::collections::HashSet;

use crate::domain::{DeploymentStatus, MlFeature, MlFeatureTable, MlModel, MlModelDeployment, SchemaChange};

/// Features whose `sourceField` actually matches the changed field — the false-positive
/// filter that keeps an unrelated column change from paging every downstream feature.
pub fn filter_affected_features(candidates: &[MlFeature], change: &SchemaChange) -> Vec<MlFeature> {
    candidates.iter().filter(|f| f.touches(change)).cloned().collect()
}

pub fn filter_affected_tables(candidates: &[MlFeatureTable], affected_feature_urns: &HashSet<&str>) -> Vec<MlFeatureTable> {
    candidates
        .iter()
        .filter(|t| t.feature_urns.iter().any(|u| affected_feature_urns.contains(u.as_str())))
        .cloned()
        .collect()
}

pub fn filter_affected_models(candidates: &[MlModel], affected_feature_urns: &HashSet<&str>) -> Vec<MlModel> {
    candidates
        .iter()
        .filter(|m| m.feature_urns.iter().any(|u| affected_feature_urns.contains(u.as_str())))
        .cloned()
        .collect()
}

pub fn filter_in_service(candidates: &[MlModelDeployment]) -> Vec<MlModelDeployment> {
    candidates
        .iter()
        .filter(|d| d.status == DeploymentStatus::InService)
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::ChangeKind;

    fn change() -> SchemaChange {
        SchemaChange {
            dataset_urn: "urn:li:dataset:(urn:li:dataPlatform:demo,raw_transactions,PROD)".to_string(),
            field_path: "txn_amount".to_string(),
            change_kind: ChangeKind::Dropped,
        }
    }

    fn feature(source_field: Option<&str>, dataset_urn: &str) -> MlFeature {
        MlFeature {
            urn: format!("urn:li:mlFeature:(t,{})", source_field.unwrap_or("none")),
            name: "f".to_string(),
            source_dataset_urns: vec![dataset_urn.to_string()],
            source_field: source_field.map(str::to_string),
        }
    }

    #[test]
    fn matching_field_is_affected() {
        let c = change();
        let f = feature(Some("txn_amount"), &c.dataset_urn);
        assert_eq!(filter_affected_features(&[f], &c).len(), 1);
    }

    #[test]
    fn unrelated_field_is_not_affected() {
        let c = change();
        let f = feature(Some("user_age"), &c.dataset_urn);
        assert!(filter_affected_features(&[f], &c).is_empty());
    }

    #[test]
    fn different_dataset_is_not_affected() {
        let c = change();
        let f = feature(Some("txn_amount"), "urn:li:dataset:(urn:li:dataPlatform:demo,other,PROD)");
        assert!(filter_affected_features(&[f], &c).is_empty());
    }

    #[test]
    fn missing_source_field_is_not_affected() {
        let c = change();
        let f = feature(None, &c.dataset_urn);
        assert!(filter_affected_features(&[f], &c).is_empty());
    }

    #[test]
    fn model_with_no_affected_feature_is_excluded() {
        let affected: HashSet<&str> = ["urn:li:mlFeature:(t,txn_amount)"].into_iter().collect();
        let model = MlModel {
            urn: "urn:li:mlModel:(x,m,PROD)".to_string(),
            name: "m".to_string(),
            feature_urns: vec!["urn:li:mlFeature:(t,unrelated)".to_string()],
            deployment_urns: vec![],
            owners: vec![],
        };
        assert!(filter_affected_models(&[model], &affected).is_empty());
    }

    #[test]
    fn out_of_service_deployment_is_excluded() {
        let dep = MlModelDeployment {
            urn: "urn:li:mlModelDeployment:(x,d,PROD)".to_string(),
            name: "d".to_string(),
            status: DeploymentStatus::OutOfService,
            owners: vec![],
            parent_model_urn: "urn:li:mlModel:(x,m,PROD)".to_string(),
        };
        assert!(filter_in_service(&[dep]).is_empty());
    }
}
