---
title: Call a local tool through Agent Gateway
sidebar_label: Quick start
sidebar_position: 1
description: Register a local tool, bind an authenticated key to a service and call the tool with JSON or SSE.
---

This walkthrough uses the [2.7.3-SNAPSHOT development source](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23). Use the same checkout for Admin and the gateway. The example exposes one tool, `ping`, at `POST /demo/tools`.

`agentGateway` has two case-sensitive Rule types. `LLM` adds request context and continues the chain so [AI Proxy](../ai/ai-proxy) can forward the model request. `mcp` handles the matching request itself. Clients that start with `initialize` need a separate endpoint such as [mcpServer](../mcp/mcp-server-plugin) with a compatible transport. Enabling Agent Gateway alone creates no `/mcp` route or tool grants.

## Register the tool

Use the checkout above for the [local build](../../deployment/deployment-local). Run `org.apache.shenyu.admin.ShenyuAdminBootstrap` with `--spring.profiles.active=h2` and open `http://localhost:9095`. Start the gateway in step 3 below, after you have the IDs for the key binding.

The `shenyu-bootstrap` module in this checkout already includes both starters. For a custom gateway using the same ShenYu project version, include these dependencies.

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-agent-gateway</artifactId>
    <version>${project.version}</version>
</dependency>
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-key-auth</artifactId>
    <version>${project.version}</version>
</dependency>
```

Create `shenyu-bootstrap/src/main/java/org/apache/shenyu/bootstrap/PingTool.java`. Spring scans this package and the starter registers each `AgentToolProvider` bean by name.

```java
package org.apache.shenyu.bootstrap;

import com.google.gson.JsonObject;
import org.apache.shenyu.plugin.agent.gateway.tool.AgentToolInvocation;
import org.apache.shenyu.plugin.agent.gateway.tool.AgentToolProvider;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

@Component
public final class PingTool implements AgentToolProvider {
    @Override
    public String getName() {
        return "ping";
    }

    @Override
    public String getDescription() {
        return "Check that the local tool is reachable";
    }

    @Override
    public JsonObject getInputSchema() {
        JsonObject schema = new JsonObject();
        schema.addProperty("type", "object");
        schema.addProperty("additionalProperties", false);
        return schema;
    }

    @Override
    public void validate(JsonObject arguments) {
        if (arguments.size() != 0) {
            throw new IllegalArgumentException("ping takes no arguments");
        }
    }

    @Override
    public Mono<JsonObject> invoke(AgentToolInvocation invocation) {
        return Mono.fromSupplier(() -> {
            JsonObject result = new JsonObject();
            result.addProperty("reply", "pong");
            return result;
        });
    }
}
```

## Bind the caller and route

1. In Admin, select the gateway's namespace and enable [keyAuth](../security/key-auth-plugin). Create an enabled [Selector and Rule](../../user-guide/admin-usage/selector-and-rule) with `uri = /demo/tools` on both. Enable continued Rule matching on the Selector. Set the Rule handle to `{"keyName":"X-Api-Key","key":"<demo-key>"}`. Replace `<demo-key>` with a fresh local value and set `DEMO_KEY` in your shell to the same value.
2. Copy the namespace ID and the **keyAuth** Selector and Rule IDs from the saved records. If the UI shows only their names, inspect the corresponding Admin list responses. Substitute those IDs in the gateway's `application.yml` under the existing `shenyu` key.

```yaml
shenyu:
  plugins:
    agent:
      gateway:
        enabled: true
        security:
          key-auth:
            enabled: true
            bindings:
              - namespace-id: "<namespace-id>"
                selector-id: "<key-auth-selector-id>"
                rule-id: "<key-auth-rule-id>"
                tenant: demo
                subject: probe
                tool-grants: [ping]
