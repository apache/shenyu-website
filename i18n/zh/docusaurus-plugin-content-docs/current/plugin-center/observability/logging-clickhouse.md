---
title: Logging-ClickHouse 插件
keywords: ["Logging", "ClickHouse", "访问日志"]
description: 配置 loggingClickHouse 插件，将网关访问日志写入 ClickHouse。
---

:::note 2.7.2

`shenyu-spring-boot-starter-plugin-logging-clickhouse` 由 [shenyu-plugin-store](https://github.com/apache/shenyu-plugin-store) 提供。ShenYu 2.7.2 的默认发行包不包含该扩展。请先安装兼容的扩展版本，并将 `shenyu-plugin-store.version` 设置为扩展的版本号。网关版本号不会自动用于此依赖。外部协议示例对应 plugin-store 的指定提交。

:::

## 插件说明

`loggingClickHouse` 将网关访问日志写入 ClickHouse，供后续查询和分析。日志包含请求路径、请求头、响应状态、响应体、上游 IP、响应时间和链路追踪 ID 等信息。字段含义见[日志插件](./logging-plugin)。

## 插件代码

* 核心模块为 `shenyu-plugin-logging-clickhouse`。
* Starter 模块为 `shenyu-spring-boot-starter-plugin-logging-clickhouse`。
* 插件实现类为 `org.apache.shenyu.plugin.logging.clickhouse.LoggingClickHousePlugin`。
* 日志采集客户端为 `org.apache.shenyu.plugin.logging.clickhouse.client.ClickHouseLogCollectClient`。

## 启用插件

在 `shenyu-bootstrap` 模块的 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-logging-clickhouse</artifactId>
    <version>${shenyu-plugin-store.version}</version>
</dependency>
```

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
