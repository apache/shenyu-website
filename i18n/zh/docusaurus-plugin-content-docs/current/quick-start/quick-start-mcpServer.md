---
title: Mcp Server 快速开始
description: Mcp Server 快速开始
---

本文档演示如何通过 `McpServer` 快速接入 `Apache ShenYu` 网关。您可以直接在工程下找到本文档的 [示例代码](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-mcp)。

## 环境准备

请参考运维部署的内容，选择一种方式启动 `shenyu-admin`。比如，通过 [本地部署](../deployment/deployment-local) 启动 `Apache ShenYu` 后台管理系统。

启动成功后，需要在基础配置 `->` 插件管理中开启 `McpServer` 和 `divide` 插件。

![](/img/shenyu/quick-start/mcpServer/mcp-server-enable-zh.png)

![](/img/shenyu/quick-start/mcpServer/divide-enable-zh.png)

启动网关。如果是通过源码的方式启动，可以直接运行 `shenyu-bootstrap` 模块中的 `ShenyuBootstrapApplication`。

> 注意：启动前，请确保网关已经引入相关依赖。

如需支持 `McpServer`，请在网关的 `pom.xml` 文件中增加如下依赖：

```xml
        <!--if you use http proxy start this-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-plugin-divide</artifactId>
            <version>${project.version}</version>
        </dependency>
        
        <dependency>
        <groupId>org.apache.shenyu</groupId>
        <artifactId>shenyu-spring-boot-starter-plugin-httpclient</artifactId>
        <version>${project.version}</version>
        </dependency>

        <!--Mcp Server Plugin Start-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-plugin-mcp-server</artifactId>
            <version>${project.version}</version>
        </dependency>
        <!--Mcp Server Plugin end-->
```

## 运行 shenyu-examples-mcp 项目

下载 [shenyu-examples-mcp](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-mcp)。

运行 `org.apache.shenyu.examples.ShenyuTestMcpApplication` 的 `main` 方法启动项目。

## 测试

示例服务监听 8150 端口。在 Admin 中检查 `mcpServer` 选择器、`findAllOrder` 工具和指向示例服务的 Divide 路由。以下示例假设网关端口为 9195，选择器的服务路径为 `/mcp`。请按实际配置替换路径，并准备 Bash、curl 和 jq。

![MCP 规则](/img/shenyu/quick-start/mcpServer/mcp-server-rule-list.png)

![Divide 上游](/img/shenyu/quick-start/mcpServer/divide-discovery-upstream-config.png)

### Streamable HTTP {#streamable-http}

先初始化会话。`mcpServer` 的 Streamable HTTP 处理器支持 `2025-03-26`（默认）和 `2025-11-25`。请求其他协议版本时返回 HTTP 400。初始化成功后，响应包含协商的版本和新的 `Mcp-Session-Id` 响应头。

```bash
gateway=http://localhost:9195
url="$gateway/mcp/streamablehttp"
headers=$(mktemp)
curl -sS -D "$headers" "$url" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"demo","version":"1.0"}}}'
session=$(awk 'tolower($1)=="mcp-session-id:" {print $2}' "$headers" | tr -d '\r')
rm "$headers"
printf '\nMcp-Session-Id: %s\n' "$session"
```

确认会话 ID 非空后，在同一终端发送初始化完成通知、列出工具并调用 `findAllOrder`。

```bash
post_mcp() {
  curl -sS "$url" -H 'Content-Type: application/json' -H "Mcp-Session-Id: $session" \
    -d "$1" -w '\nHTTP %{http_code}\n'
}
call_tool() {
  post_mcp "$(jq -nc --argjson id "$1" --arg name "$2" --argjson args "$3" \
    '{jsonrpc:"2.0",id:$id,method:"tools/call",params:{name:$name,arguments:$args}}')"
}
post_mcp '{"jsonrpc":"2.0","method":"notifications/initialized","params":{}}'
post_mcp '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
call_tool 3 findAllOrder '{}'
```

通知返回 HTTP 202，响应体为空。后两条响应的 ID 分别为 `2` 和 `3`，工具结果中应包含 `hello apache shenyu , mcp findAll success`。下文的[请求编码示例](../plugin-center/mcp/mcp-server-plugin.md#request-examples)也会用到 `call_tool`。

### SSE

在第一个终端打开事件流并保持连接。

```bash
curl -NsS -H 'Accept: text/event-stream' http://localhost:9195/mcp/sse
```

在第二个终端中，将 `endpoint` 设置为首个 `endpoint` 事件返回的路径，保留查询串。用 `data:` 后的完整内容替换示例值。路径取决于选择器的 `messageEndpoint`。

```bash
endpoint='/mcp/message?sessionId=REPLACE_ME'
send_sse() {
  curl -sS "http://localhost:9195$endpoint" -H 'Content-Type: application/json' -d "$1"
}
send_sse '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"demo","version":"1.0"}}}'
```

回到第一个终端，检查 ID 为 `1` 的响应中协商的协议版本。这里的 SSE 示例使用 `2024-11-05`。在第二个终端继续发送消息，在原事件流上查看结果。

```bash
send_sse '{"jsonrpc":"2.0","method":"notifications/initialized","params":{}}'
send_sse '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
send_sse '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"findAllOrder","arguments":{}}}'
```

会话恢复和响应体限制见 [MCP 工具接入](../user-guide/proxy/mcp-tool-proxy.md#sessions)。
