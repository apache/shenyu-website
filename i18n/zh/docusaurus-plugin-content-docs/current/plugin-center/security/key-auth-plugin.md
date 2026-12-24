---
title: KeyAuth插件
keywords: ["KeyAuth", "authentication"]
description: KeyAuth插件
---

# 1. 概述

## 1.1 插件名称

* `keyAuth` 插件

## 1.2 适用场景

* 需要在网关进行轻量级的基于 key 的认证。

## 1.3 插件功能

`keyAuth` 插件会从 HTTP 请求头或查询参数中校验配置的 key。如果请求携带的 key 与规则配置不匹配，ShenYu 会返回认证错误并停止代理该请求。

## 1.4 插件代码

* 核心模块：`shenyu-plugin-key-auth`
* 启动器模块：`shenyu-spring-boot-starter-plugin-key-auth`
* 核心类：`org.apache.shenyu.plugin.key.auth.KeyAuthPlugin`

# 2. 如何使用插件

## 2.1 导入依赖

在 `shenyu-bootstrap` 模块中添加以下依赖：

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-key-auth</artifactId>
    <version>${project.version}</version>
</dependency>
```

## 2.2 启用插件

在 `shenyu-admin` --> BasicConfig --> Plugin 中启用 `keyAuth`。

## 2.3 规则配置

选择器和规则的配置请参考选择器和规则管理文档。

规则处理字段：

| 字段 | 是否必填 | 描述 |
| :---- | :------- | :---------- |
| `keyName` | 是 | 用于携带 key 的请求头名称或查询参数名称。 |
| `key` | 是 | 期望的 key 值。 |

规则处理示例：

```json
{
  "keyName": "apiKey",
  "key": "test-key"
}
```

## 2.4 请求示例

通过请求头传递 key：

```bash
curl --location 'http://localhost:9195/http/order/findById?id=1' \
  --header 'apiKey: test-key'
```

或者通过查询参数传递 key：

```bash
curl --location 'http://localhost:9195/http/order/findById?id=1&apiKey=test-key'
```

# 3. 如何禁用插件

在 `shenyu-admin` --> BasicConfig --> Plugin 中禁用 `keyAuth`。
