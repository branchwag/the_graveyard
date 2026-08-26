"""Seed two parallel ML lineage chains into DataHub for the Blast Radius Sentinel demo.

Chain A ("fraud") is the chain that will later break: a schema change to
raw_transactions.txn_amount should ripple through to fraud-detector-prod.

Chain B ("churn") is a decoy chain sharing no lineage with Chain A, used to prove
the agent does not false-positive on unrelated models.
"""

from common import ENV, PLATFORM, get_graph
from datahub.emitter.mcp import MetadataChangeProposalWrapper
from datahub.metadata.schema_classes import (
    MLFeaturePropertiesClass,
    MLFeatureTablePropertiesClass,
    MLModelDeploymentPropertiesClass,
    MLModelGroupPropertiesClass,
    MLModelPropertiesClass,
    OtherSchemaClass,
    OwnerClass,
    OwnershipClass,
    OwnershipTypeClass,
    SchemaFieldClass,
    SchemaFieldDataTypeClass,
    SchemaMetadataClass,
    StringTypeClass,
    NumberTypeClass,
    BooleanTypeClass,
    CorpUserInfoClass,
)
from datahub.metadata.urns import (
    CorpUserUrn,
    DatasetUrn,
    MlFeatureTableUrn,
    MlFeatureUrn,
    MlModelDeploymentUrn,
    MlModelGroupUrn,
    MlModelUrn,
)


def make_schema(dataset_urn: DatasetUrn, fields: list[tuple[str, object, str]]) -> SchemaMetadataClass:
    return SchemaMetadataClass(
        schemaName=dataset_urn.name,
        platform=str(dataset_urn.platform),
        version=0,
        hash="",
        platformSchema=OtherSchemaClass(rawSchema=""),
        fields=[
            SchemaFieldClass(
                fieldPath=name,
                type=SchemaFieldDataTypeClass(type=type_cls()),
                nativeDataType=native,
                nullable=False,
            )
            for name, type_cls, native in fields
        ],
    )


def emit_owner(graph, entity_urn: str, owner_username: str, owner_type: str) -> None:
    owner_urn = CorpUserUrn(owner_username)
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=str(owner_urn),
            aspect=CorpUserInfoClass(active=True, displayName=owner_username, email=f"{owner_username}@example.com"),
        )
    )
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=entity_urn,
            aspect=OwnershipClass(owners=[OwnerClass(owner=str(owner_urn), type=owner_type)]),
        )
    )


def seed_chain(
    graph,
    *,
    dataset_name: str,
    dataset_fields: list[tuple[str, object, str]],
    feature_table_name: str,
    features: list[tuple[str, str, str]],  # (feature_name, source_field, description)
    model_name: str,
    model_group_name: str,
    deployment_name: str,
    owner_username: str,
) -> None:
    dataset_urn = DatasetUrn(PLATFORM, dataset_name, ENV)
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=str(dataset_urn),
            aspect=make_schema(dataset_urn, dataset_fields),
        )
    )
    print(f"  seeded dataset {dataset_urn}")

    feature_urns: list[str] = []
    for feature_name, source_field, description in features:
        feature_urn = MlFeatureUrn(feature_table_name, feature_name)
        graph.emit(
            MetadataChangeProposalWrapper(
                entityUrn=str(feature_urn),
                aspect=MLFeaturePropertiesClass(
                    description=description,
                    sources=[str(dataset_urn)],
                    customProperties={"sourceField": source_field},
                ),
            )
        )
        feature_urns.append(str(feature_urn))
        print(f"  seeded feature {feature_urn} (sourceField={source_field})")

    feature_table_urn = MlFeatureTableUrn(PLATFORM, feature_table_name)
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=str(feature_table_urn),
            aspect=MLFeatureTablePropertiesClass(
                description=f"Feature table for {model_name}",
                mlFeatures=feature_urns,
            ),
        )
    )
    print(f"  seeded feature table {feature_table_urn}")

    model_group_urn = MlModelGroupUrn(PLATFORM, model_group_name, ENV)
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=str(model_group_urn),
            aspect=MLModelGroupPropertiesClass(description=f"Model group for {model_name}"),
        )
    )

    deployment_urn = MlModelDeploymentUrn(PLATFORM, deployment_name, ENV)
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=str(deployment_urn),
            aspect=MLModelDeploymentPropertiesClass(
                description=f"Production deployment of {model_name}",
                status="IN_SERVICE",
            ),
        )
    )
    print(f"  seeded deployment {deployment_urn} (IN_SERVICE)")

    model_urn = MlModelUrn(PLATFORM, model_name, ENV)
    graph.emit(
        MetadataChangeProposalWrapper(
            entityUrn=str(model_urn),
            aspect=MLModelPropertiesClass(
                description=f"{model_name} production model",
                mlFeatures=feature_urns,
                groups=[str(model_group_urn)],
                deployments=[str(deployment_urn)],
            ),
        )
    )
    print(f"  seeded model {model_urn}")

    emit_owner(graph, str(model_urn), owner_username, OwnershipTypeClass.TECHNICAL_OWNER)
    emit_owner(graph, str(deployment_urn), owner_username, OwnershipTypeClass.BUSINESS_OWNER)


def main() -> None:
    graph = get_graph()

    print("Seeding Chain A (fraud detection - will break)...")
    seed_chain(
        graph,
        dataset_name="raw_transactions",
        dataset_fields=[
            ("user_id", StringTypeClass, "string"),
            ("txn_amount", NumberTypeClass, "double"),
            ("user_age", NumberTypeClass, "int"),
            ("merchant_category", StringTypeClass, "string"),
        ],
        feature_table_name="fraud_features",
        features=[
            ("avg_txn_amount_7d", "txn_amount", "7-day rolling average transaction amount"),
            ("user_age_feature", "user_age", "Customer age at time of transaction"),
        ],
        model_name="fraud_detector",
        model_group_name="fraud_models",
        deployment_name="fraud-detector-prod",
        owner_username="alice",
    )

    print("Seeding Chain B (churn model - decoy, unrelated)...")
    seed_chain(
        graph,
        dataset_name="marketing_clicks",
        dataset_fields=[
            ("click_id", StringTypeClass, "string"),
            ("user_id", StringTypeClass, "string"),
            ("click_timestamp", NumberTypeClass, "long"),
            ("campaign_id", StringTypeClass, "string"),
        ],
        feature_table_name="engagement_features",
        features=[
            ("click_rate_feature", "click_timestamp", "Click rate derived from click timestamps"),
        ],
        model_name="churn_model",
        model_group_name="churn_models",
        deployment_name="churn-model-prod",
        owner_username="bob",
    )

    print("Done. Both chains seeded.")


if __name__ == "__main__":
    main()
