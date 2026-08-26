"""Simulate the triggering event for the Blast Radius Sentinel demo: an upstream
schema change that silently breaks a production ML model.

Drops the `txn_amount` column from raw_transactions by emitting a new SchemaMetadata
aspect without it. Run seed_demo_data.py first.
"""

from common import ENV, PLATFORM, get_graph
from datahub.emitter.mcp import MetadataChangeProposalWrapper
from datahub.metadata.schema_classes import (
    NumberTypeClass,
    OtherSchemaClass,
    SchemaFieldClass,
    SchemaFieldDataTypeClass,
    SchemaMetadataClass,
    StringTypeClass,
)
from datahub.metadata.urns import DatasetUrn

REMAINING_FIELDS = [
    ("user_id", StringTypeClass, "string"),
    # txn_amount intentionally dropped here.
    ("user_age", NumberTypeClass, "int"),
    ("merchant_category", StringTypeClass, "string"),
]


def main() -> None:
    graph = get_graph()
    dataset_urn = DatasetUrn(PLATFORM, "raw_transactions", ENV)

    schema = SchemaMetadataClass(
        schemaName=dataset_urn.name,
        platform=str(dataset_urn.platform),
        version=1,
        hash="",
        platformSchema=OtherSchemaClass(rawSchema=""),
        fields=[
            SchemaFieldClass(
                fieldPath=name,
                type=SchemaFieldDataTypeClass(type=type_cls()),
                nativeDataType=native,
                nullable=False,
            )
            for name, type_cls, native in REMAINING_FIELDS
        ],
    )
    graph.emit(MetadataChangeProposalWrapper(entityUrn=str(dataset_urn), aspect=schema))
    print(f"Dropped 'txn_amount' from {dataset_urn}. Remaining fields: {[f[0] for f in REMAINING_FIELDS]}")


if __name__ == "__main__":
    main()
