---
title: McpServer Plugin
keywords: ["mcpServer"]
description: mcp Server Plugin
---

To run a Java tool directly in the gateway, follow the [Agent Gateway quick start](../agent-gateway/quick-start.md).

## Explanation

The legacy `mcpServer` plugin exposes gateway routes as MCP tools. A selector owns a server and its rules describe the tools. Each call runs through the gateway's proxy chain. For HTTP tools, configure Divide and the HTTP client with a reachable upstream.

[Agent Gateway](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/shenyu-plugin/shenyu-plugin-agent-gateway/README.md) is a separate optional entry with its own protocol and identity checks. Choose distinct paths and verify your client's handshake before switching.

## Plugin Setting

Use the [quick start](../../quick-start/quick-start-mcpServer.md) to enable the plugins and open a session. [Register tools from a service](../../user-guide/proxy/mcp-tool-proxy.md) or add a [selector and rules](../../user-guide/admin-usage/selector-and-rule.md) in Admin.

## Plugin Details

### Selector Handling

For a URI condition `startWith /mcp`, the base path is `/mcp`. When constructing the server path the handler removes a trailing `/**` and a trailing slash. Check the actual URI condition when copying a client URL. `messageEndpoint` is a suffix, defaulting to `/message`.

| Transport | Connect | Send messages | Receive results |
| --- | --- | --- | --- |
| SSE | `GET /mcp/sse` | POST to the advertised `endpoint`, e.g. `/mcp/message?sessionId=...` | Keep the GET open for events. |
| Streamable HTTP | `POST /mcp/streamablehttp` with `initialize` | POST to the same URL with `Mcp-Session-Id` | Each request gets its own JSON response. Successful notifications get an empty 202. GET returns 405. |

<img src="/img/shenyu/plugin/mcpServer/selector_new.png" alt="MCP selector URI" width="80%" />

### Tool Handling

Set the tool name, description and parameter types. In the rule's `requestConfig` editor, enter one JSON object per tool. In a serialized rule handle, `requestConfig` holds the JSON as a string.

<img src="/img/shenyu/plugin/mcpServer/tool_config.png" alt="Tool name and input parameters" width="80%" />

| Field | Meaning |
| --- | --- |
| `requestTemplate.url` | Required. Use a gateway route, including its context path. A path placeholder such as `{{.id}}` needs a matching `path` entry. |
| `requestTemplate.method` | Defaults to `GET`. `POST`, `PUT` and `PATCH` can carry a body. |
| `argsPosition` | Map input names to `path`, `query`, `body` or a nested JSON destination such as `body.address.city`. A `target` argument containing an absolute HTTP(S) URL overrides the URL. Keep the route fixed for client-supplied data. |
| `requestTemplate.argsPosition` | Compatibility form used by some clients. The top-level map takes precedence even if empty. |
| `requestTemplate.argsToJsonBody` | Set `true` to select fields mapped to the body. With the default `false`, a body-capable method can fall back to sending the entire input object, including path and query arguments. |
| `requestTemplate.headers` | Array of `key` and `value` pairs. A value can reference `{{.name}}`. A concrete `Content-Type` selects the body encoder. The default for body methods is `application/json`. |
| `requestTemplate.timeout` | Diagnostic value only. The callback waits up to 60 seconds for the proxy result. |
| `responseTemplate` | Optional. SSE uses `body`, Streamable HTTP uses `content`. Omit it to return the captured text. |

<img src="/img/shenyu/plugin/mcpServer/request_config.png" alt="Request configuration" width="80%" />

## Request examples {#request-examples}

Route `/echo/**` to an HTTP service that echoes the request URI, headers and body. Register each example under the `/mcp` selector. Use the indicated tool name and argument types, paste the JSON as `requestConfig`, then run `call_tool` from the [quick start](../../quick-start/quick-start-mcpServer.md#streamable-http). Each call sends raw values in JSON. The gateway encodes the upstream request.

### Path and query (`lookup`)

`id` and `q` are strings. Expect `/echo/items/A%201?q=%E8%8C%B6%20%26%20milk`. Use a plain query key. A value already present in the template query wins. Version 2.7.2 leaves a literal `+` in query values, which some servers read as a space. The development build encodes it as `%2B`.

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

### JSON body (`order`)

Use a string `city` and an integer `count`. Expect `{"address":{"city":"杭州"},"count":2}`.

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

### URL-encoded form (`labels`)

Use a string `name` and an array of strings `tag`. The body is `name=%E8%8C%B6+%26+milk&tag=red&tag=blue`. Flat arrays produce repeated fields. Nested arrays and objects fail encoding.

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

### Multipart file and fields (`upload`)

Use a string `note`, an array of strings `tag` and an object `file` with string properties. Expect two `tag` parts and `hi.txt` containing `hi` followed by a newline. The writer generates the boundary. Each part may be a scalar or a file, and flat arrays repeat that part. Files accept only `filename`, base64 `content` and optional `contentType` (default `application/octet-stream`). The gateway decodes the supplied bytes in memory. Send small files inline and use a dedicated upload route for large files.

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

## How to disable plugin

In ShenYu Admin, open **Basic Configuration → Plugin Management** and disable `mcpServer`.

![Disable mcpServer](/img/shenyu/plugin/mcpServer/disable.png)
