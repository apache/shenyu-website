---
title: McpServer 插件
keywords: ["mcpServer", "MCP", "工具调用"]
description: 在 ShenYu 网关注册和管理 MCP 工具，配置客户端接入地址和上游请求参数。
---

如果要在网关内直接运行 Java 工具，请参阅 [Agent Gateway 快速开始](../agent-gateway/quick-start.md)。

## 插件说明

`mcpServer` 将网关路由公开为 MCP 工具。一个选择器对应一个服务，下面的规则定义各个工具。网关通过代理插件转发工具调用。HTTP 工具需要配置 Divide、HTTP 客户端和可用的上游服务。

[Agent Gateway](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/shenyu-plugin/shenyu-plugin-agent-gateway/README.md) 是另一个可选入口，有独立的协议和身份校验规则。请为两个入口配置不同路径，切换前先验证客户端握手。

## 接入准备

按[快速开始](../../quick-start/quick-start-mcpServer.md)启用插件并建立会话。可以[从服务注册工具](../../user-guide/proxy/mcp-tool-proxy.md)，也可以在 Admin 中添加[选择器和规则](../../user-guide/admin-usage/selector-and-rule.md)。

## 配置选择器

URI 条件为 `startWith /mcp` 时，服务路径为 `/mcp`。构造服务路径时，网关会去掉末尾的 `/**` 和尾斜杠。复制客户端地址后，请对照实际的 URI 条件检查路径。`messageEndpoint` 是消息路径后缀，默认为 `/message`。

| 传输方式 | 建立连接 | 发送消息 | 接收结果 |
| --- | --- | --- | --- |
| SSE | `GET /mcp/sse` | 向 `endpoint` 事件中的地址发送 POST，例如 `/mcp/message?sessionId=...` | 保持 GET 连接，在事件流中读取结果。 |
| Streamable HTTP | 向 `/mcp/streamablehttp` 发送 `initialize` POST 请求 | 携带 `Mcp-Session-Id` 向同一地址发送 POST | 每个请求独立返回 JSON。通知成功时返回空的 202 响应。GET 返回 405。 |

<img src="/img/shenyu/plugin/mcpServer/selector_new.png" alt="MCP 选择器的路径匹配条件" width="80%" />

## 配置工具

### 工具描述和参数

填写工具名、描述和参数类型。在规则的 `requestConfig` 编辑器中，每个工具填写一个 JSON 对象。序列化后的规则 `handle` 将 `requestConfig` 存为 JSON 字符串。

<img src="/img/shenyu/plugin/mcpServer/tool_config.png" alt="工具描述和参数类型" width="80%" />

### 上游请求

| 字段 | 作用 |
| --- | --- |
| `requestTemplate.url` | 必填，填写含上下文路径的网关路由。使用 `{{.id}}` 这样的路径占位符时，需要对应的 `path` 映射。 |
| `requestTemplate.method` | 默认为 `GET`。`POST`、`PUT` 和 `PATCH` 可携带请求体。 |
| `argsPosition` | 将参数名映射到 `path`、`query`、`body` 或 `body.address.city` 等嵌套 JSON 字段。`target` 参数提供完整 HTTP(S) 地址时会覆盖 URL。客户端输入应使用固定路由。 |
| `requestTemplate.argsPosition` | 兼容部分客户端生成的嵌套写法。顶层映射优先，即使为空也会生效。 |
| `requestTemplate.argsToJsonBody` | 设为 `true` 时选取映射到请求体的字段。默认值为 `false`，允许请求体的方法可能回退到发送全部输入，包括路径和查询参数。 |
| `requestTemplate.headers` | 由 `key` 和 `value` 组成的数组。值中可引用 `{{.name}}`。请求体编码由具体的 `Content-Type` 决定，默认使用 `application/json`。 |
| `requestTemplate.timeout` | 仅供日志记录。回调等待代理结果的上限为 60 秒。 |
| `responseTemplate` | 可选。SSE 使用 `body`，Streamable HTTP 使用 `content`。省略时返回捕获的文本。 |

