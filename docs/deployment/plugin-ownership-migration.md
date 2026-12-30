---
title: Plugin ownership and migration in 2.7.2
description: Check which plugins, sync adapters and registry providers ship with ShenYu 2.7.2 and how to replace or roll them back.
---

## Choose a release pair

Use `org.apache.shenyu` as the Maven group and `2.7.2` for **core** modules paired with the [2.7.2 distributions](https://downloads.apache.org/shenyu/2.7.2/). Bundled means the JAR is present in the indicated archive. WebSocket is the default sync channel.

**External** means the source lives in plugin-store and the 2.7.2 archives omit the runtime. No [plugin-store release](https://github.com/apache/shenyu-plugin-store/releases) has a verified pairing with 2.7.2 for the external rows below. The [store build](https://github.com/apache/shenyu-plugin-store/blob/42f547e3824dab68d8e75d916cd6dabbb522de88/pom.xml) uses snapshots. Older [Maven Central](https://repo.maven.apache.org/maven2/org/apache/shenyu/) artifacts with the same names, such as the 2.7.1 Casdoor starter, belong to earlier core builds.

For a new deployment, choose a bundled option where possible. If you depend on an external runtime, keep the last working deployment until the store publishes a compatible release. Check its supported gateway versions and each artifact's published POM before upgrading. Pin that extension version separately from the application and gateway versions.

## Sync and registration

| Integration | Ownership and availability in 2.7.2 | Components by role |
| --- | --- | --- |
| [WebSocket, HTTP long polling, ZooKeeper, Nacos, etcd](../user-guide/property-config/use-data-sync.md) | Core, bundled in Admin and Bootstrap | Admin has built-in WebSocket and HTTP support plus `shenyu-admin-listener-` modules for `zookeeper`, `nacos` and `etcd`. Bootstrap includes `shenyu-spring-boot-starter-sync-data-` with suffixes `websocket`, `http`, `zookeeper`, `nacos`, `etcd` and `file` (local files). |
| [Registry providers](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-registry/README.md) | Core, bundled in Admin and opt-in for Bootstrap | `shenyu-spring-boot-starter-registry` brings `shenyu-registry-` providers for `zookeeper`, `etcd`, `nacos`, `eureka` and `kubernetes`. |
| [Apollo](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md) | Core, deprecated and opt-in on both sides | Admin `shenyu-admin-listener-apollo`, gateway `shenyu-spring-boot-starter-sync-data-apollo` with `shenyu-sync-data-apollo`, registry `shenyu-registry-apollo`. |
| [Consul](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/shenyu-extension/shenyu-extension-consul) | External | Admin `shenyu-admin-listener-consul`, gateway `shenyu-spring-boot-starter-sync-data-consul` with `shenyu-sync-data-consul`, registry `shenyu-registry-consul`. |
| [Polaris](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/shenyu-extension/shenyu-extension-polaris) | External | Admin `shenyu-admin-listener-polaris`, gateway `shenyu-spring-boot-starter-sync-data-polaris` with `shenyu-sync-data-polaris`, registry `shenyu-registry-polaris`. |

The [development build](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/RELEASE-NOTES.md) has removed the four Apollo modules tracked in [#7599](https://github.com/apache/shenyu/issues/7599). The [etcd migration](https://github.com/apache/shenyu/issues/7597) is still in progress. Use the core versions of both integrations on 2.7.2.

## Gateway plugins and clients

The [Bootstrap POM](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-bootstrap/pom.xml) lists bundled starters. The [store starter modules](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/shenyu-spring-boot-starter-plugin) show the runtime dependencies for each external plugin. Follow the [migration tracker](https://github.com/apache/shenyu/issues/7306) for later moves.

| Integration | Gateway starter | Ownership and availability in 2.7.2 |
| --- | --- | --- |
| [Hystrix](../plugin-center/fault-tolerance/hystrix-plugin.md) | `shenyu-spring-boot-starter-plugin-hystrix` | External, deprecated. Use Resilience4j for new deployments. |
| [Casdoor](../plugin-center/security/casdoor.md) | `shenyu-spring-boot-starter-plugin-casdoor` | External. See [#7299](https://github.com/apache/shenyu/issues/7299). |
| [SOFA](../plugin-center/proxy/sofa-plugin.md) | `shenyu-spring-boot-starter-plugin-sofa` | External gateway. Core client `shenyu-spring-boot-starter-client-sofa:2.7.2`. |
| [Tars](../plugin-center/proxy/tars-plugin.md) | `shenyu-spring-boot-starter-plugin-tars` | External gateway. Core client `shenyu-spring-boot-starter-client-tars:2.7.2`. See [#7296](https://github.com/apache/shenyu/issues/7296). |
| [Motan](../plugin-center/proxy/motan-plugin.md) | `shenyu-spring-boot-starter-plugin-motan` | External gateway. Automatic registration also requires the store's `shenyu-spring-boot-starter-client-motan` in the service and `shenyu-admin-register-motan` in Admin. |
| Console, Kafka, RocketMQ, Elasticsearch | `shenyu-spring-boot-starter-plugin-logging-` plus `console`, `kafka`, `rocketmq` or `elasticsearch` | Core, bundled in Bootstrap. |
| Aliyun SLS, ClickHouse, Huawei LTS, Pulsar, RabbitMQ, Tencent CLS | `shenyu-spring-boot-starter-plugin-logging-` plus `aliyun-sls`, `clickhouse`, `huawei-lts`, `pulsar`, `rabbitmq` or `tencent-cls` | External. |

## Install or replace an integration

1. Back up the Admin database, configuration and binaries. Record the current sync channel and registry settings. For a core upgrade, apply the [2.7.2 schema changes](./upgrade-2.7.2.md) first.
2. Select only the roles you use. For sync, install the listener in Admin and the sync starter in each gateway. Set the same channel on both ends and disable the previous channel. For RPC, add the gateway starter to Bootstrap and the client starter to the service. Include the protocol libraries required by the selected starter POM.
3. For [gateway registration](../user-guide/property-config/register-center-instance.md), add the registry starter and any provider outside its five-provider set. SDK, Feign and direct `shenyu-registry-core` consumers must declare the provider matching `registerType` explicitly. Direct factory users also need `shenyu-registry-core`. SDK `local` mode needs no provider.
4. Rebuild custom applications with those dependencies. For the binary archives, put additional JARs and their missing runtime dependencies in each application's `ext-lib/`. Check `mvn dependency:tree`, `lib/` and `ext-lib/` for duplicates. Remove superseded starters and implementations before restart. Two copies can register the same bean or SPI key.
5. Reuse existing Admin plugin rows, names, selectors, rules and metadata. For a missing plugin, check the matching release's [database instructions](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/db/plugins). Where supplied, run your dialect's `preflight.sql`, resolve any conflicts and then run `install.sql`. Consul and Polaris require no plugin seed rows.
6. Start Admin, then the gateways and clients. Enable the plugin in Admin. Check that a rule change reaches the gateway, the expected instances appear in discovery and a request reaches the correct service.

## Remove or roll back

Disable the affected plugin and drain its traffic. Switch sync and registry users back to the previous channel and provider before removing their dependencies. Stop writes, remove the added JARs or Maven dependencies from each role and restore the previous binaries and settings together. Restore the matching database backup if you reverted a schema upgrade. Preserve Consul KV entries, Apollo keys, the Polaris namespace and file group, and Admin configuration. Restart in the same order and repeat the checks above.
