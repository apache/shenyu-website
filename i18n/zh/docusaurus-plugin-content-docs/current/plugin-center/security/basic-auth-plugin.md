---
title: BasicAuth 插件
keywords: ["BasicAuth", "HTTP 基本认证"]
description: 使用 basicAuth 插件在网关校验客户端提交的用户名和密码。
---

## 插件说明

`basicAuth` 用于在网关执行 HTTP 基本认证。插件从请求头 `Authorization` 读取凭据。若请求中没有该请求头，插件会尝试读取 URI 中的用户信息。网关根据匹配到的规则校验凭据。认证失败时，网关直接返回认证错误，请求不会到达上游服务。

## 插件代码

* 核心模块为 `shenyu-plugin-basic-auth`。
* Starter 模块为 `shenyu-spring-boot-starter-plugin-basic-auth`。
* 实现类为 `org.apache.shenyu.plugin.basic.auth.BasicAuthPlugin`。

## 启用插件

在 `shenyu-bootstrap` 模块的 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-basic-auth</artifactId>
    <version>${project.version}</version>
</dependency>
```

在 ShenYu Admin 的“基础配置 → 插件管理”中启用 `basicAuth`。

## 配置规则

按照[选择器和规则管理](../../user-guide/admin-usage/selector-and-rule)配置需要认证的请求。在规则的“处理”区域中，将 `authorization` 设置为 `用户名:密码` 格式的字符串。

```json
{
  "authorization": "test:test123"
}
```

## 请求示例

客户端把 `test:test123` 按 Base64 编码后得到 `dGVzdDp0ZXN0MTIz`。在编码结果前加上 `Basic` 和一个空格，再作为 `Authorization` 请求头发送。

```bash
curl --location 'http://localhost:9195/http/order/findById?id=1' \
  --header 'Authorization: Basic dGVzdDp0ZXN0MTIz'
```

示例中的凭据与规则配置一致。Base64 编码不能保护凭据，请在实际部署中使用 HTTPS。

## 停用插件

在 ShenYu Admin 的“基础配置 → 插件管理”中停用 `basicAuth`。
