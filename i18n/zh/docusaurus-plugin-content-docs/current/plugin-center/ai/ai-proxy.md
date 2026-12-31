---
title: AiProxy 插件
keywords: ["AiProxy"]
description: AiProxy 插件
---

## 说明

在 ShenYu 2.7.2 中，`aiProxy` 插件将 Chat Completions 和 Responses 请求转发给模型服务商。命中的选择器决定客户端协议和上游配置。插件根据 `baseUrl` 和服务商原生协议对应的接口路径拼接上游地址。

如需在转发模型请求前创建请求上下文，或通过独立路由提供本地工具，请参阅[智能体网关](../agent-gateway/quick-start)。

## 插件配置

在 ShenYu Admin 中启用 `aiProxy`，将插件的 `config` 设为以下 JSON。请将占位符替换为真实的上游密钥。两个接口共用同一个基础地址。

```json
{
  "provider": "OpenAI",
  "baseUrl": "https://api.openai.com",
  "model": "gpt-4o-mini",
  "apiKey": "<upstream-api-key>"
}
```

创建两组[选择器和规则](../../user-guide/admin-usage/selector-and-rule.md)。在每个选择器下启用一条匹配条件相同的规则，规则的「处理」区域留空。下表展示了解码后的选择器 `handle`。如果表单中没有 `protocol` 字段，可通过 `PUT /selector/{id}` 将 `handle` 编码为 JSON 字符串，连同选择器的其他字段一起提交。

| 选择器和规则的匹配条件 | 选择器 `handle` | 效果 |
| --- | --- | --- |
| `uri startsWith /ai/proxy` | `{"maxTokens":128}` | 使用 Chat Completions，最多输出 128 个 token。 |
| `uri startsWith /ai/responses` | `{"protocol":"openai-responses"}` | 使用 Responses，沿用相同的服务商、模型和密钥。 |