```

3. Run `ShenyuBootstrapApplication` with Admin sync configured for this namespace. The starter now supplies one `AgentMcpSecurityResolver`. See [Trusted identities](./security) for alternative sources.
4. In Admin, enable `agentGateway` after `keyAuth` in execution order. Create a second enabled, continued Selector and an enabled Rule, both matching `uri = /demo/tools`. Save this **agentGateway** Rule handle and wait for sync.

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["ping"],
    "responseMode": "json"
  }
}
```

`responseRequestId` defaults to `false`. Set it to `true` alongside `trafficType` to return `X-Shenyu-Agent-Request-Id`. A Selector with `continued=false` skips the Rule and passes the request along.

## Call ping

```bash
curl -i -N http://127.0.0.1:9195/demo/tools \
  -H "X-Api-Key: ${DEMO_KEY:?Set DEMO_KEY first}" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: ping' \
  --data-binary '{
    "jsonrpc":"2.0","id":1,"method":"tools/call",
    "params":{
      "name":"ping","arguments":{},
      "_meta":{
        "io.modelcontextprotocol/protocolVersion":"2026-07-28",
        "io.modelcontextprotocol/clientCapabilities":{}
      }
    }
  }'
```

Expect HTTP 200 with `id: 1`, `result.isError: false` and `result.structuredContent` equal to `{"reply":"pong"}`. The result also includes a text representation. Change only `responseMode` to `sse`, wait for sync and repeat the same call. This local tool returns one final `event: message` frame with the JSON-RPC response on its `data:` line. It sends no progress events.

To list visible tools, change both method values to `tools/list`, remove `Mcp-Name`, `name` and `arguments`, and keep `_meta`. The result should list `ping`.

## Client contract and diagnostics

This build accepts only `2026-07-28` on this entry. Each POST carries one UTF-8 JSON-RPC 2.0 request with a string or integer ID, object `params` and the two `_meta` entries above. Send each mirrored header once. Match the version to the metadata, `Mcp-Method` to `method` and, for a tool call, `Mcp-Name` to `params.name`. Clients must support this per-request contract. The entry has no initialization handshake, inbound session, GET listener or session DELETE. It rejects notifications and batches.

| Symptom | What to check |
| --- | --- |
| 401 | A valid key can still lack a binding. Check the three IDs and the active resolver. A bad key can fail earlier in `keyAuth`. |
| 403, JSON-RPC `-32602` | Check the exact tool name, grants, denials and Rule allowlist. Unknown and forbidden tools give the same error. |
| 400, `-32602` | Check `_meta`, especially that client capabilities is an object. |
| 400, `-32020` or `-32022` | Correct a missing, duplicate or mismatched header, or use the supported version in both places. |
| 406 | Include both explicit media types with positive quality values, even in JSON mode. A wildcard alone fails. Malformed media headers can return 400. |
| Admin rejects the Rule or the gateway returns 500 | Check field names, types, exact `trafficType` and limits. Admin validates on save/import. Invalid stored values or an unregistered tool in `allowedTools` can fail at runtime. |

## Rule limits

| `mcp` setting | Default | Accepted values |
| --- | --- | --- |
| `allowedTools` | `[]` | Exact tool names |
| `allowedOrigins` | `[]` | Exact HTTP(S) origins. A supplied unlisted Origin returns 403. |
| `responseMode` | `json` | `json` or `sse` |
| `timeoutMs` | 30000 | 100–120000 |
| `maxRequestBytes` | 262144 | 1024–1048576 |
| `maxResponseBytes` | 1048576 | 1024–4194304, including SSE framing |

Each request keeps its own identity and permissions. A single deadline covers identity resolution through response writing. A timeout or disconnect cancels the reactive subscription. Providers must handle cancellation and any compensation for business operations already performed.

## Continue with the operational guides

- [Remote tool aggregation](./aggregation) for fixed remote catalogs and recovery.
- [Configured HTTP tools](./http-tools) for existing gateway routes.
- [Structured result filtering](./result-filtering) for explicit JSON field removal.
- [Resources](./resources) for the development-only resource contract.
- [Trusted identities and tool permissions](./security) for the identity boundary used by all four guides.
