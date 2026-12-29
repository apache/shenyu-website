---
title: 结构化结果过滤
sidebar_label: 结果过滤
sidebar_position: 5
description: 从已经验证的智能体网关结构化结果中删除指定对象字段。
---

请使用 [2.7.3-SNAPSHOT 开发版源码](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)和 [HTTP 工具示例](./http-tools)。网关会从 `structuredContent` 删除指定的对象字段，并重新生成每份通过校验的 JSON 文本副本。此功能不能自动识别个人信息、对任意文本脱敏或防止提示注入。相同的值如果出现在其他路径，仍然可见。

## 同时删除两份结果中的字段

把以下属性合并到规则已有的 `mcp` 对象中，保留 `allowedTools` 和 `httpTools`。

```json
{"structuredContentRemovals":{"order_lookup":["/body/internalNote"]}}
```

再次调用 `order_lookup`。原始对象为 `{"httpStatus":200,"body":{"status":"shipped","internalNote":"test"}}` 时，检查 `result` 中的以下两个字段。将 `content[0].text` 解析成 JSON，应得到与过滤后完全相同的对象。

```json
{
  "structuredContent": {"httpStatus":200,"body":{"status":"shipped"}},
  "content": [
    {"type":"text","text":"{\"httpStatus\":200,\"body\":{\"status\":\"shipped\"}}"}
  ]
}
```

## 用 JSON Pointer 指定字段

每个键都必须与 `allowedTools` 中的完整工具名精确匹配。假设已经注册 `crm.profile` 并[授权](./security)，下面的规则会删除一个顶层字段和第一位客户的一个字段。

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["crm.profile"],
    "structuredContentRemovals": {
      "crm.profile": ["/internalNote", "/customers/0/privateNote"]
    }
  }
}
```

路径以 `structuredContent` 为起点。用 `~0` 表示 `~`，用 `~1` 表示 `/`。可以通过数组下标访问对象字段，但不能删除根对象或数组元素。可选字段缺失时会跳过这条路径，即使缺少的是中间字段。尝试在标量值上继续访问子字段会导致过滤失败。每条规则最多配置 32 个工具，每个工具最多 32 条路径，总计最多 128 条路径。每条路径最多 512 个字符、16 段。

## 验证过滤失败时的响应

启用过滤后，包括业务错误在内的每个结果都需要一个结构化对象。`content` 最多包含 32 个文本块，每个块都必须是该对象的完整 JSON 副本。可以让测试服务返回部分副本或普通文本来验证。网关会拒绝无法核对的文本、媒体、内容块注解、非空元数据和未知扩展字段。此时返回 HTTP 502 / JSON-RPC `-32024`（`Tool result filtering failed`），即使规则配置了 SSE，也会以 JSON 返回错误。网关不会返回原始结果或仅完成部分过滤的结果，也不会重试工具调用。

`tools/list` 仍然提供远程服务声明的 `outputSchema`。网关在调用前编译 Schema，在编码前校验过滤后的结果。删除必填字段也会返回上述 502 错误。仅支持不含引用的 Draft 2020-12 子集，最多 512 个 Schema 节点、16 层和 65,536 个字符。引用、正则表达式和不支持的断言无法通过校验。网关不会获取外部 Schema。

每个请求使用自己的规则快照。缺少过滤配置或配置为空时，网关按原有方式处理结果。
