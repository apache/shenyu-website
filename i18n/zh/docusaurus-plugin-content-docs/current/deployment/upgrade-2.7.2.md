---
sidebar_position: 2
title: 升级到 2.7.2
keywords: ["upgrade", "2.7.2", "migration"]
description: Apache ShenYu 2.7.2 的数据库、配置和集成迁移说明。
---

本文以已发布的 `v2.7.2` 源码和发行包为依据。替换 Admin 或 Bootstrap 前，请阅读[发布说明](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md)，并将发行版配置与现有部署逐项比较。将原配置、数据库备份与旧版程序一起保留，用于回滚。

## 运行环境与依赖

使用 JDK 17 或更高版本。发行版采用 Spring Boot `3.5.16`、Spring Cloud `2025.0.3` 和 H2 `2.3.232`。自定义网关与扩展应对齐[发行版 POM](https://github.com/apache/shenyu/blob/v2.7.2/pom.xml) 的依赖管理，不要将 ShenYu 2.7.2 与旧示例中的 Spring Boot 2.x 混用。使用 `${shenyu.version}` 的 Maven 示例时，将该属性设为 `2.7.2`。`${project.version}` 示例指的是 ShenYu 源码工程版本；在独立版本号的业务工程中，应将其替换为 `2.7.2`。

发布说明还列出了未解决的依赖安全公告及受影响配置。仅升级版本不能证明所有可选集成都不受影响。

## 数据库迁移与升级顺序

全新安装使用 [v2.7.2 初始化脚本](https://github.com/apache/shenyu/tree/v2.7.2/db/init)。部分脚本会重建表，`CREATE TABLE IF NOT EXISTS` 也无法修改已有表的定义。默认的内存 H2 数据库可直接重建。

已有数据库请先用备份恢复出副本，按以下步骤演练。

1. 确认所有网关已同步最新配置。冻结配置变更，停止**全部 Admin 实例及其他数据库写入方**，再备份表结构和数据，涵盖 `data_permission`、`instance_info`、`mock_request_record` 和 `dashboard_user`。保留配套的 Admin、Bootstrap、API 客户端安装包、配置及签名密钥。记录[迁移前的检查结果](#database-checks)。
2. 保持 Admin 停止，按数据库类型依次执行所需脚本。**每份脚本完整执行一次**，遇错即停。逐步核对执行结果。启动 Admin 前，还需确认最后一步脚本已创建 `registration_fencing_target` 表和 `dashboard_user.token_version` 列。
3. 先让 API 客户端支持读取 `logged`，再切换到新版 Admin。**所有 Bootstrap 实例都要先于 Admin 升级，或与 Admin 同时升级**。即使 REST 接口仍接受请求中的 `loged`，旧网关也无法识别新版 Admin 同步的 `logged`。
4. 配置[签名密钥](./deployment-before.md#admin-signing-key)后启动 Admin。[上线验证](#验证与回滚)通过后再恢复正常写入。

### 根据现有表结构选择脚本

[v2.7.2 发布说明](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md)明确要求执行最后一步脚本，**即使文件名以 `2.7.3-<dialect>.sql` 结尾**。请对照[发行版数据库升级指南](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/upgrade-guide.md)核实迁移记录与实际表结构。

* **2.7.1** — 依次执行第一步和最后一步脚本。更早的数据库先按顺序执行[中间版本迁移](https://github.com/apache/shenyu/tree/v2.7.2/db/upgrade)，升级到 2.7.1。持久化 H2 的前置步骤见下文。
* **仅完成第一步的 2.7.2** — 确认已有 `instance_info.last_heart_beat_time`，且 `selector` 和 `rule` 仍使用 `loged`，只执行最后一步。
* **全新安装或已完成全部迁移的 2.7.2** — 核对表结构，跳过两步脚本。如果迁移记录不明或脚本只执行了一部分，先停下并与备份核对。

| 数据库 | 第一步脚本 | 最后一步脚本 |
| --- | --- | --- |
| MySQL | [2.7.1-upgrade-2.7.2-mysql.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-mysql.sql) | [2.7.2-upgrade-2.7.3-mysql.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-mysql.sql) |
| PostgreSQL | [2.7.1-upgrade-2.7.2-pg.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-pg.sql) | [2.7.2-upgrade-2.7.3-pg.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-pg.sql) |
| Oracle | [2.7.1-upgrade-2.7.2-oracle.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-oracle.sql) | [2.7.2-upgrade-2.7.3-oracle.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-oracle.sql) |
| openGauss | [2.7.1-upgrade-2.7.2-og.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-og.sql) | [2.7.2-upgrade-2.7.3-og.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-og.sql) |
| OceanBase（MySQL 模式） | [2.7.1-upgrade-2.7.2-ob.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.1-upgrade-2.7.2-ob.sql) | [2.7.2-upgrade-2.7.3-ob.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-ob.sql) |
| H2 | [准备导入的数据库](#持久化-h2-数据库) | [2.7.2-upgrade-2.7.3-h2.sql](https://github.com/apache/shenyu/blob/v2.7.2/db/upgrade/2.7.2-upgrade-2.7.3-h2.sql) |

**MySQL** 的 `RENAME COLUMN` 需要 8.0。使用 5.7 时，在脚本副本中将两处重命名分别改成 `ALTER TABLE selector CHANGE COLUMN loged logged <完整列定义>` 和 `rule` 表的对应语句，并审阅修改。用 `SHOW CREATE TABLE` 获取各自的完整定义，保留可空性、默认值和注释。运行脚本前先检查 InnoDB 是否支持完整的实例标识索引键（`utf8mb4` 下最长 1,736 字节）。如果仍受旧版 767 字节限制，启用大索引前缀和 `DYNAMIC` 行格式，或先升级数据库。截断前缀可能将不同实例视为同一实例。

### 持久化 H2 数据库

1. 关闭数据库并备份原文件。使用 H2 `1.4.200` 执行 `SCRIPT TO 'backup.sql'` 导出数据。
2. 以 `MODE=MySQL` 新建独立的 H2 `2.3.232` 数据库，执行 `RUNSCRIPT FROM 'backup.sql' FROM_1X`。详见 [H2 迁移指南](https://www.h2database.com/html/migration-to-v2.html)。保留原文件供旧驱动使用。
3. 对早于 2.7.2 的表结构，若缺少 `instance_info.last_heart_beat_time`，先添加该列，定义为 `BIGINT DEFAULT 0 NOT NULL`。H2 没有第一步脚本。对照[发行版 H2 表结构](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/sql-script/h2/schema.sql)补齐早期变更，包括数据权限唯一约束和 `app_auth_request` 表。
4. 在准备好的新库中执行一次最后一步 H2 脚本，验证通过后再将 Admin 切换到新文件。

### 数据库检查 {#database-checks}

迁移前后各执行一次以下查询。迁移后前两条查询应返回零行。在同一种数据库中对比请求记录总数和请求头最大长度，再与备份核对有代表性的请求头内容。

```sql
SELECT user_id, data_type, data_id, COUNT(*)
FROM data_permission
GROUP BY user_id, data_type, data_id HAVING COUNT(*) > 1;

SELECT namespace_id, instance_ip, instance_port, instance_type, COUNT(*)
FROM instance_info
GROUP BY namespace_id, instance_ip, instance_port, instance_type HAVING COUNT(*) > 1;

SELECT COUNT(*), MAX(LENGTH(header)) FROM mock_request_record;
```

* 第一步脚本为每项授权保留 `id` 最小的行，创建 `idx_data_permission_user_type` 唯一索引，并将已有实例的心跳时间初始化为 `0`。
* 最后一步脚本为每个实例标识保留 `last_heart_beat_time` 最大的完整 `instance_info` 行。若相同，依次取 `date_updated`、`date_created`、`id` 最大的行。对照备份核实保留的 ID。不同命名空间的记录分别保留。
* API 调试的已有请求头从 `VARCHAR(1024)` 迁移到 MySQL、OceanBase、PostgreSQL 和 openGauss 的 `TEXT`，或 Oracle 和 H2 的 `CLOB`。Oracle 先把 `VARCHAR2` 值复制到新 CLOB 列，再替换旧列。MySQL 和 OceanBase 的自定义写入方必须提供 `header`，且不能超过 `TEXT` 的 65,535 字节上限。

按数据库类型查询系统目录。`selector` 和 `rule` 都应有 `logged`，不再有 `loged`，请求头类型应与上文一致。确认 `uk_instance_info_identity` 按第二条查询中 `GROUP BY` 的顺序对四个完整列强制唯一，未截断前缀。

**MySQL 和 OceanBase（MySQL 模式）** — 四行索引记录均应显示 `Non_unique = 0` 且 `Sub_part = NULL`。

```sql
SHOW COLUMNS FROM selector LIKE 'log%';
SHOW COLUMNS FROM rule LIKE 'log%';
SHOW COLUMNS FROM mock_request_record LIKE 'header';
SHOW INDEX FROM instance_info WHERE Key_name = 'uk_instance_info_identity';
```

**PostgreSQL 和 openGauss** — 检查 `indexdef` 中是否有 `CREATE UNIQUE INDEX`。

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

**H2** — 在默认的 `PUBLIC` 模式下运行上面的 `information_schema.columns` 查询。H2 将 CLOB 显示为 `CHARACTER LARGE OBJECT`。新建数据库的唯一约束索引名可能带后缀。

```sql
SELECT index_name, column_name, ordinal_position
FROM information_schema.index_columns
WHERE LOWER(table_schema) = 'public' AND LOWER(table_name) = 'instance_info'
  AND is_unique
ORDER BY index_name, ordinal_position;
```

**Oracle** — 以表所有者身份连接，四行索引记录都应显示 `UNIQUE`。

```sql
SELECT table_name, column_name, data_type FROM user_tab_columns
WHERE (table_name IN ('SELECTOR', 'RULE') AND column_name IN ('LOGED', 'LOGGED'))
   OR (table_name = 'MOCK_REQUEST_RECORD' AND column_name = 'HEADER');

SELECT i.uniqueness, c.column_name, c.column_position
FROM user_indexes i JOIN user_ind_columns c ON c.index_name = i.index_name
WHERE i.table_name = 'INSTANCE_INFO' AND i.index_name = 'UK_INSTANCE_INFO_IDENTITY'
ORDER BY c.column_position;
```

## Admin 认证与 API 客户端

显式配置 `shenyu.jwt.secret-key`，或提供环境变量 `SHENYU_JWT_SECRETKEY`。密钥为空或使用旧版公开密钥、默认密钥时，Admin 会拒绝启动。所有 Admin 实例必须使用同一个签名密钥。升级和回滚都会使已有登录会话失效，需要重新登录。详见 [Admin 配置](../user-guide/property-config/admin-property-config.md#shenyujwt-配置)。

使用本地账号成功登录后，Admin 会[将旧的 SHA-512 密码哈希升级为 bcrypt](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/java/org/apache/shenyu/admin/service/impl/DashboardUserServiceImpl.java#L477-L488)。2.7.1 Admin 仍使用旧格式。恢复旧版 Admin 时需一并恢复账号数据。

`selector`、`rule` 数据库列、Admin REST DTO/VO 和网关侧 `RuleData` 均使用 `logged`，替代原来的 `loged`。兼容期内 Admin 仍通过别名接受旧 REST 请求字段，但响应只返回 `logged`；读取响应字段的客户端需要同步修改。已存储的限流规则 handle JSON 仍支持旧拼写。Admin 禁用 Shiro RememberMe；自定义安全管理器应保留该行为，除非已单独迁移到修复后的实现。

## 网关配置与路由

* HTTP keep-alive 默认改为 `true`，连接池默认改为 `FIXED`，获取连接的超时为 `3000` ms。按部署容量配置 `pool.maxConnections`，并将 `pool.maxIdleTime` 设得低于上游空闲连接超时。需要恢复对应旧行为时，可分别使用 `keepAlive: false` 和 `pool.type: ELASTIC`。
* `responseTimeout` 默认 `3000` ms，限制响应读取之间的间隔，也作用于收到响应头之后。检查 SSE、长轮询和 Token 流。非正值仅关闭这一超时；单独配置的读取、空闲、路由、重试及调用方超时仍然有效。
* 同时核对单次请求超时与整个重试序列的预算。`current` 策略超出总预算时返回 HTTP 504，耗尽重试次数时返回 HTTP 408。各策略的预算公式见发布说明。
* 匹配缓存使用 `selectorMatchCache.cache` 和 `ruleMatchCache.cache`。移除旧的 `trie` 配置，并核对[网关配置](../user-guide/property-config/gateway-property-config.md)中的纯路径条件限制与 TTL 陈旧窗口。
* 无效的 CORS `origin-regex` 正则表达式现在会导致网关启动失败，部署前需完成验证。
* Divide 的 `headerMaxSize` 统计字段名、字段值、行格式和结束 CRLF。检查接近旧限制边界的请求。
* `leastActive` 现在统计活动 WebSocket 会话和 Apache Dubbo 灰度路由调用。Divide 之外的 `shortestResponse`，以及 gRPC、TCP、Java SDK 路径，仍按发布说明中的回退规则工作。
* 修改 MCP Server 选择器的消息端点会重建 SSE 传输，已有客户端需要重新连接并初始化。

## 注册中心依赖与扩展 API

SDK 库、SDK Starter 和 `shenyu-registry-core` 不再传递引入注册中心实现。需要在应用运行时依赖中显式声明与 `registerType` 对应的提供者，并使用 `2.7.2` 版本：

| 注册中心 | Artifact |
| --- | --- |
| ZooKeeper | `shenyu-registry-zookeeper` |
| etcd | `shenyu-registry-etcd` |
| Nacos | `shenyu-registry-nacos` |
| Eureka | `shenyu-registry-eureka` |
| Kubernetes | `shenyu-registry-kubernetes` |
| Apollo | `shenyu-registry-apollo` |

`shenyu-spring-boot-starter-registry` 保留原有五种提供者的兼容聚合，Apollo 仍需显式引入。Consul 和 Polaris 需要单独提供兼容的 SPI 实现。`shenyu.sdk.register-type=local` 不需要注册中心实现。详见[发行版提供者指南](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-registry/README.md)。

自定义 `DiscoveryUpstreamDataSubscriber` 实现必须将 `unSubscribe(DiscoverySyncData)` 改为 `unSubscribe(DiscoveryUpstreamKey)` 并重新编译。`MemorySafeLRUMap` 已弃用但仍保留；`WindowTinyLFUMap` 按条目数量限制容量，不能直接等价替代内存压力淘汰。未使用的 `MemorySafeWindowTinyLFUMap` 已移除。Apollo 适配器已声明弃用并计划转移到 plugin-store，但本版本仍提供，详见 [Apollo 迁移指南](https://github.com/apache/shenyu/blob/v2.7.2/docs/plugin-store-apollo.md)。

## 外部插件迁移

升级前请核对 [2.7.2 插件与注册中心对照表](./plugin-ownership-migration.md)，确认 Admin、网关和客户端各自需要的组件、发布情况及回滚步骤。依赖外置组件的部署请保留现有配置，待兼容版本发布后再迁移。

## AI 与可选功能

* [AI 请求转换](../plugin-center/ai/ai-request-transformer.md)在转换失败时重放原始请求体，并保留下游错误，不会重复执行插件链。
* [敏感词插件](../plugin-center/ai/ai-sensitive-word.md)在无法执行检查时遵循 `failClosed`，并检查解码后的 JSON 字符串，包括 Unicode 转义。Redis 刷新失败时，已有词库缓存或规则内词表仍可用于检查。
* [AI Token 限流](../plugin-center/ai/ai-token-limiter.md)只读取协议约定的输出用量字段，不会把生成内容或元数据中的同名字段计入用量。
* Agent Gateway 默认顺序从 `198` 改为 `169`。检查重叠的 MCP 选择器和自定义顺序。其插件配置只接受 `aggregation`，已有任意字段需在保存或导入前移除。工具、远端聚合、HTTP 工具、资源及结构化内容过滤均需显式启用，并满足各自的授权与失败处理要求，详见[发布说明](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md)。
* 缓存请求合并仅在启用 `singleFlightEnabled` 后生效，默认关闭。协调范围仅限单个网关实例，并保留原有缓存资格与失败回退行为。
* WASM 执行期限和内存限制默认关闭。启用前请阅读[限制约定](https://github.com/apache/shenyu/blob/v2.7.2/docs/wasm-execution-limits.md)。

## 验证与回滚

验证 Admin 登录、选择器和规则更新是否同步到每个网关、代表性 HTTP/RPC 路由、流式响应、注册发现以及已启用的 AI 插件。将错误、延迟、连接池饱和情况和 Token 用量与升级前进行比较。

验证失败时，冻结写入并停止全部 Admin 实例。如果已经恢复过写入，请先保存当前状态。恢复备份会丢失备份后的所有写入，包括规则编辑、密码修改和令牌撤销。重新开放访问前，核对并处理这些变更。

* **数据库尚未变更** — 若表结构和数据仍与备份一致，将已替换的组件和配置恢复到原版本。
* **已执行迁移，包括中途失败** — 恢复升级前的表结构和数据（持久化 H2 使用原文件）。改回列名无法找回已删除的行。同时恢复配套的 Admin、Bootstrap、API 客户端、配置和签名密钥。

对照迁移前的检查结果核实原列名和数据。启动配套的网关和 Admin，[重新登录](#admin-认证与-api-客户端)，复查配置同步和路由，再开放写入。
