# Blast Radius Sentinel report

**Change:** `urn:li:dataset:(urn:li:dataPlatform:datahub-sentinel-demo,raw_transactions,PROD)`.`user_age` TYPE_CHANGED from 'int' to 'string'

## Affected features

| Feature | URN |
|---|---|
| user_age_feature | `urn:li:mlFeature:(fraud_features,user_age_feature)` |

## Blast radius

| Model | Deployment | Status | Owners | Incident |
|---|---|---|---|---|
| fraud_detector | fraud-detector-prod | IN_SERVICE | urn:li:corpuser:alice | DRY RUN |

**Summary:** 1 feature(s) -> 1 table(s) -> 1 model(s) -> 1 IN_SERVICE deployment(s)
