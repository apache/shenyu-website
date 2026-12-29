---
title: Configured HTTP tools
sidebar_label: HTTP tools
sidebar_position: 4
description: Expose an existing ShenYu HTTP route as a bounded Agent Gateway tool.
---

This example uses the [2.7.3-SNAPSHOT development source](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23) and the [quick start](./quick-start). First configure `GET /orders/status` and its upstream in the existing proxy plugin. Verify that the route accepts `orderId` and `includeLines` query parameters and returns UTF-8 JSON. Keep its authentication and business authorization in place.

## Expose the route

Set `tool-grants: [order_lookup]` on the `key-auth` binding and restart the gateway. Save the following `agentGateway` Rule handle for `/demo/tools`. Use a unique tool name in both `allowedTools` and `httpTools`.

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["order_lookup"],
    "httpTools": {
      "order_lookup": {
        "description": "Look up an order through the existing HTTP route",
        "inputSchema": {
          "type": "object",
          "properties": {
            "orderId": {"type": "string", "description": "Order identifier"},
            "includeLines": {"type": "boolean", "description": "Include line items"}
          },
          "required": ["orderId"]
        },
        "requestConfig": {
          "requestTemplate": {"method": "GET", "url": "/orders/status"},
          "argsPosition": {"orderId": "query", "includeLines": "query"}
        }
      }
    },
    "responseMode": "json"
  }
}
```

Repeat the quick start's `tools/call` with `Mcp-Name: order_lookup`. Keep `params._meta` and replace the other fields in `params` with these values.

```json
{"name":"order_lookup","arguments":{"orderId":"A17","includeLines":true}}
```

Check that the route receives a GET with `orderId=A17` and `includeLines=true`. If the route returns HTTP 200 and `{"status":"shipped","internalNote":"test"}`, `result.structuredContent` contains the following object. The gateway also returns a JSON text copy. Use [result filtering](./result-filtering) to remove `internalNote` from both.

```json
{"httpStatus":200,"body":{"status":"shipped","internalNote":"test"}}
```

## Map arguments

GET accepts query parameters only. POST can use query parameters and a flat JSON body. For example, a tool with scalar `tenant`, `status` and `limit` properties could use this `requestConfig`.

```json
{
  "requestTemplate": {"method": "POST", "url": "/orders/search"},
  "argsPosition": {"tenant": "query", "status": "body", "limit": "body"}
}
```

Give every property exactly one mapping. Supported types are `string`, `number`, `integer` and `boolean`. Passing `"true"` for a boolean fails argument validation. A Rule accepts up to 16 HTTP tools and 16 properties per tool. Names and parameter names are limited to 64 characters, descriptions to 2048, paths to 512 and argument representations to 2048.

The URL is a fixed relative path using letters, digits, underscores, hyphens and single slashes. Try saving `/orders/{orderId}` as the URL. Admin rejects the configuration before dispatch, so there is no MCP response. Absolute or caller-selected URLs, query strings, fragments, percent escapes, dot segments, nested schemas and arbitrary headers are also rejected. The gateway never loads Java classes or JARs from a plan.

## Check isolation and failures

Each invocation gets a fresh plugin cursor, exchange attributes, body and private response buffer. Only the two MCP entries are skipped. Downstream security plugins still run. Verify at the test route that the parent key, Authorization, cookies, principal and web session are absent. Upstream response headers and cookies stay private. The request and captured response use the Rule's byte limits.

| Condition | MCP response |
| --- | --- |
| Tool missing from the caller's grants | HTTP 403 / `-32602` |
| Wrong argument type | HTTP 200 with `result.isError: true` |
| Non-2xx, unsupported content type, response cookies or an uncommitted route response | HTTP 200 with `result.isError: true` |
| HTTP tool deadline expires first | HTTP 504 / `-32025` |
| Internal dispatch or response size failure | HTTP 500 / `-32603` |

A synced Rule update affects new invocations. Calls in progress keep their original plan. The gateway never retries a dispatched tool. Cancellation releases the current request's state, and the backend may already have acted.
