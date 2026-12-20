# YunCMS 2.1.5 release guide

YunCMS 2.1.5 adds independent controls for structured application output and database audit recording. The Items REST API returns HTTP 400 with `QUERY_COST_LIMIT` when a query exceeds the cost budget.

## Install or update

Install YunCMS 2.1.5 with `npm install @yunsoft/yuncms@2.1.5` or run the `yunsoftofficial/yuncms:2.1.5` Docker image. For an existing instance, follow the [managed upgrade guide](https://github.com/Yunsoft-Software/yuncms/blob/v2.1.5/docs/upgrades.md).

## Control logging

| Purpose | Project environment | Compose environment |
| --- | --- | --- |
| Default structured application output | `LOG_LEVEL=info` | `YUNCMS_LOG_LEVEL=info` |
| Suppress structured application output | `LOG_LEVEL=silent` | `YUNCMS_LOG_LEVEL=silent` |
| Record native audit entries | `AUDIT_LOG_ENABLED=true` | `YUNCMS_AUDIT_LOG_ENABLED=true` |
| Pause new native audit entries | `AUDIT_LOG_ENABLED=false` | `YUNCMS_AUDIT_LOG_ENABLED=false` |

Apply project environment changes by restarting YunCMS. For Compose, run `docker compose up -d yuncms` after changing the Compose environment. Administrators can still read existing audit entries and request cleanup while recording is paused. Managed system fields, Content History and Flow run history keep their own settings.

See the [configuration guide](https://github.com/Yunsoft-Software/yuncms/blob/v2.1.5/docs/configuration.md#audit-logging-and-retention) and [GitHub release](https://github.com/Yunsoft-Software/yuncms/releases/tag/v2.1.5).
