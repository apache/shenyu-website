---
title: AiProxy Plugin
keywords: ["AiProxy"]
description: AiProxy plugin
---

## Description

In ShenYu 2.7.2, `aiProxy` forwards Chat Completions and Responses requests to a model provider. The matched Selector determines the client protocol and upstream settings. The provider builds the upstream URL from `baseUrl` and the endpoint for its native protocol.

To attach request context before model forwarding or expose a local tool on a separate route, see [Agent Gateway](../agent-gateway/quick-start).

## Plugin Configuration

In ShenYu Admin, enable `aiProxy` and set the plugin's `config` JSON. Replace the placeholder with your upstream key. Use a common base URL so both endpoints can share it.

```json
{
  "provider": "OpenAI",
  "baseUrl": "https://api.openai.com",
  "model": "gpt-4o-mini",
  "apiKey": "<upstream-api-key>"
}
```

Create two [Selectors and Rules](../../user-guide/admin-usage/selector-and-rule.md). Under each Selector, enable a Rule with the same condition and leave its Handler empty. The table shows the decoded Selector `handle` values. If the form omits `protocol`, use `PUT /selector/{id}` with the other Selector fields and pass `handle` as a JSON-encoded string.

| Selector and Rule condition | Selector `handle` | Effect |
| --- | --- | --- |
| `uri startsWith /ai/proxy` | `{"maxTokens":128}` | Use Chat Completions and limit output to 128 tokens. |
| `uri startsWith /ai/responses` | `{"protocol":"openai-responses"}` | Use Responses with the same provider, model and key. |

You can also enter the upstream fields directly in the Selector's **Handler**. [apache/shenyu#8127](https://github.com/apache/shenyu/issues/8127) proposes Rule-level overrides.

![Upstream settings in the aiProxy Selector Handler](/img/shenyu/plugin/ai-proxy/ai-proxy-selector-en.png)

Each request gets a copy of the plugin defaults. Non-null Selector values take precedence, including the defaults `temperature=0.8`, `stream=false` and `protocol=openai-chat` when those fields are omitted. Set them explicitly on the Selector to change them. Each plugin update replaces the previous defaults. ShenYu clears the defaults when the configuration is blank, `null` or `{}`, or when you disable or remove the plugin.

## API Usage

Send a Chat request to the first Selector. The gateway uses the configured model even when the client supplies a different `model`.

```bash
curl 'http://localhost:9195/ai/proxy/v1/chat/completions' \
  -H 'Content-Type: application/json' \
  -d '{"model":"client-alias","messages":[{"role":"user","content":"Say hello."}]}'
```

Send a streaming Responses request to the second Selector. An explicit client `stream` overrides the configured default. Use `false` for a single JSON response or `true` for server-sent events (SSE).

```bash
curl -N 'http://localhost:9195/ai/responses' \
  -H 'Content-Type: application/json' \
  -d '{"input":"Say hello.","stream":true}'
```

## Protocol selection {#protocol-selection}

ShenYu prefers a native binding. Other routes require a registered directional converter and a provider that can send the converted request. The [2.7.2 starter](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-spring-boot-starter/shenyu-spring-boot-starter-plugin/shenyu-spring-boot-starter-plugin-ai-proxy/src/main/java/org/apache/shenyu/springboot/starter/plugin/ai/proxy/AiProxyPluginConfiguration.java) registers these routes.

| Client `protocol` | Provider | Native protocol and endpoint | Conversion |
| --- | --- | --- | --- |
| `openai-chat` (default) | `OpenAI` or a Chat-only provider | `openai-chat` at the Chat endpoint | Native Chat |
| `openai-responses` | `OpenAI` | `openai-responses` at `/v1/responses` | Native Responses |
| `openai-responses` | Chat-only provider | `openai-chat` at the Chat endpoint | Convert `input` to `messages`, then convert successful JSON or SSE back to Responses. |

