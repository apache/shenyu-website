---
sidebar_position: 2
title: Upgrade to 2.7.2
keywords: ["upgrade", "2.7.2", "migration"]
description: Upgrade Apache ShenYu to 2.7.2, including database, configuration, and integration changes.
---

This guide covers the released `v2.7.2` source and distributions. Read the [release notes](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md) and compare the release configuration with your deployment before replacing Admin or Bootstrap. Keep the existing configuration and database backups together with the previous binaries for rollback.

## Runtime and dependencies

Use JDK 17 or later. The release uses Spring Boot `3.5.16`, Spring Cloud `2025.0.3`, and H2 `2.3.232`. Custom gateways and extensions must align their dependency management with the [release POM](https://github.com/apache/shenyu/blob/v2.7.2/pom.xml); do not combine ShenYu 2.7.2 with the old Spring Boot 2.x examples. Set `shenyu.version` to `2.7.2` when following examples that use that Maven property. `${project.version}` examples refer to the version of the ShenYu source checkout; replace it with `2.7.2` in an independently versioned application.

The release notes also describe unresolved dependency advisories and the affected configurations. A version upgrade alone does not establish that every optional integration is unaffected.

## Database migration and upgrade order

For a new installation, use the [v2.7.2 initialization scripts](https://github.com/apache/shenyu/tree/v2.7.2/db/init). Some scripts recreate tables. `CREATE TABLE IF NOT EXISTS` leaves an existing table's definition intact. The default in-memory H2 database is disposable.

For an existing database, rehearse the following steps on a restored copy first.

1. Verify that every gateway has the current configuration. Freeze changes, stop **all Admin instances and other database writers**, then back up the schema and data, including `data_permission`, `instance_info`, `mock_request_record` and `dashboard_user`. Save the matching Admin, Bootstrap and API client packages, configuration and signing key. Record the [pre-migration checks](#database-checks).
2. Keep Admin stopped. Apply each required script for your database **in full, once**, stopping on the first error. Check the result of each script. Confirm the final script also created `registration_fencing_target` and `dashboard_user.token_version` before starting Admin.
3. Update API clients to read `logged` before switching them to the new Admin. Upgrade **every Bootstrap instance before or together with Admin**. Older gateways cannot read `logged` from the new Admin, even though the REST API still accepts `loged` in requests.
4. Start Admin with the [signing key](./deployment-before.md#admin-signing-key). Keep normal writes paused until the [rollout checks](#verify-and-roll-back) pass.

### Choose the scripts for your starting schema

The [v2.7.2 release notes](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md) require the final script **even though its filename ends in `2.7.3-<dialect>.sql`**. Check the migration history and schema against the [release database guide](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/upgrade-guide.md).

* **2.7.1** — run the first script, then the final script. For older databases, first apply the [intervening migrations](https://github.com/apache/shenyu/tree/v2.7.2/db/upgrade) in order through 2.7.1. Persistent H2 has separate prerequisites below.
* **2.7.2 with only the first script completed** — confirm `instance_info.last_heart_beat_time` exists and `selector` and `rule` still have `loged`. Run only the final script.
* **Fresh or fully migrated 2.7.2** — verify the schema and skip both scripts. If the history is unclear or a script ran partially, stop and reconcile with the backup before proceeding.

| Database | First script | Final script |
| --- | --- | --- |
| MySQL | [2.7.1-upgrade-2.7.2-mysql.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-mysql.sql) | [2.7.2-upgrade-2.7.3-mysql.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-mysql.sql) |
| PostgreSQL | [2.7.1-upgrade-2.7.2-pg.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-pg.sql) | [2.7.2-upgrade-2.7.3-pg.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-pg.sql) |
| Oracle | [2.7.1-upgrade-2.7.2-oracle.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-oracle.sql) | [2.7.2-upgrade-2.7.3-oracle.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-oracle.sql) |
| openGauss | [2.7.1-upgrade-2.7.2-og.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-og.sql) | [2.7.2-upgrade-2.7.3-og.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-og.sql) |
| OceanBase (MySQL mode) | [2.7.1-upgrade-2.7.2-ob.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-ob.sql) | [2.7.2-upgrade-2.7.3-ob.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-ob.sql) |
| H2 | [Prepare the import](#persistent-h2-databases) | [2.7.2-upgrade-2.7.3-h2.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-h2.sql) |

**MySQL** requires 8.0 for `RENAME COLUMN`. On 5.7, replace both renames in a reviewed copy with `ALTER TABLE selector CHANGE COLUMN loged logged <full definition>` and the equivalent for `rule`. Copy each definition from `SHOW CREATE TABLE`, including nullability, defaults and comments. Before running either script, check that InnoDB supports the full identity key (up to 1,736 bytes with `utf8mb4`). For a legacy 767-byte limit, enable large prefixes with `DYNAMIC` row format or upgrade. Prefix indexes can merge distinct identities.

### Persistent H2 databases

1. Back up the closed database file. Use H2 `1.4.200` to export it with `SCRIPT TO 'backup.sql'`.
2. Create a separate H2 `2.3.232` database in `MODE=MySQL` and run `RUNSCRIPT FROM 'backup.sql' FROM_1X`. See the [H2 migration guide](https://www.h2database.com/html/migration-to-v2.html). Keep the original file for the old driver.
3. For pre-2.7.2 schemas, add `instance_info.last_heart_beat_time BIGINT DEFAULT 0 NOT NULL` if missing. There is no first H2 script. Compare the import with the [release H2 schema](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/sql-script/h2/schema.sql) and reconcile earlier changes, including grant uniqueness and `app_auth_request`.
4. Run the final H2 script once on the prepared import and verify it before switching Admin to the new file.

### Database checks {#database-checks}

Run these queries before and after migration. The first two should return no rows after migration. Compare the header row count and maximum length on the same engine, then check representative values against the backup.

```sql
SELECT user_id, data_type, data_id, COUNT(*)
FROM data_permission
GROUP BY user_id, data_type, data_id HAVING COUNT(*) > 1;

SELECT namespace_id, instance_ip, instance_port, instance_type, COUNT(*)
FROM instance_info
GROUP BY namespace_id, instance_ip, instance_port, instance_type HAVING COUNT(*) > 1;

SELECT COUNT(*), MAX(LENGTH(header)) FROM mock_request_record;
```

* The first script keeps the smallest `id` per grant and creates `idx_data_permission_user_type`. Existing heartbeats start at `0`.
* The final script keeps the complete `instance_info` row with the greatest `last_heart_beat_time`, breaking ties by greatest `date_updated`, `date_created`, then `id`. Check the surviving IDs against the backup. Different namespaces remain distinct.
* Existing API-debug headers move from `VARCHAR(1024)` to `TEXT` on MySQL, OceanBase, PostgreSQL and openGauss, or `CLOB` on Oracle and H2. Oracle copies `VARCHAR2` values into a new CLOB before replacing the column. On MySQL and OceanBase, custom writers must supply `header` and respect the 65,535-byte `TEXT` limit.

Use the catalog queries for your database. Expect `logged` in both `selector` and `rule`, no `loged`, and the header type above. Check that `uk_instance_info_identity` covers all four columns in the order shown in the second `GROUP BY` and enforces uniqueness on their full values.

**MySQL and OceanBase (MySQL mode)** — look for `Non_unique = 0` and `Sub_part = NULL` on all four rows.

```sql
SHOW COLUMNS FROM selector LIKE 'log%';
SHOW COLUMNS FROM rule LIKE 'log%';
SHOW COLUMNS FROM mock_request_record LIKE 'header';
SHOW INDEX FROM instance_info WHERE Key_name = 'uk_instance_info_identity';
```

**PostgreSQL and openGauss** — check for `CREATE UNIQUE INDEX` in `indexdef`.

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE LOWER(table_schema) = 'public'
  AND ((LOWER(table_name) IN ('selector', 'rule') AND LOWER(column_name) IN ('loged', 'logged'))
    OR (LOWER(table_name) = 'mock_request_record' AND LOWER(column_name) = 'header'));
```

```sql
SELECT indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'instance_info'
  AND indexname = 'uk_instance_info_identity';
```

**H2** — run the `information_schema.columns` query above for the default `PUBLIC` schema. H2 reports CLOB as `CHARACTER LARGE OBJECT`. A fresh database may append a suffix to the unique constraint's index name.

```sql
SELECT index_name, column_name, ordinal_position
FROM information_schema.index_columns
WHERE LOWER(table_schema) = 'public' AND LOWER(table_name) = 'instance_info'
  AND is_unique
ORDER BY index_name, ordinal_position;
```

**Oracle** — connect as the table owner and check for `UNIQUE` on all four rows.

```sql
SELECT table_name, column_name, data_type FROM user_tab_columns
WHERE (table_name IN ('SELECTOR', 'RULE') AND column_name IN ('LOGED', 'LOGGED'))
   OR (table_name = 'MOCK_REQUEST_RECORD' AND column_name = 'HEADER');

SELECT i.uniqueness, c.column_name, c.column_position
FROM user_indexes i JOIN user_ind_columns c ON c.index_name = i.index_name
WHERE i.table_name = 'INSTANCE_INFO' AND i.index_name = 'UK_INSTANCE_INFO_IDENTITY'
ORDER BY c.column_position;
```

## Admin authentication and API clients

Set `shenyu.jwt.secret-key` explicitly, or supply `SHENYU_JWT_SECRETKEY`. Admin refuses to start with a blank key or the old public/default keys. All Admin instances must use the same signing key. Upgrade and rollback invalidate existing login sessions, so users must log in again. See [Admin configuration](../user-guide/property-config/admin-property-config.md#shenyujwt-config).

When a user signs in with a local account, Admin [upgrades legacy SHA-512 password hashes to bcrypt](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/java/org/apache/shenyu/admin/service/impl/DashboardUserServiceImpl.java#L477-L488). The 2.7.1 Admin expects the old format. Restore the account data together with the old Admin.

The `selector` and `rule` database columns, Admin REST DTOs/VOs, and gateway `RuleData` use `logged` instead of `loged`. During the compatibility window, Admin still accepts the old REST request field through an alias, but responses use `logged`; update clients that read the response field. Stored rate-limiter handle JSON still accepts the old spelling. Admin disables Shiro RememberMe; custom security-manager integrations must preserve that behavior unless they independently migrate to a fixed implementation.

## Gateway configuration and routing

* HTTP keep-alive now defaults to `true`; the connection pool defaults to `FIXED`, with a `3000` ms acquisition timeout. Size `pool.maxConnections` for the deployment and set `pool.maxIdleTime` below the upstream idle timeout. `keepAlive: false` and `pool.type: ELASTIC` restore the respective former behaviors when needed.
* `responseTimeout` defaults to `3000` ms and limits gaps between response reads, including after headers. Review SSE, long-polling, and token streams. A non-positive value disables only this deadline; separately configured read/idle handlers, route deadlines, retries, and caller timeouts still apply.
* Review the total retry budget as well as the per-attempt timeout. For the `current` strategy, exceeding the aggregate budget returns HTTP 504, while exhausting retries returns HTTP 408. See the release notes for the strategy-specific budget formula.
* Match caching uses `selectorMatchCache.cache` and `ruleMatchCache.cache`. Remove the old `trie` sections and review path-only eligibility and the TTL bound in [Gateway configuration](../user-guide/property-config/gateway-property-config.md).
* Invalid CORS `origin-regex` expressions now fail gateway startup. Validate them before rollout.
* Divide `headerMaxSize` counts names, values, line framing, and the terminating CRLF. Review limits for requests near the old boundary.
* `leastActive` now counts active WebSocket sessions and Apache Dubbo gray-route calls. `shortestResponse` outside Divide and the gRPC/TCP/Java SDK paths retain the fallbacks described in the release notes.
* Changing the MCP server selector's message endpoint rebuilds its SSE transport. Existing clients must reconnect and initialize again.

## Registry providers and extension APIs

SDK libraries, SDK starters, and `shenyu-registry-core` no longer supply registry implementations transitively. Declare the provider matching `registerType`, at version `2.7.2`, on the application's runtime classpath:

| Registry | Artifact |
| --- | --- |
| ZooKeeper | `shenyu-registry-zookeeper` |
| etcd | `shenyu-registry-etcd` |
| Nacos | `shenyu-registry-nacos` |
| Eureka | `shenyu-registry-eureka` |
| Kubernetes | `shenyu-registry-kubernetes` |
| Apollo | `shenyu-registry-apollo` |

`shenyu-spring-boot-starter-registry` retains its five-provider compatibility aggregate; Apollo remains explicit. Consul and Polaris require a separately supplied compatible SPI implementation. `shenyu.sdk.register-type=local` needs no registry implementation. See the [release provider guide](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-registry/README.md).

Custom `DiscoveryUpstreamDataSubscriber` implementations must replace `unSubscribe(DiscoverySyncData)` with `unSubscribe(DiscoveryUpstreamKey)` and recompile. `MemorySafeLRUMap` is deprecated but retained; `WindowTinyLFUMap` uses an entry-count bound and is not a drop-in equivalent for memory-pressure eviction. The unused `MemorySafeWindowTinyLFUMap` was removed. Apollo adapters are deprecated for transfer to plugin-store but remain available in this release; follow the [Apollo migration guide](https://github.com/apache/shenyu/blob/v2.7.2/docs/plugin-store-apollo.md).

## External plugin migration

Check the [2.7.2 plugin and provider matrix](./plugin-ownership-migration.md) before upgrading. It lists the required Admin, gateway and client components, release availability and rollback steps. Keep your existing configuration and wait for a compatible release if you depend on an external runtime.

## AI and optional features

* [AI Request Transformer](../plugin-center/ai/ai-request-transformer.md) replays the original body when transformation fails and preserves downstream errors without executing the chain twice.
* [Sensitive Word](../plugin-center/ai/ai-sensitive-word.md) applies `failClosed` when inspection is unavailable and checks decoded JSON string values, including Unicode escapes. A cached dictionary or rule-local words can still supply inspection when a Redis refresh fails.
* [AI Token Limiter](../plugin-center/ai/ai-token-limiter.md) reads protocol-defined output usage fields instead of similarly named fields in generated content or metadata.
* Agent Gateway's default order changes from `198` to `169`. Review overlapping MCP selectors and custom orders. Its plugin configuration accepts only `aggregation`; existing arbitrary fields must be removed before save/import. Tools, remote aggregation, HTTP tools, resources, and structured-content filtering remain opt-in and require their documented authorization and failure handling. See the [release notes](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md).
* Cache request coalescing remains disabled unless `singleFlightEnabled` is enabled. It coordinates only within one gateway instance and preserves cache eligibility and fallback behavior.
* WASM execution deadlines and memory limits remain disabled by default. Review the [limits contract](https://github.com/apache/shenyu/blob/v2.7.2/docs/wasm-execution-limits.md) before enabling them.

## Verify and roll back

Verify Admin login, selector/rule updates reaching every gateway, representative HTTP/RPC routes, stream behavior, registry discovery, and enabled AI plugins. Compare errors, latency, connection-pool saturation, and token usage with the pre-upgrade behavior.

If a check fails, freeze writes and stop all Admin instances. If writes have resumed, capture the current state before restoring. Restoring the backup discards all subsequent writes, including rule edits, password changes and token revocations. Reconcile these changes before reopening access.

* **Before any database change** — if the schema and data still match the backup, revert any deployed components and configuration to their previous versions.
* **After any migration step, including a partial failure** — restore the pre-upgrade schema and data (the original file for persistent H2). Reversing a rename cannot recover deleted rows. Restore the matching Admin, Bootstrap, API clients, configuration and signing key together.

Verify the original columns and data against the pre-migration checks. Restart the matching gateways and Admin, [log in again](#admin-authentication-and-api-clients), then recheck synchronization and routes before allowing writes.
