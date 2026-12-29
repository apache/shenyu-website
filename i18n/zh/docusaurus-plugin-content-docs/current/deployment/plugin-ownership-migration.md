---
title: 2.7.2 插件归属与迁移
description: 了解 ShenYu 2.7.2 随包提供的插件、同步组件和注册中心实现，以及替换和回滚步骤。
---

## 选择配套版本

使用 [2.7.2 发行包](https://downloads.apache.org/shenyu/2.7.2/) 时，**主仓库**模块的 Maven groupId 为 `org.apache.shenyu`，版本为 `2.7.2`。下表的“随包提供”表示对应发行包中含有该 JAR。默认同步方式为 WebSocket。

**外置**表示源码由 plugin-store 维护，2.7.2 发行包中没有对应运行时。下表的外置组件尚未查到明确支持 2.7.2 的 [plugin-store 正式版本](https://github.com/apache/shenyu-plugin-store/releases)。[扩展仓库的构建文件](https://github.com/apache/shenyu-plugin-store/blob/42f547e3824dab68d8e75d916cd6dabbb522de88/pom.xml)使用快照版本。[Maven Central](https://repo.maven.apache.org/maven2/org/apache/shenyu/) 中同名的旧组件（如 2.7.1 的 Casdoor Starter）来自早期主仓库构建。

新部署可优先选择随包提供的组件。已有部署如果依赖外置组件，请保留当前可用的版本组合，等兼容的扩展正式发布后再迁移。升级前核对扩展支持的网关版本和各组件已发布的 POM，单独指定扩展版本，避免沿用应用或网关版本。

## 数据同步与注册中心

| 集成 | 2.7.2 归属及分发方式 | 各端组件 |
| --- | --- | --- |
| [WebSocket、HTTP 长轮询、ZooKeeper、Nacos、etcd](../user-guide/property-config/use-data-sync.md) | 主仓库，Admin 与 Bootstrap 随包提供 | Admin 内置 WebSocket 和 HTTP 支持，另含 `shenyu-admin-listener-` 加 `zookeeper`、`nacos`、`etcd` 后缀的模块。Bootstrap 包含 `shenyu-spring-boot-starter-sync-data-` 加 `websocket`、`http`、`zookeeper`、`nacos`、`etcd`、`file`（本地文件）后缀的模块。 |
| [注册中心实现](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-registry/README.md) | 主仓库，Admin 随包提供，Bootstrap 按需安装 | `shenyu-spring-boot-starter-registry` 引入 `shenyu-registry-` 加 `zookeeper`、`etcd`、`nacos`、`eureka`、`kubernetes` 后缀的五种实现。 |
| [Apollo](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md) | 主仓库，已弃用，两端按需安装 | Admin 用 `shenyu-admin-listener-apollo`，网关用 `shenyu-spring-boot-starter-sync-data-apollo` 及其依赖 `shenyu-sync-data-apollo`，注册中心用 `shenyu-registry-apollo`。 |
| [Consul](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/shenyu-extension/shenyu-extension-consul) | 外置 | Admin 用 `shenyu-admin-listener-consul`，网关用 `shenyu-spring-boot-starter-sync-data-consul` 及其依赖 `shenyu-sync-data-consul`，注册中心用 `shenyu-registry-consul`。 |
| [Polaris](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/shenyu-extension/shenyu-extension-polaris) | 外置 | Admin 用 `shenyu-admin-listener-polaris`，网关用 `shenyu-spring-boot-starter-sync-data-polaris` 及其依赖 `shenyu-sync-data-polaris`，注册中心用 `shenyu-registry-polaris`。 |

[开发分支](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/RELEASE-NOTES.md)已移除 [#7599](https://github.com/apache/shenyu/issues/7599) 跟踪的四个 Apollo 模块。[etcd 的迁移](https://github.com/apache/shenyu/issues/7597)仍在进行中。使用 2.7.2 时，两者均选用主仓库发布的版本。

## 网关插件与客户端

[Bootstrap POM](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-bootstrap/pom.xml) 列出了随包提供的 Starter。各外置插件的运行时依赖见 [plugin-store 的 Starter 模块](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/shenyu-spring-boot-starter-plugin)。后续迁移进度见 [#7306](https://github.com/apache/shenyu/issues/7306)。

| 集成 | 网关 Starter | 2.7.2 归属及分发方式 |
| --- | --- | --- |
| [Hystrix](../plugin-center/fault-tolerance/hystrix-plugin.md) | `shenyu-spring-boot-starter-plugin-hystrix` | 外置，已弃用。新部署建议使用 Resilience4j。 |
| [Casdoor](../plugin-center/security/casdoor.md) | `shenyu-spring-boot-starter-plugin-casdoor` | 外置。见 [#7299](https://github.com/apache/shenyu/issues/7299)。 |
| [SOFA](../plugin-center/proxy/sofa-plugin.md) | `shenyu-spring-boot-starter-plugin-sofa` | 网关插件外置。主仓库发布客户端 `shenyu-spring-boot-starter-client-sofa:2.7.2`。 |
| [Tars](../plugin-center/proxy/tars-plugin.md) | `shenyu-spring-boot-starter-plugin-tars` | 网关插件外置。主仓库发布客户端 `shenyu-spring-boot-starter-client-tars:2.7.2`。见 [#7296](https://github.com/apache/shenyu/issues/7296)。 |
| [Motan](../plugin-center/proxy/motan-plugin.md) | `shenyu-spring-boot-starter-plugin-motan` | 网关插件外置。自动注册还需安装 plugin-store 的两个模块，服务端用 `shenyu-spring-boot-starter-client-motan`，Admin 用 `shenyu-admin-register-motan`。 |
| Console、Kafka、RocketMQ、Elasticsearch | `shenyu-spring-boot-starter-plugin-logging-` 加 `console`、`kafka`、`rocketmq` 或 `elasticsearch` | 主仓库，Bootstrap 随包提供。 |
| 阿里云 SLS、ClickHouse、华为云 LTS、Pulsar、RabbitMQ、腾讯云 CLS | `shenyu-spring-boot-starter-plugin-logging-` 加 `aliyun-sls`、`clickhouse`、`huawei-lts`、`pulsar`、`rabbitmq` 或 `tencent-cls` | 外置。 |

## 安装或替换组件

1. 备份 Admin 数据库、配置和程序，记录现有的同步方式及注册中心配置。升级主程序时，先按 [2.7.2 升级指南](./upgrade-2.7.2.md)完成数据库变更。
2. 按实际用途选择组件。同步数据时，在 Admin 安装监听器，在各网关安装同步 Starter，两端选择同一同步方式并停用旧通道。接入 RPC 时，在 Bootstrap 引入网关 Starter，在服务端引入客户端 Starter，并按相应的 POM 补齐协议依赖。
3. [注册网关实例](../user-guide/property-config/register-center-instance.md)时引入注册中心 Starter，五种实现以外的注册中心需要额外添加对应模块。SDK、Feign 和直接使用 `shenyu-registry-core` 的应用需要显式引入与 `registerType` 对应的实现。直接调用工厂还需引入 `shenyu-registry-core`。SDK 的 `local` 模式无需注册中心实现。
4. 自定义应用添加依赖后重新构建。使用二进制发行包时，将新增的 JAR 和缺少的运行时依赖放入对应应用的 `ext-lib/`。检查 `mvn dependency:tree`、`lib/` 和 `ext-lib/`，重启前移除被替换的 Starter 和实现，避免重复注册相同的 Bean 或 SPI 键。
5. 复用 Admin 已有的插件记录、名称、选择器、规则和元数据。缺少插件记录时，查看对应扩展版本的[数据库说明](https://github.com/apache/shenyu-plugin-store/tree/42f547e3824dab68d8e75d916cd6dabbb522de88/db/plugins)。如果提供了相应数据库的安装脚本，先执行 `preflight.sql`，处理冲突后再执行 `install.sql`。Consul 和 Polaris 无需初始化插件记录。
6. 依次启动 Admin、网关和客户端。在 Admin 启用插件，验证规则变更能同步到网关、服务发现能找到预期实例、请求能到达目标服务。

## 移除与回滚

停用受影响的插件并排空流量。先将同步和注册中心切回原有配置，再移除对应依赖。暂停写入，移除各端新增的 JAR 或 Maven 依赖，一起恢复原有的程序和配置。回退数据库结构时，恢复配套的数据库备份。保留 Consul KV、Apollo 键、Polaris 命名空间与文件组以及 Admin 配置。按原顺序重启并重复上述检查。
