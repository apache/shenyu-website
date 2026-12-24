---
title: AiPrompt 插件
keywords: ["aiPrompt"]
description: aiPrompt 插件
---

## 说明

**aiPrompt** 插件用于在转发请求之前，向请求中动态注入预设的提示词内容（例如 system 角色消息或上下文信息）。当配置了 aiPrompt 的请求到达网关时，插件会先把指定的提示词文本添加到请求体中（例如在消息列表开头插入一条 **system** 消息）。这适用于统一上下文控制或预设角色，例如自动为每个请求添加“你是一个翻译助手”的 system 提示词。与 aiProxy 搭配使用时，主要用于增强提示词。

## 插件配置

在 ShenYu Admin 界面中，需要先创建一个**选择器**，再创建一个**规则**。选择器用于匹配传入的请求（例如按路径、请求头等），规则用于配置插件参数或转发目标。关于选择器和规则的更多内容，请参考[选择器和规则管理](../../user-guide/admin-usage/selector-and-rule)。

配置 aiPrompt 时，需要注意：

- **选择器**：定义要匹配的请求。例如，将 `Pattern` 设置为 `/**` 以匹配所有请求，或指定某个特定路由。
- **规则**：在规则级别指定插件参数：
    - `prepend`：**前置提示词内容。** 该文本会插入到用户原始消息之前，作为发送给 LLM 的第一条消息。通常用于注入全局 system 指令或上下文，例如“你是一个翻译助手，请将用户输入翻译成英文。”
    - `preRole`：**前置提示词的角色。** 设置 `prepend` 消息的 `role` 字段（可选值与 OpenAI Chat API 相同）。
    - `append`：**后置提示词内容。** 添加在用户消息之后的文本。
    - `postRole`：**后置提示词的角色。** 设置 `append` 消息的 `role` 字段。

以下是在 Admin 界面中配置 aiPrompt 插件的示例截图：

![](/img/shenyu/plugin/ai-prompt/ai-prompt-selector-zh.png)

![](/img/shenyu/plugin/ai-prompt/ai-prompt-rule-zh.png)

> **注意：** aiPrompt 插件依赖 aiProxy。在典型的请求流程中，应先应用 **AiPrompt**（如果需要注入提示词），然后按需应用 **AiTokenLimiter** 进行 token 计数/限流，最后通过 **AiProxy** 将请求转发到大模型服务。在“插件管理”的顺序中，请确保 **AiTokenLimiter** 的 **sort** 值**小于** **AiProxy** 且**大于** **AiPrompt**。

## API 调用

启用 aiProxy 插件后，可以向 ShenYu 网关发送请求（例如通过 Postman），通过代理获取大模型响应：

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

![](/img/shenyu/plugin/ai-prompt/ai-prompt-api.png)
