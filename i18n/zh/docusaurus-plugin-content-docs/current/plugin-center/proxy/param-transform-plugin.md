---
title: ParamTransform 插件
keywords: ["paramTransform", "RPC", "参数转换"]
description: 将 HTTP 请求中的 JSON、表单或查询参数转换为 RPC 代理插件使用的参数。
---

## 插件说明

客户端通过 HTTP 调用 RPC 服务时，`paramTransform` 会解析请求中的参数，将结果写入当前请求的上下文（`ServerWebExchange`），供后续的 RPC 代理插件读取。

插件支持 JSON 请求体、`application/x-www-form-urlencoded` 表单和 URL 查询参数。它只处理 `dubbo`、`grpc`、`sofa` 和 `tars` 类型的 RPC 请求。

## 插件代码

* 核心模块为 `shenyu-plugin-transform`。
* Starter 模块为 `shenyu-spring-boot-starter-plugin-transform`。
* 实现类为 `org.apache.shenyu.plugin.transform.RpcParamTransformPlugin`。

## 启用插件

在 `shenyu-bootstrap` 模块的 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-transform</artifactId>
    <version>${project.version}</version>
</dependency>
```

在 ShenYu Admin 的“基础配置 → 插件管理”中启用 `paramTransform`。选择器和规则的配置方法请参考[选择器和规则管理](../../user-guide/admin-usage/selector-and-rule)。

默认情况下，`paramTransform` 在 Dubbo、gRPC、Sofa 和 Tars 代理插件之前执行。如果调整了插件顺序，请确保参数转换仍然先于目标代理插件执行。

## 请求示例

以下三种方式都向 `/dubbo/findById` 传递参数 `id=1001`。请先确认网关中已有对应的 Dubbo 路由。

### 使用 JSON 请求体

```bash
curl --location 'http://localhost:9195/dubbo/findById' \
  --header 'Content-Type: application/json' \
  --data-raw '{"id":"1001"}'
```

### 使用表单

```bash
curl --location 'http://localhost:9195/dubbo/findById' \
  --header 'Content-Type: application/x-www-form-urlencoded' \
  --data 'id=1001'
```

### 使用查询参数

```bash
curl --location 'http://localhost:9195/dubbo/findById?id=1001'
```
