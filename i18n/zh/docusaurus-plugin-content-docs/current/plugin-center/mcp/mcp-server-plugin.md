---
title: McpServer 插件
keywords: ["mcpServer", "MCP", "工具调用"]
description: 在 ShenYu 网关注册和管理 MCP 工具，配置客户端接入地址和上游请求参数。
---

如果要在网关内直接运行 Java 工具，请参阅 [Agent Gateway 快速开始](../agent-gateway/quick-start.md)。

## 插件说明

`mcpServer` 让 MCP 客户端通过网关发现和调用已注册的工具。网关统一管理工具描述和参数。调用工具时，还需要配合代理插件将请求转发到上游服务。

## 接入准备

1. 按照 [Mcp Server 快速开始](../../quick-start/quick-start-mcpServer)引入依赖，启用 `mcpServer` 和相应的代理插件。
2. 按照 [McpTool 服务接入](../../user-guide/proxy/mcp-tool-proxy)接入客户端。接入后，客户端会自动注册选择器和规则。
3. 在 ShenYu Admin 中检查[选择器和规则](../../user-guide/admin-usage/selector-and-rule)，确认客户端访问地址和工具配置。

## 配置选择器

当前版本的匹配条件只支持 `startWith`。客户端使用的 `endpoint` 由网关地址、条件中配置的路径和传输协议对应的路径（`sse` 或 `streamablehttp`）组成。

<img src="/img/shenyu/plugin/mcpServer/selector_new.png" alt="MCP 选择器的路径匹配条件" width="80%" />

选择“SSE 配置”或“Streamable 配置”，打开 JSON 编辑页面。根据客户端使用的传输协议，检查并编辑对应的 MCP 客户端配置。

<img src="/img/shenyu/plugin/mcpServer/mcp_client_config_zh.png" alt="编辑 MCP 客户端的 JSON 配置" width="80%" />

## 配置工具

网关匹配到请求后，根据规则的 `handle` 字段调用工具。通用配置见[插件处理详解](../../user-guide/admin-usage/plugin-handle-explanation)。

### 工具描述和参数

在 `Description` 中说明工具的用途，在 `Parameter` 中定义工具需要的参数类型。

<img src="/img/shenyu/plugin/mcpServer/tool_config.png" alt="工具描述和参数类型" width="80%" />

### 上游请求

在 `requestConfig` 中指定网关如何将工具调用转换为上游请求。

| 字段 | 作用 |
| --- | --- |
| `url` | 由服务的上下文路径（`context-path`）和工具的实际请求路径组成。 |
| `method` | 工具使用的 HTTP 请求方法。 |
| `argsPosition` | 指定每个参数在请求中的位置。 |
| `argsToJsonBody` | 设为 `true` 时，将所有参数写入请求体。 |
| `headers` | 调用工具时需要携带的请求头。 |

<img src="/img/shenyu/plugin/mcpServer/request_config.png" alt="工具的上游请求配置" width="80%" />

## 停用插件

在 ShenYu Admin 的“基础配置 → 插件管理”中停用 `mcpServer`。

![停用 mcpServer 插件](/img/shenyu/plugin/mcpServer/disable.png)
