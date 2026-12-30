---
title: 个人信息检测插件
description: 使用 Apache ShenYu 2.7.2 对支持的 OpenAI 请求和响应中的个人信息进行拦截、脱敏或审计。
---

[ShenYu 2.7.2 的 `piiDetection` 插件](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-plugin/shenyu-plugin-ai/shenyu-plugin-ai-pii)检测 OpenAI 消息文本中的个人身份信息（PII）。可以指定检查请求、响应或两者，并为每种信息配置处理动作。如需按词库字面匹配请求体，请使用[敏感词插件](./ai-sensitive-word.md)。

## 转发前将邮箱脱敏

2.7.2 网关已包含 `org.apache.shenyu:shenyu-spring-boot-starter-plugin-ai-pii`。自定义网关需使用与网关版本一致的 Starter。除非将 `shenyu.plugins.pii-detection.enabled` 设为 `false`，否则 Starter 默认加载。

确认 Admin 中能看到 `piiDetection` 及其八个规则字段。[2.7.2 的 MySQL 初始化脚本](https://github.com/apache/shenyu/blob/v2.7.2/db/init/mysql/schema.sql#L2420-L2429)会注册这些记录。从 2.7.1 升级到 2.7.2 的脚本未包含这些记录，升级后需核对插件元数据。

在 Admin 中启用 `piiDetection`，为 `/v1/chat/completions` 等测试路由创建[选择器和规则](../../user-guide/admin-usage/selector-and-rule.md)。先使用下面的规则 handle。

```json
{
  "detectors": "EMAIL",
  "scope": "request",
  "defaultAction": "REDACT",
  "failClosed": true
}
```

设置 `Content-Type: application/json`，发送以下 JSON。依次修改 `defaultAction` 并重复发送请求，检查每种动作的结果。

```json
{
  "model": "demo",
  "messages": [{"role": "user", "content": "Reply to sample@example.invalid"}]
}
```

| `defaultAction` | 预期结果 |
| --- | --- |
| `REDACT` | 上游收到 `Reply to <EMAIL>`。占位符只表示类型，无法据此还原原文。 |
| `BLOCK` | 网关在转发前拒绝整个请求。默认的 ShenYu 结果中包含 `code: 403`，省略命中原文。拦截响应时则返回 HTTP 403。 |
| `AUDIT` | 上游收到原文。审计记录显示请求中命中一次 `EMAIL`。 |

默认的 `PiiAuditSink` 在日志中记录类型、次数、方向、动作和规则 ID，省略命中原文。注册自己的 `PiiAuditSink` Bean 即可将这些记录发送到自有存储系统。

## 同时检查请求和响应

下面的规则拦截身份证号、审计订单号，对其余启用的类型脱敏。多种类型命中同一段内容时，按 `BLOCK`、`REDACT`、`AUDIT` 的优先顺序执行最严格的动作。

```json
{
  "detectors": "EMAIL,PHONE_CN,NATIONAL_ID_CN,CREDIT_CARD",
  "customPatterns": "ORDER_ID=ORD-\\d{8,12}",
  "actions": "NATIONAL_ID_CN=BLOCK,ORDER_ID=AUDIT",
  "defaultAction": "REDACT",
  "scope": "request,response",
  "failClosed": true
}
```

让测试上游以 `Content-Type: application/json` 返回以下 JSON。客户端应看到 `ORD-12345678 for <EMAIL>`。审计记录会包含订单号的命中次数，省略订单号原文。

```json
{
  "choices": [{"message": {"role": "assistant", "content": "ORD-12345678 for sample@example.invalid"}}]
}
```

## 规则配置

| 规则字段 | 默认值 | 说明 |
| --- | --- | --- |
| `detectors` | 空 | 用逗号分隔内置类型。列表为空或没有可识别的类型时，启用全部内置检测器。 |
| `customPatterns` | 空 | 每行一条 `TYPE=REGEX`，名称应与内置类型区分。 |
| `actions` | 空 | 用逗号分隔的 `TYPE=ACTION`，覆盖默认动作。 |
| `defaultAction` | `REDACT` | 无单独配置时，将命中内容替换为 `<TYPE>`。无法识别的默认动作回退到 `REDACT`。 |
| `scope` | `request` | 可选 `request`、`response` 或 `request,response`。没有有效方向时回退到 `request`。 |
| `maxBodySize` | `1048576` | 每个方向的字节数上限。`0` 解除规则限制，负数回退到 1 MiB。 |
| `failClosed` | `false` | 设为 `true` 时，遇到不支持的模式或无法检查的内容就拒绝。 |
| `detectorTimeoutMs` | `500` | 同一方向的全部检测器和字段共享匹配时限，单位为毫秒。正则编译不计入时限。非正值回退到 `500`。 |

`EMAIL` 匹配邮箱地址。`PHONE_CN` 匹配 11 位中国大陆手机号，前后不能紧邻其他数字。`NATIONAL_ID_CN` 使用 MOD 11-2 校验码。`CREDIT_CARD` 要求连续 13 至 19 位数字、通过 Luhn 校验且数字不能全部相同。模式匹配可能漏检，请使用实际业务中的格式验证效果。

`customPatterns` 最多允许 32 个非空行。按 Java 的 UTF-16 代码单元计算，每条正则最多 2,048 个，整个字符串含换行符最多 32,768 个。重复和格式错误的行也计入数量。插件会跳过格式错误的条目，遇到无效正则、与内置类型重名的自定义类型或无法识别的覆盖动作时会告警并跳过该项。

超过任一上限时，插件拒绝整次更新，保留上次编译的策略。规则已配置但没有可用的编译策略时，即使设置了失败放行也会拒绝请求。清空 handle 会移除策略并停用该规则的检查。

## 检查哪些字段

| 协议 | 请求 | 响应 |
| --- | --- | --- |
| `openai-chat` | `messages[].content` 字符串或内容数组中各部分的 `text` | `choices[].message.content`，格式同请求 |
| `openai-responses` | `input` 字符串或 `input[]` 各项的 `content`、`content[].text` 或 `text` | `output[].content[].text`、字符串形式的 `content` 或各项的 `text` |

2.7.2 的检查范围不含工具调用参数、工具定义、二进制附件和无关字段。仅含图片的合法消息可能没有可供检查的文本。插件仅支持上表中的两种 OpenAI 协议。上游返回的 `error` 为非空对象时，插件原样转发错误响应。含 `"error": null` 的成功响应仍会接受检查。

**开发版差异。** [2.7.3-SNAPSHOT 的 `59c9f004` 实现](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23/shenyu-plugin/shenyu-plugin-ai/shenyu-plugin-ai-pii)还会提取受支持的文档和 UTF-8 文件中的文本，检查工具调用参数中的 JSON 值。工具定义仍在检查范围之外。该版本按请求路径、请求头提示、请求体结构的顺序识别协议。向 `/v1/responses` 发送聊天格式的请求体会触发失败策略。

## 无法检查时的行为

插件无法检查服务器发送事件（SSE）和 `Content-Encoding` 为非 `identity` 的请求体或响应体。默认的失败放行策略（fail-open）在跳过检查时记录警告。应将相应内容视为未经检查。

| 场景 | 失败放行（`failClosed: false`） | 失败拒绝（`failClosed: true`，fail-closed） |
| --- | --- | --- |
| 压缩请求 | 保留原始字节、`Content-Encoding` 和分帧头并转发。 | 在调用上游前拒绝，即使 `scope=response` 也如此。 |
| 检查范围内的 SSE 或压缩响应 | 原样转发字节和编码。 | 拒绝响应，返回 HTTP 403。 |
| `stream: true` 且 `scope=request,response` | 检查请求，跳过响应检查并告警。 | 在调用模型前拒绝。 |
| `stream: true` 且 `scope=response` | 跳过请求体读取。根据响应类型放行 SSE，检查受支持的 JSON。 | 读取请求体判断流式标记，在调用模型前拒绝。 |
| 载荷结构不受支持、检测超时或请求超出规则上限 | 跳过相应检查并放行。 | 拒绝请求或响应。 |

插件在 `maxBodySize` 限制内缓冲响应，接收完整后再检查。如果某个数据块导致超限，失败放行会立即依次转发已缓冲的前缀、触发超限的数据块和后续数据，跳过检查。失败拒绝会取消上游传输，在向客户端发送任何上游响应体字节之前返回 HTTP 403。

插件读取请求体时，还受独立的 `spring.codec.max-in-memory-size` 限制。触发该限制时，请求体已被消费，即使配置了失败放行也会拒绝请求。

## 插件顺序

默认执行顺序为 `piiDetection`（196）、`sensitiveWord`（197）、`aiProxy`（199）。敏感词插件看到的是请求脱敏后的占位符。请避免在同一流量上同时启用 `aiResponseTransformer`（66）和 `piiDetection`，因为前者可能替换整个响应体，覆盖脱敏结果。