也可以直接在选择器的「处理」区域填写上游配置。通过规则覆盖配置的方案仍处于提议阶段，详见 [apache/shenyu#8127](https://github.com/apache/shenyu/issues/8127)。

![aiProxy 选择器「处理」区域中的上游配置](/img/shenyu/plugin/ai-proxy/ai-proxy-selector-zh.png)

每个请求使用独立的插件配置副本。选择器中非 `null` 的值优先，包括省略字段时自动填入的 `temperature=0.8`、`stream=false` 和 `protocol=openai-chat`。如需更改，请在选择器中显式设置。每次更新会整体替换插件默认配置。配置为空白、`null`、`{}`，或停用、删除插件时，原有默认配置都会清空。

## API 调用

向第一个选择器发送 Chat 请求。即使客户端传入不同的 `model`，网关也会使用配置的模型。

```bash
curl 'http://localhost:9195/ai/proxy/v1/chat/completions' \
  -H 'Content-Type: application/json' \
  -d '{"model":"client-alias","messages":[{"role":"user","content":"Say hello."}]}'
```

向第二个选择器发送流式 Responses 请求。客户端显式传入的 `stream` 会覆盖配置的默认值。设为 `false` 时返回单个 JSON 响应，设为 `true` 时返回服务器发送事件（SSE）。

```bash
curl -N 'http://localhost:9195/ai/responses' \
  -H 'Content-Type: application/json' \
  -d '{"input":"Say hello.","stream":true}'
```

## 协议选择 {#protocol-selection}

ShenYu 优先使用服务商原生支持的协议。跨协议调用需要注册对应方向的转换器，并由支持目标协议的服务商实现发送请求。[2.7.2 starter](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-spring-boot-starter/shenyu-spring-boot-starter-plugin/shenyu-spring-boot-starter-plugin-ai-proxy/src/main/java/org/apache/shenyu/springboot/starter/plugin/ai/proxy/AiProxyPluginConfiguration.java) 提供以下路由。

| 客户端 `protocol` | 服务商 | 原生协议和接口路径 | 转换方式 |
| --- | --- | --- | --- |
| `openai-chat`（默认） | `OpenAI` 或仅支持 Chat 的服务商 | `openai-chat`，Chat 接口 | 原生 Chat |
| `openai-responses` | `OpenAI` | `openai-responses`，`/v1/responses` | 原生 Responses |
| `openai-responses` | 仅支持 Chat 的服务商 | `openai-chat`，Chat 接口 | 将 `input` 转成 `messages`，再将成功返回的 JSON 或 SSE 转回 Responses。 |

仅支持 Chat 的服务商包括 `OpenAICompatible`、`ALiYun`、`OpenAPI`、`Moonshot` 和 `DeepSeek`。Chat 接口路径通常是 `/v1/chat/completions`，其中 DeepSeek 在基础地址后拼接 `/chat/completions`。2.7.2 需要通过扩展才能原生对接 Claude 或 Gemini。[2.7.3-SNAPSHOT starter](https://github.com/apache/shenyu/blob/befaa1b92d09962125e179063a5478af4196e8ee/shenyu-spring-boot-starter/shenyu-spring-boot-starter-plugin/shenyu-spring-boot-starter-plugin-ai-proxy/src/main/java/org/apache/shenyu/springboot/starter/plugin/ai/proxy/AiProxyPluginConfiguration.java#L405-L423) 新增了可选的 `anthropic-messages` 协议和 `anthropic` 服务商，可通过 `shenyu.plugins.ai.proxy.anthropic.enabled=true` 启用。

- 模型优先级从高到低依次为网关配置的模型、客户端指定的模型、服务商默认模型。选定后再应用服务商的别名映射。
- 转发前，ShenYu 会根据服务商声明的能力校验操作、流式模式和请求内容。例如，DeepSeek 支持函数工具和 JSON 模式，但会拒绝 JSON Schema 输出。若协议组合不受支持，或转换会丢失关键信息（如将带 `previous_response_id` 的请求转给仅支持 Chat 的服务商），网关会在调用上游前返回 HTTP 400。仅产生警告时会继续转发。
- 跨协议转换时，完整 JSON 响应或累计完成分帧的 SSE 数据上限为 5 MiB。转换失败时停止处理，若已开始输出则终止流。转发给客户端的上游 HTTP 错误保留原状态码和响应体。缺失或合成的 `usage` 无法作为准确计费的依据。

## 传输超时 {#transport}

在网关的 [application.yml](../../user-guide/property-config/gateway-property-config.md#ai-proxy) 中配置 `shenyu.plugins.ai.proxy.transport`。AI Proxy starter 使用独立的 HTTP 客户端配置。

| 属性 | 默认值 | 每次请求尝试的作用范围 |
| --- | --- | --- |
| `connect-timeout` | `30s` | 从开始新建 TCP 连接到连接建立。 |
| `response-header-timeout` | `30s` | 从发起 HTTP 请求到收到上游响应头，包括建连时间。 |
| `streaming-idle-timeout` | `60s` | 从订阅响应体到收到第一块数据，此后每收到一块数据就重新计时。 |
| `total-stream-duration` | `10m` | 从订阅响应体到接收完成，收到数据不会重置计时。 |
| `max-response-bytes` | `0` | 上游响应体的累计字节数。设为零时传输层不限大小，转换上限仍然生效。 |

例如，每 45 秒发送一块数据的流可以持续传输，停顿 65 秒则会触发空闲超时。即使持续有数据，默认 5 分钟的请求总时限也会先于 10 分钟的响应体时限生效。客户端取消请求时，网关会停止读取上游响应。

## 重试与回退 {#retry}

在 [application.yml](../../user-guide/property-config/gateway-property-config.md#ai-proxy) 中配置 `shenyu.plugins.ai.proxy.retry`。向同一服务商重试和向备用上游回退都会重新发送请求，统称为回放。所有尝试、等待和响应读取共用 `request-deadline`（默认 `5m`）。**一旦向客户端发出首批响应数据，网关就会禁止重试和回退。**

- 对于 HTTP 429、5xx 和部分传输故障，首次调用后最多重试 `max-retries`（默认 `3`）次，流式请求最多重试 `streaming-max-retries`（默认 `1`）次。若故障允许回退，之后还可调用一次备用上游，该次调用不再重试。将重试次数设为零仍允许回退。
- 非流式请求的退避时间从 `initial-backoff`（默认 `1s`）开始翻倍，达到 `max-backoff`（默认 `30s`）后停止增长，再按 `jitter-fraction`（默认 `0.2`）增加最多 20% 的随机延迟。流式请求跳过这段退避。重试时取退避时间与 `Retry-After`（秒数或 HTTP 日期）中的较大值。该响应头无效或超过 `max-retry-after`（默认 `60s`）时停止重试。例如，`Retry-After: 90` 超过默认上限，会停止重试。等待时间还必须短于剩余的请求时限。直接回退到备用上游时会跳过重试等待。

三类故障的默认模式均为 `CONSERVATIVE`。HTTP 错误使用 `replay.response-status`，连接超时使用 `replay.definite-transport`。等待响应头超时或连接重置时，上游可能已经执行了请求，此时使用 `replay.ambiguous-transport`。

| 模式 | 回放条件 |
| --- | --- |
| `NEVER` | 禁止重试和回退。 |
| `CONSERVATIVE` | 允许对符合条件的状态码和确定性故障进行回放。若无法确定上游是否已执行请求，则检查工具字段。`tools` 或 `functions` 非空、`tool_choice` 或 `function_call` 为 `auto` 或 `required` 时禁止回放。 |
| `PROVIDER_DECLARED` | 要求目标服务商声明该操作可安全回放，并对所有故障执行上述工具检查。 |

例如，工具可以下单时，响应丢失后再次执行可能造成重复下单。设置 `replay.operations.chat-completion: NEVER` 后，即使收到 HTTP 503 也会禁止回放。按操作指定的模式优先于按故障类型指定的模式，操作以转换后的上游请求为准。`chat-completion` 涵盖原生 Chat 和转为 Chat 的 Responses 请求，`response` 适用于原生 Responses。

## Proxy API Key 管理

`aiProxy` 插件支持在 ShenYu Admin 中维护代理 API Key。每个代理 API Key 绑定到指定选择器，并映射到真实上游 API Key。

管理接口基础路径为 `/selector/{selectorId}/ai-proxy-apikey`：

| 方法 | 路径 | 说明 | 权限 |
| --- | --- | --- | --- |
| `POST` | `/selector/{selectorId}/ai-proxy-apikey` | 创建代理 API Key 映射 | `system:aiProxyApiKey:add` |
| `GET` | `/selector/{selectorId}/ai-proxy-apikey` | 分页查询代理 API Key 映射 | `system:aiProxyApiKey:list` |
| `PUT` | `/selector/{selectorId}/ai-proxy-apikey/{id}` | 更新代理 API Key 映射 | `system:aiProxyApiKey:edit` |
| `POST` | `/selector/{selectorId}/ai-proxy-apikey/batchDelete` | 批量删除映射 | `system:aiProxyApiKey:delete` |
| `POST` | `/selector/{selectorId}/ai-proxy-apikey/batchEnabled` | 批量启用或禁用映射 | `system:aiProxyApiKey:disable` |

当选择器配置中的 `proxyEnabled` 为 `true` 时，请求必须携带代理 API Key：

```text
X-API-KEY: <proxy-api-key>
```

代理模式开启后，真实上游 API Key 不会暴露给客户端。插件会在转发前根据代理 API Key 查找真实 API Key 并完成替换。
