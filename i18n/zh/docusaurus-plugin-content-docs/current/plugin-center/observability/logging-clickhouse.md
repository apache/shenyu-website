---
title: Logging-ClickHouse 插件
keywords: ["Logging", "ClickHouse", "访问日志"]
description: 配置 loggingClickHouse 插件，将网关访问日志写入 ClickHouse。
---

:::note 2.7.2

2.7.2 的 Bootstrap 发行包未包含 plugin-store 的网关组件 `shenyu-spring-boot-starter-plugin-logging-clickhouse`。使用以下配置前，请先核对[版本和安装步骤](../../deployment/plugin-ownership-migration.md)。

:::

## 插件说明

`loggingClickHouse` 将网关访问日志写入 ClickHouse，供后续查询和分析。日志包含请求路径、请求头、响应状态、响应体、上游 IP、响应时间和链路追踪 ID 等信息。字段含义见[日志插件](./logging-plugin)。

## 插件代码

* 核心模块为 `shenyu-plugin-logging-clickhouse`。
* Starter 模块为 `shenyu-spring-boot-starter-plugin-logging-clickhouse`。
* 插件实现类为 `org.apache.shenyu.plugin.logging.clickhouse.LoggingClickHousePlugin`。
* 日志采集客户端为 `org.apache.shenyu.plugin.logging.clickhouse.client.ClickHouseLogCollectClient`。

## 启用插件

有兼容的扩展正式版后，在网关 POM 中引入 `org.apache.shenyu:shenyu-spring-boot-starter-plugin-logging-clickhouse`，版本号使用该扩展的发布版本。

在 ShenYu Admin 的“基础配置 → 插件管理”中找到 `loggingClickHouse`，填写 ClickHouse 连接信息并启用插件。

## 插件配置

| 配置项 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `host` | String | 是 | ClickHouse 主机地址。 |
| `port` | String | 是 | ClickHouse HTTP 端口，通常为 `8123`。 |
| `username` | String | 否 | 连接 ClickHouse 的用户名。 |
| `password` | String | 否 | 连接 ClickHouse 的密码。 |
| `database` | String | 是 | 存放访问日志的数据库。 |
| `clusterName` | String | 否 | ClickHouse 集群名称。 |
| `engine` | String | 否 | 日志表使用的表引擎。 |
| `ttl` | String | 否 | 控制日志保留时间的 TTL 表达式。 |

以下示例将访问日志写入本机 ClickHouse 的 `shenyu-gateway` 数据库。

```json
{
  "host": "127.0.0.1",
  "port": "8123",
  "database": "shenyu-gateway",
  "username": "",
  "password": ""
}
```

## 设置采集范围

通过[选择器和规则](../../user-guide/admin-usage/selector-and-rule)指定要采集的请求。如果只需要记录部分流量，可以按请求路径等条件缩小匹配范围。

## 停用插件

在 ShenYu Admin 的“基础配置 → 插件管理”中停用 `loggingClickHouse`。