<img src="/img/shenyu/plugin/mcpServer/request_config.png" alt="工具的上游请求配置" width="80%" />

## 请求示例 {#request-examples}

将 `/echo/**` 路由到一个能回显 URI、请求头和请求体的 HTTP 服务。在 `/mcp` 选择器下按示例指定的工具名和参数类型添加规则，将 JSON 填入 `requestConfig`，再用[快速开始](../../quick-start/quick-start-mcpServer.md#streamable-http)中的 `call_tool` 调用。各示例直接传入原始值，网关负责上游请求的编码。

### 路径和查询参数 (`lookup`)

`id` 和 `q` 均为字符串。预期路径为 `/echo/items/A%201?q=%E8%8C%B6%20%26%20milk`。使用普通查询键，模板中已有的同名查询参数值优先。2.7.2 保留查询值中的 `+`，部分服务会将其解码为空格。开发版将其编码为 `%2B`。

```json
{
  "requestTemplate": {
    "url": "/echo/items/{{.id}}",
    "method": "GET"
  },
  "argsPosition": {
    "id": "path",
    "q": "query"
  }
}
```

```bash
call_tool 11 lookup '{"id":"A 1","q":"茶 & milk"}'
```

### JSON 请求体 (`order`)

`city` 为字符串，`count` 为整数。预期请求体为 `{"address":{"city":"杭州"},"count":2}`。

```json
{
  "requestTemplate": {
    "url": "/echo/json",
    "method": "POST",
    "argsToJsonBody": true,
    "headers": [
      {
        "key": "Content-Type",
        "value": "application/json"
      }
    ]
  },
  "argsPosition": {
    "city": "body.address.city",
    "count": "body"
  }
}
```

```bash
call_tool 12 order '{"city":"杭州","count":2}'
```

### URL 编码表单 (`labels`)

`name` 为字符串，`tag` 为字符串数组。请求体为 `name=%E8%8C%B6+%26+milk&tag=red&tag=blue`。一维数组生成多个同名字段，嵌套数组和对象会导致编码失败。

```json
{
  "requestTemplate": {
    "url": "/echo/form",
    "method": "POST",
    "argsToJsonBody": true,
    "headers": [
      {
        "key": "Content-Type",
        "value": "application/x-www-form-urlencoded"
      }
    ]
  },
  "argsPosition": {
    "name": "body",
    "tag": "body"
  }
}
```

```bash
call_tool 13 labels '{"name":"茶 & milk","tag":["red","blue"]}'
```

### 多部分文件和字段 (`upload`)

`note` 为字符串，`tag` 为字符串数组，`file` 为包含字符串属性的对象。预期收到两个 `tag` 部分和一个 `hi.txt` 文件，内容为 `hi` 加换行符。编码器自动生成边界。每个部分可传标量或文件，一维数组生成多个同名部分。文件只接受 `filename`、Base64 编码的 `content` 以及可选的 `contentType`（默认 `application/octet-stream`）。网关在内存中解码传入的字节。小文件可以内嵌，大文件请走专用上传接口。

```json
{
  "requestTemplate": {
    "url": "/echo/files",
    "method": "POST",
    "argsToJsonBody": true,
    "headers": [
      {
        "key": "Content-Type",
        "value": "multipart/form-data"
      }
    ]
  },
  "argsPosition": {
    "note": "body",
    "tag": "body",
    "file": "body"
  }
}
```

```bash
call_tool 14 upload '{"note":"sample","tag":["red","blue"],"file":{"filename":"hi.txt","content":"aGkK","contentType":"text/plain"}}'
```

## 停用插件

在 ShenYu Admin 的“基础配置 → 插件管理”中停用 `mcpServer`。

![停用 mcpServer 插件](/img/shenyu/plugin/mcpServer/disable.png)
