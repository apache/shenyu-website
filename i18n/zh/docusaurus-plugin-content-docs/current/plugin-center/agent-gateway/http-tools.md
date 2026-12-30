---
title: 配置 HTTP 工具
sidebar_label: HTTP 工具
sidebar_position: 4
description: 将现有的 ShenYu HTTP 路由配置为智能体网关工具。
---

本例使用 [2.7.3-SNAPSHOT 开发版源码](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)和[快速入门](./quick-start)中的配置。先在原有代理插件中配置 `GET /orders/status` 路由及其上游，确认路由接收 `orderId` 和 `includeLines` 两个查询参数，返回 UTF-8 JSON。路由仍需自行完成认证和业务授权。

## 将路由配置为工具

将 `key-auth` 绑定的授权改为 `tool-grants: [order_lookup]` 并重启网关。为 `/demo/tools` 保存以下 `agentGateway` 规则处理配置。在 `allowedTools` 和 `httpTools` 中使用同一个工具名，避免与其他工具重名。

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["order_lookup"],
    "httpTools": {
      "order_lookup": {
        "description": "通过现有 HTTP 路由查询订单",
        "inputSchema": {
          "type": "object",
          "properties": {
            "orderId": {"type":"string","description":"订单标识"},
            "includeLines": {"type":"boolean","description":"是否返回明细"}
          },
          "required": ["orderId"]
        },
        "requestConfig": {
          "requestTemplate": {"method":"GET","url":"/orders/status"},
          "argsPosition": {"orderId":"query","includeLines":"query"}
        }
      }
    },
    "responseMode": "json"
  }
}
```

按快速入门再次发送 `tools/call`，将请求头设为 `Mcp-Name: order_lookup`。保留 `params._meta`，将 `params` 中的其他字段替换为以下内容。

```json
{"name":"order_lookup","arguments":{"orderId":"A17","includeLines":true}}
```

检查路由收到的 GET 请求是否带有 `orderId=A17` 和 `includeLines=true`。如果路由返回 HTTP 200 和 `{"status":"shipped","internalNote":"test"}`，则 `result.structuredContent` 如下。网关还会返回一份 JSON 文本副本。[结果过滤](./result-filtering)介绍了如何同时删除两处 `internalNote`。

```json
{"httpStatus":200,"body":{"status":"shipped","internalNote":"test"}}
```

## 映射参数

GET 只支持查询参数。POST 可以同时使用查询参数和扁平 JSON 请求体。例如，声明了 `tenant`、`status` 和 `limit` 三个标量属性的工具可以这样配置 `requestConfig`。

```json
{
  "requestTemplate": {"method":"POST","url":"/orders/search"},
  "argsPosition": {"tenant":"query","status":"body","limit":"body"}
}
```

每个属性都必须且只能映射到一个位置。支持 `string`、`number`、`integer` 和 `boolean` 四种类型。给布尔参数传字符串 `"true"` 会导致参数校验失败。每条规则最多配置 16 个 HTTP 工具，每个工具最多 16 个属性。工具名和参数名最多 64 个字符，描述最多 2048 个字符，路径最多 512 个字符，参数值的文本表示最多 2048 个字符。

URL 必须是固定的相对路径，只能使用字母、数字、下划线、连字符和单个斜杠。尝试将 URL 改成 `/orders/{orderId}`，Admin 会在保存时拒绝这项配置，因此不会产生 MCP 响应。绝对地址、调用方指定的地址、查询串、片段、百分号转义、点路径段、嵌套 Schema 和自定义请求头也会被拒绝。网关不会按配置动态加载 Java 类或 JAR 文件。

## 验证请求隔离和错误处理

每次调用都有独立的插件游标、交换属性、请求体和响应缓冲区。插件链只跳过两个 MCP 入口，仍会执行下游安全插件。请在测试路由上确认请求未带入原调用方的密钥、Authorization、Cookie、主体和 Web 会话。网关也不会把上游响应头和 Cookie 返回给客户端。请求和接收的响应都受规则中的字节数限制。

| 情况 | MCP 响应 |
| --- | --- |
| 调用方缺少工具授权 | HTTP 403 / `-32602` |
| 参数类型错误 | HTTP 200，`result.isError: true` |
| 非 2xx、内容类型不支持、响应设置 Cookie 或路由未提交响应 | HTTP 200，`result.isError: true` |
| HTTP 工具先于外层请求超时 | HTTP 504 / `-32025` |
| 内部调度出错或响应超限 | HTTP 500 / `-32603` |

规则同步后仅影响新调用，执行中的调用继续使用原有配置。网关不会重试已发出的工具调用。取消只释放本次请求的状态，后端可能已经完成操作。
