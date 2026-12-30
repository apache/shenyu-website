---
title: Quick start with Mcp Server
description: Quick start with Mcp Server
---

This document introduces how to quickly access the Apache ShenYu gateway using McpServer . You can get the code example of this document by clicking [here](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-mcp).

## Environment to prepare

Please refer to the deployment to select a way to start shenyu-admin. For example, start the Apache ShenYu gateway management system through [local deployment](../deployment/deployment-local) .

After successful startup, you need to open the Divide and McpServer plugin on in the BasicConfig `->` Plugin.

![](/img/shenyu/quick-start/mcpServer/mcp-server-enable-en.png)

![](/img/shenyu/quick-start/mcpServer/divide-enable-en.png)

If you are a startup gateway by means of source, can be directly run the ShenyuBootstrapApplication of shenyu-bootstrap module.

> Note: Before starting, make sure the gateway has added dependencies.

To support `McpServer`, include the following dependencies in the gateway's `pom.xml` file:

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

## Running the shenyu-examples-mcp Project

Download [shenyu-examples-mcp](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-mcp).

Execute the `org.apache.shenyu.examples.ShenyuTestMcpApplication` main method to start project.

## Testing

The sample service listens on port 8150. In Admin, check the `mcpServer` selector, the `findAllOrder` tool and the Divide route to the sample service. The commands below assume a gateway on port 9195 and a selector base path of `/mcp`. Substitute the path shown in your selector. Use Bash, curl and jq.

![MCP rules](/img/shenyu/quick-start/mcpServer/mcp-server-rule-list.png)

![Divide upstream](/img/shenyu/quick-start/mcpServer/divide-discovery-upstream-config.png)

### Streamable HTTP {#streamable-http}

Initialize once. The legacy handler accepts `2025-03-26` (default) and `2025-11-25`. Other requested versions return HTTP 400. A successful response includes the negotiated version and a new `Mcp-Session-Id` header.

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

Check that the session ID is present. In the same shell, send the initialized notification, list the tools and invoke `findAllOrder`.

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

The notification returns HTTP 202 with an empty body. The next two responses have IDs `2` and `3`. Look for `hello apache shenyu , mcp findAll success` in the tool result. Keep `call_tool` for the [request encoding examples](../plugin-center/mcp/mcp-server-plugin.md#request-examples).

### SSE

In one terminal, keep the event stream open.

```bash
curl -NsS -H 'Accept: text/event-stream' http://localhost:9195/mcp/sse
```

In a second terminal set `endpoint` to the path from the `endpoint` event, including its query string. Replace the sample value with everything after `data:`. The path follows the selector's `messageEndpoint`.

```bash
endpoint='/mcp/message?sessionId=REPLACE_ME'
send_sse() {
  curl -sS "http://localhost:9195$endpoint" -H 'Content-Type: application/json' -d "$1"
}
send_sse '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"demo","version":"1.0"}}}'
```

Check the first terminal for the negotiated protocol version in the reply with ID `1`. The SSE example uses `2024-11-05`. Continue in the second terminal and read the results on the original stream.

```bash
send_sse '{"jsonrpc":"2.0","method":"notifications/initialized","params":{}}'
send_sse '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
send_sse '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"findAllOrder","arguments":{}}}'
```

For session recovery and response limits, see [MCP tool integration](../user-guide/proxy/mcp-tool-proxy.md#sessions).
