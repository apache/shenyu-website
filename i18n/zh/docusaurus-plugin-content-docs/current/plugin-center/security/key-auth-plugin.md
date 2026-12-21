---
title: KeyAuth 插件
keywords: ["KeyAuth", "密钥认证"]
description: 使用 keyAuth 插件校验客户端通过请求头或查询参数传入的密钥。
---

## 插件说明

`keyAuth` 用于在网关校验客户端提交的密钥。插件从 HTTP 请求头或 URL 查询参数中读取密钥，并与匹配到的规则进行比对。密钥不匹配时，网关直接返回认证错误，请求不会到达上游服务。

## 插件代码

* 核心模块为 `shenyu-plugin-key-auth`。
* Starter 模块为 `shenyu-spring-boot-starter-plugin-key-auth`。
* 实现类为 `org.apache.shenyu.plugin.key.auth.KeyAuthPlugin`。

## 启用插件

在 `shenyu-bootstrap` 模块的 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-key-auth</artifactId>
    <version>${project.version}</version>
</dependency>
```

在 ShenYu Admin 的“基础配置 → 插件管理”中启用 `keyAuth`。

## 配置规则

按照[选择器和规则管理](../../user-guide/admin-usage/selector-and-rule)配置需要认证的请求。在规则的“处理”区域中填写以下字段。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `keyName` | 是 | 携带密钥的请求头名称或查询参数名称。 |
| `key` | 是 | 网关用于比对的密钥值。 |

以下规则要求客户端在名为 `apiKey` 的字段中传入 `test-key`。

```json
{
  "keyName": "apiKey",
  "key": "test-key"
}
```

## 请求示例

### 使用请求头

```bash
curl --location 'http://localhost:9195/http/order/findById?id=1' \
  --header 'apiKey: test-key'
```

### 使用查询参数

```bash
curl --location 'http://localhost:9195/http/order/findById?id=1&apiKey=test-key'
```

查询参数可能出现在访问日志中。实际使用时建议通过 HTTPS 请求头传递密钥。

## 停用插件

在 ShenYu Admin 的“基础配置 → 插件管理”中停用 `keyAuth`。