Chat-only providers are `OpenAICompatible`, `ALiYun`, `OpenAPI`, `Moonshot` and `DeepSeek`. The Chat endpoint is `/v1/chat/completions` except for DeepSeek, which appends `/chat/completions` to its base URL. Native Claude and Gemini routes require extensions in 2.7.2. The [2.7.3-SNAPSHOT starter](https://github.com/apache/shenyu/blob/befaa1b92d09962125e179063a5478af4196e8ee/shenyu-spring-boot-starter/shenyu-spring-boot-starter-plugin/shenyu-spring-boot-starter-plugin-ai-proxy/src/main/java/org/apache/shenyu/springboot/starter/plugin/ai/proxy/AiProxyPluginConfiguration.java#L405-L423) adds an opt-in `anthropic-messages` protocol and `anthropic` provider with `shenyu.plugins.ai.proxy.anthropic.enabled=true`.

- Model selection follows the configured model, client model, then provider default. The provider applies any alias mapping afterward.
- Before sending, ShenYu checks the operation, streaming mode and payload against provider capabilities. For example, DeepSeek accepts function tools and JSON mode but rejects JSON schema output. An unsupported route or an unrepresentable Responses field such as `previous_response_id` on a Chat-only route returns HTTP 400 before any upstream call. Conversion warnings allow the request to proceed.
- Cross-protocol conversion limits a complete JSON response or the cumulative framed SSE data to 5 MiB. Conversion errors stop processing. Once output begins, a failure ends the stream. Upstream HTTP errors forwarded to the client keep their status and body. Missing or synthetic `usage` values cannot establish billable usage.

## Transport timeouts {#transport}

Set `shenyu.plugins.ai.proxy.transport` in the gateway's [application.yml](../../user-guide/property-config/gateway-property-config.md#ai-proxy). The AI Proxy starter uses its own HTTP client settings.

| Property | Default | Scope per attempt |
| --- | --- | --- |
| `connect-timeout` | `30s` | From the start of a new TCP connection until it connects. |
| `response-header-timeout` | `30s` | From starting the HTTP exchange until upstream headers arrive, including connection setup. |
| `streaming-idle-timeout` | `60s` | From body subscription to the first chunk, then between chunks. Each chunk resets it. |
| `total-stream-duration` | `10m` | From body subscription until completion, regardless of chunk frequency. |
| `max-response-bytes` | `0` | Cumulative upstream body bytes. Zero removes the transport limit. The conversion limit still applies. |

For example, a stream sending a chunk every 45 seconds stays within the idle timeout. A 65-second pause ends it. Even a busy stream can reach the shared five-minute request deadline before the ten-minute body limit. Client cancellation stops the upstream read.

## Retries and fallback {#retry}

Set `shenyu.plugins.ai.proxy.retry` in [application.yml](../../user-guide/property-config/gateway-property-config.md#ai-proxy). A replay sends the request again, either to the same provider or to a configured fallback. Both paths share `request-deadline` (`5m`), including attempts, waits and response consumption. **After the first response bytes reach the client, ShenYu allows neither retry nor fallback.**

- HTTP 429, 5xx and selected transport failures can trigger up to `max-retries` (`3`) retries after the initial request, or `streaming-max-retries` (`1`) for streams. An eligible failure can then trigger one fallback attempt with zero retries. Setting retry counts to zero still permits fallback.
- For non-streaming requests, `initial-backoff` (`1s`) doubles up to `max-backoff` (`30s`) before `jitter-fraction` (`0.2`) adds up to 20%. Streams skip this backoff. A retry waits for the longer of this delay and `Retry-After` (seconds or HTTP date). An invalid value or a delay above `max-retry-after` (`60s`) stops the retry. For example, `Retry-After: 90` exceeds the default limit and stops the retry. The delay must fit within the remaining deadline. A direct switch to fallback skips the retry delay.

The three failure settings default to `CONSERVATIVE`. Use `replay.response-status` for HTTP errors, `replay.definite-transport` for connection timeouts and `replay.ambiguous-transport` when a header timeout or connection reset leaves upstream execution uncertain.

| Mode | When replay is allowed |
| --- | --- |
| `NEVER` | Block both retries and fallback. |
| `CONSERVATIVE` | Allow eligible statuses and definite failures. For ambiguous failures, block replay if `tools` or `functions` is nonempty or if `tool_choice` or `function_call` is `auto` or `required`. |
| `PROVIDER_DECLARED` | Require a replay-safe declaration from the target provider for the operation and apply the tool check to every failure. |

For example, if a tool can place an order, a second execution after a lost response could duplicate the order. Set `replay.operations.chat-completion: NEVER` to block replay even on HTTP 503. Operation overrides take precedence over failure settings and use the upstream operation after conversion. `chat-completion` covers native Chat and Responses converted to Chat. `response` covers native Responses.

## API Key Management

The aiProxy plugin supports managing proxy API keys through the ShenYu Admin interface. Each proxy API key is scoped to a specific Selector and maps to a real upstream API key.

### Admin Endpoints

Base path: `/selector/{selectorId}/ai-proxy-apikey`

| Method | Path                                                    | Description                        | Permission                      |
|--------|---------------------------------------------------------|------------------------------------|---------------------------------|
| POST   | `/selector/{selectorId}/ai-proxy-apikey`                | Create a proxy API key mapping     | `system:aiProxyApiKey:add`      |
| GET    | `/selector/{selectorId}/ai-proxy-apikey`                | List proxy API key mappings (paged) | `system:aiProxyApiKey:list`     |
| PUT    | `/selector/{selectorId}/ai-proxy-apikey/{id}`           | Update a proxy API key mapping     | `system:aiProxyApiKey:edit`     |
| POST   | `/selector/{selectorId}/ai-proxy-apikey/batchDelete`    | Batch delete mappings              | `system:aiProxyApiKey:delete`   |
| POST   | `/selector/{selectorId}/ai-proxy-apikey/batchEnabled`   | Batch enable or disable mappings   | `system:aiProxyApiKey:disable`  |

### Query Parameters (GET)

| Parameter      | Required | Description                      |
|----------------|----------|----------------------------------|
| `currentPage`  | Yes      | Page number                      |
| `pageSize`     | Yes      | Page size                        |
| `proxyApiKey`  | No       | Filter by proxy API key value    |

## Proxy API Key Authentication

When `proxyEnabled` is set to `true` in the Selector configuration, the plugin enforces API key authentication on all incoming requests.

### Request Header

Clients must include the following header:

```
X-API-KEY: <proxy-api-key>
```

### Authentication Behavior

| Scenario                                         | HTTP Status       | Description                                                                                          |
|--------------------------------------------------|-------------------|------------------------------------------------------------------------------------------------------|
| `X-API-KEY` header present and valid             | 200               | Request forwarded; real upstream API key substituted transparently                                   |
| `X-API-KEY` header missing                       | 401 Unauthorized  | Request rejected                                                                                     |
| `X-API-KEY` header present but invalid           | 401 Unauthorized  | Request rejected                                                                                     |

> **Note:** When proxy mode is enabled, the real upstream API key is never exposed to the client. The plugin resolves the mapping internally and substitutes the real key before forwarding the request to the LLM provider.
