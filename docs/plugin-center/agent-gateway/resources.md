---
title: Agent Gateway resources
sidebar_label: Resources
sidebar_position: 6
description: Register a local resource, grant read access and discover resources on a remote server.
---

This development-only example uses the [2.7.3-SNAPSHOT source](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23). Complete the [quick start](./quick-start) first. A caller who can run `ping` still needs a separate resource grant.

## Register a local resource

Create `shenyu-bootstrap/src/main/java/org/apache/shenyu/bootstrap/StatusResource.java`. Spring registers this `AgentResourceProvider` bean at startup. It supplies immutable metadata and reads the content only on subscription.

```java
package org.apache.shenyu.bootstrap;

import java.util.List;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceContent;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceDefinition;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceInvocation;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceProvider;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

@Component
public final class StatusResource implements AgentResourceProvider {
    @Override
    public AgentResourceDefinition getDefinition() {
        return new AgentResourceDefinition("local_status", "test://status", "Status", "text/plain", false);
    }

    @Override
    public Mono<List<AgentResourceContent>> read(AgentResourceInvocation invocation) {
        return Mono.fromSupplier(() -> List.of(
                AgentResourceContent.text(invocation.getUri(), "text/plain", "ready")));
    }
}
```

Add `resource-grants: [local_status]` alongside `tool-grants: [ping]` in the same `key-auth` binding and restart the gateway. Save this `agentGateway` Rule handle for `/demo/tools`.

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["ping"],
    "allowedResources": ["local_status"]
  }
}
```

## List and read

Run the following request. `Mcp-Name` must match `params.uri`. Expect HTTP 200 with `result.contents[0].text` equal to `ready`.

```bash
curl -i http://127.0.0.1:9195/demo/tools \
  -H "X-Api-Key: ${DEMO_KEY:?Set DEMO_KEY first}" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: resources/read' \
  -H 'Mcp-Name: test://status' \
  --data-binary '{
    "jsonrpc":"2.0","id":2,"method":"resources/read",
    "params":{
      "uri":"test://status",
      "_meta":{
        "io.modelcontextprotocol/protocolVersion":"2026-07-28",
        "io.modelcontextprotocol/clientCapabilities":{}
      }
    }
  }'
```

For `resources/list`, change both method values, remove `Mcp-Name` and `uri`, and keep `_meta`. Expect `local_status` with URI `test://status`. Repeat with `resources/templates/list`. This provider has no template, so `resourceTemplates` is empty. Both lists are complete. Sending a cursor returns HTTP 400 / JSON-RPC `-32602`.

Remove `resource-grants` and restart. The resource disappears from the list. Reading it returns HTTP 403 / JSON-RPC `-32002`, the same as an unknown URI. Both list and read require the exact definition name in the Rule and the trusted grants. Tool grants and two-argument `AgentMcpIdentity` instances grant no resources. Restore the resource grant to continue.

## Discover remote resources

Set up [remote aggregation](./aggregation) and enable this additional gateway property. It defaults to `false`. Only `legacy-2025-06-18` servers advertising resource support receive discovery requests.

```properties
shenyu.plugins.agent.gateway.aggregation.resources-enabled=true
```

After discovery, add `orders.status` to both `allowedResources` and `resource-grants` if `orders` provides a resource named `status`. Restart after changing deployment grants. Remote permission names use `server.resourceName`. The original `test://status` is exposed as `mcp-resource://orders/test%3A%2F%2Fstatus`. Use the entire exposed URI in both places in the read request.

The `mcp-resource://server/<encoded-original-uri>` namespace is reserved for remotes. A URI selects exactly one registered callback. The gateway decodes the original URI once, verifies that returned content refers to it and rewrites the URI for the caller. It never uses the identifier as a general file or HTTP destination. Malformed content or conflicting identifiers are refused. An internal processing failure returns HTTP 500 / JSON-RPC `-32603`.

## Limits and updates

Exact URIs and simple named template variables are supported. Full RFC 6570 operators, subscriptions and completion are unavailable. Prompts have separate configuration and permissions. Reads support text or canonical base64 data within the [Rule's byte and time limits](./quick-start).

| Bound | Value |
| --- | --- |
| Local definitions | 16 |
| Remote definitions and templates | 16 combined |
| Remote discovery pages | 4 per list |
| Content items per read | 16 |

The gateway publishes resources and tools in one directory generation. Without a complete generation the enabled catalog returns HTTP 503 / JSON-RPC `-32023`. A list or read keeps its generation across updates. Cancellation releases the current request and lease. Remote side effects may already have occurred. Use resource read observations for reads. The `tools/call` metrics and spans count tool calls only.
