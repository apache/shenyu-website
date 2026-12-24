---
title: BasicAuth插件
keywords: ["BasicAuth", "authentication"]
description: BasicAuth插件
---

# 1. 概述

## 1.1 插件名称

* `basicAuth` 插件

## 1.2 适用场景

* 需要在网关进行 HTTP Basic 认证。

## 1.3 插件功能

`basicAuth` 插件从 HTTP `Authorization` 请求头或 URI 用户信息中读取凭证，然后根据匹配规则中的配置校验这些凭证。如果认证失败，ShenYu 会返回认证错误，且不会将请求代理到上游服务。

## 1.4 插件代码

* 核心模块：`shenyu-plugin-basic-auth`
* 启动器模块：`shenyu-spring-boot-starter-plugin-basic-auth`
* 核心类：`org.apache.shenyu.plugin.basic.auth.BasicAuthPlugin`

# 2. 如何使用插件

## 2.1 导入依赖

在 `shenyu-bootstrap` 模块中添加以下依赖：

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-basic-auth</artifactId>
    <version>${project.version}</version>
</dependency>
```

## 2.2 启用插件

在 `shenyu-admin` --> BasicConfig --> Plugin 中启用 `basicAuth`。

## 2.3 规则配置

选择器和规则的配置请参考选择器和规则管理文档。

默认的规则处理配置使用 `authorization` 字段：

```json
{
  "authorization": "test:test123"
}
```

该值即期望的 `username:password` 组合。客户端可以通过标准的 Basic 认证请求头传递该值。

## 2.4 请求示例

```bash
curl --location 'http://localhost:9195/http/order/findById?id=1' \
  --header 'Authorization: Basic dGVzdDp0ZXN0MTIz'
```

`Basic dGVzdDp0ZXN0MTIz` 解码后的值为 `test:test123`，与上面示例规则中的配置一致。

# 3. 如何禁用插件

在 `shenyu-admin` --> BasicConfig --> Plugin 中禁用 `basicAuth`。
