---
title: Remote tool aggregation
sidebar_label: Remote aggregation
sidebar_position: 3
description: Configure fixed remote MCP catalogs for Agent Gateway with bounded discovery and fail-closed recovery.
---

Use the [2.7.3-SNAPSHOT development source](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23) and the [quick start](./quick-start). This example adds a remote `lookup` tool that accepts an `orderId` string alongside the local `ping` tool. Replace the documentation address below with your server's exact endpoint in all three places.

## Set the deployment policy

Configure the gateway and restart it with `tool-grants: [ping, orders.lookup]` on the quick start's `key-auth` binding.

```properties
shenyu.plugins.agent.gateway.enabled=true
shenyu.plugins.agent.gateway.aggregation.enabled=true
shenyu.plugins.agent.gateway.aggregation.allowed-endpoints=https://192.0.2.10:443/mcp
shenyu.plugins.agent.gateway.aggregation.credentials-directory=/run/shenyu/mcp-credentials
```

`allowed-endpoints` requires literal IPv4 HTTPS with an explicit port, a trusted certificate and the target IP in its SAN. For a local test you can also use `http://127.0.0.1:<port>/<path>`. This list excludes DNS names, IPv6, link-local and metadata addresses. The transport disables redirects and proxies. Only the operator can approve destinations. Neither Admin nor a caller can expand the list or supply a URL for a call.

Mount `service/orders/v1.json` under `credentials-directory` with read access limited to the gateway service and operator. Set `bearerToken` to the upstream service token. The resolver checks the name, endpoint, reference and version against the plugin configuration.

```json
{
  "name": "orders",
  "endpoint": "https://192.0.2.10:443/mcp",
  "credentialRef": "service/orders",
  "credentialVersion": "v1",
  "bearerToken": "<service-token>"
}
```

## Add the server and authorize the tool

Save the following **plugin configuration** in Admin. Blank configuration and `{}` are valid for local-only use. The parser rejects unknown top-level fields on save or import. The development build also recognizes a separate `admission` policy.

```json
{
  "aggregation": {
    "revision": "orders-v1",
    "servers": [
      {
        "name": "orders",
        "endpoint": "https://192.0.2.10:443/mcp",
        "credentialRef": "service/orders",
        "credentialVersion": "v1"
      }
    ]
  }
}
```

The gateway synchronizes the plugin configuration for its `shenyu.namespace`. Each application context owns its catalog. The gateway publishes a complete directory generation and checks for exact, case-sensitive name collisions across local and remote tools. A remote name is `server.tool`, so `lookup` on `orders` becomes `orders.lookup`.

After discovery succeeds, save this **Rule handle** on `/demo/tools`.

```json
{
  "trafficType": "mcp",
  "mcp": {"allowedTools": ["ping", "orders.lookup"]}
}
```

1. Send `tools/list` as in the quick start. Both tools should appear. Call `ping` as before.
2. Repeat `tools/call` with `Mcp-Name: orders.lookup`, `params.name` set to `orders.lookup` and `params.arguments` set to `{"orderId":"A17"}`. Keep `_meta` intact. Check at your test server that the call uses the fixed service credential. Caller Authorization, Cookie, principal, session and identity metadata stay at the gateway.
3. Remove `orders.lookup` from the binding's grants and restart. The list now contains only `ping`. Calling `orders.lookup` returns HTTP 403 / JSON-RPC `-32602`. Restore the grant and restart to continue.

## Rotate credentials and recover a catalog

Publish `service/orders/v2.json` with the new token and `credentialVersion` set to `v2`. Change the plugin's `revision` to `orders-v2` and the server's `credentialVersion` to `v2`. Check that the new generation is available before removing the old file. Each operation leases its directory generation. Calls already in flight keep their captured credentials until they finish.

In this development build, invalid configuration can leave the previous generation available until its original freshness deadline. A valid replacement withdraws it before credential resolution. To test failure in a disposable environment, point a valid revision at a missing credential version. With the catalog enabled and no complete generation, even `tools/list` and local `ping` return HTTP 503 / JSON-RPC `-32023`. The gateway never silently switches to an older generation or local-only mode.

Restore the file and save a new revision to recover. To remove the remote instead, first remove its tool and resource names from the Rule, then explicitly save this plugin configuration. A Rule referencing an unregistered name can otherwise cause HTTP 500 / JSON-RPC `-32603`.

```json
{"aggregation":{"revision":"local-only","servers":[]}}
```

## Protocol and limits

The [2.7.2 release](https://downloads.apache.org/shenyu/2.7.2/) uses fixed outbound `2025-06-18`. This is also the default `legacy-2025-06-18` profile in the example. It sends `initialize`, `notifications/initialized` and paginated `tools/list`, reuses the upstream session ID when supplied and closes it with DELETE. Inbound requests use the quick start's `2026-07-28` checks independently.

The development build also accepts `protocolProfile: native-2026-07-28` on a server for stateless discovery and calls. Its separate deployment setting `aggregation.allowed-routes` supports an HTTPS hostname pinned to an approved IPv4 address. A hostname alone cannot authorize DNS routing.

| Bound | Value |
| --- | --- |
| Servers | 8 |
| Discovery pages per server | 4 |
| Remote tools per catalog | 16 |
| Outbound request or response | 8 KiB |
| In-flight requests per client | 64 |
| Legacy session idle timeout | 5 minutes |
| Legacy session close timeout | 2 seconds |

The gateway does not run an OAuth flow, recover a GET stream or retry a dispatched tool call. See [Resources](./resources) to enable resource discovery separately.
