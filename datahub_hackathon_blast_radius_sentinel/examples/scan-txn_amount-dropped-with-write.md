# Blast Radius Sentinel report

**Change:** `urn:li:dataset:(urn:li:dataPlatform:datahub-sentinel-demo,raw_transactions,PROD)`.`txn_amount` DROPPED

## Affected features

| Feature | URN |
|---|---|
| avg_txn_amount_7d | `urn:li:mlFeature:(fraud_features,avg_txn_amount_7d)` |

## Blast radius

| Model | Deployment | Status | Owners | Incident |
|---|---|---|---|---|
| fraud_detector | fraud-detector-prod | IN_SERVICE | urn:li:corpuser:alice | urn:li:incident:44d90a9a-401a-453f-b2f2-fb9844d553b6 |

**Summary:** 1 feature(s) -> 1 table(s) -> 1 model(s) -> 1 IN_SERVICE deployment(s)
