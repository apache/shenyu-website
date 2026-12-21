---
title: AiPrompt 插件
keywords: ["aiPrompt", "提示词"]
description: 在网关转发请求之前，使用 aiPrompt 插件为大模型请求添加预设消息。
---

## 插件说明

如果多个应用需要使用相同的系统提示词，可以在网关上统一配置 `aiPrompt`。例如，翻译服务可以给每次请求加上一条“你是翻译助手，请把用户输入翻译成中文”的系统消息。客户端只需要发送待翻译的内容。

`aiPrompt` 在 `aiProxy` 转发请求之前修改请求体中的 `messages` 列表。原有消息的相对顺序保持不变。

## 插件配置

在 ShenYu Admin 中，先创建[选择器和规则](../../user-guide/admin-usage/selector-and-rule)。选择器决定哪些请求需要添加提示词。可以按路径或请求头匹配。若只对翻译服务生效，请指定对应路径。路径模式 `/**` 会匹配所有路径。

![在选择器中设置匹配条件](/img/shenyu/plugin/ai-prompt/ai-prompt-selector-zh.png)

在规则中配置提示词及其角色。

| 字段 | 作用 |
| --- | --- |
| `prepend` | 在原有消息之前插入的提示词，适合设置统一的系统指令或上下文。 |
| `preRole` | 前置消息的 `role`，例如 `system`。角色取值与 OpenAI Chat API 一致。 |
| `append` | 追加到原有消息之后的提示词。 |
| `postRole` | 后置消息的 `role`。 |

![配置前置和后置提示词](/img/shenyu/plugin/ai-prompt/ai-prompt-rule-zh.png)

`aiPrompt` 依赖 [aiProxy](./ai-proxy)。如果还启用了 [aiTokenLimiter](./ai-token-limiter)，请在“插件管理”中按以下顺序设置从小到大的 `sort` 值。

1. `aiPrompt` 添加提示词。
2. `aiTokenLimiter` 在转发前检查用量限制，并在收到响应后记录输出 token。
3. `aiProxy` 将请求转发给大模型服务。

## 调用示例

启用并配置好插件后，向网关发送一条用户消息。

```bash
curl --location --request POST 'http://localhost:9195/ai/proxy/v1/chat/completions' \
  --header 'Content-Type: application/json' \
  --data-raw '{
    "model": "gpt-4o-mini",
    "messages": [
      {
        "role": "user",
        "content": "I bloom amidst slaughter, like a flower at dawn."
      }
    ]
  }'
```

使用上面的翻译助手配置时，大模型会先收到系统指令，再收到请求中的英文句子。

![通过网关调用大模型的响应示例](/img/shenyu/plugin/ai-prompt/ai-prompt-api.png)
