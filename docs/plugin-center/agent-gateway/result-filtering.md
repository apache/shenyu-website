---
title: Structured result filtering
sidebar_label: Result filtering
sidebar_position: 5
description: Remove selected object fields from verified Agent Gateway structured results.
---

Use the [2.7.3-SNAPSHOT development source](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23) and the [HTTP tool example](./http-tools). A plan removes named object fields from `structuredContent` and rebuilds every verified JSON text copy. It cannot detect PII, redact arbitrary text or prevent prompt injection. Values duplicated under other paths remain visible.

## Remove a field from both copies

Merge this property into the Rule's existing `mcp` object. Keep `allowedTools` and `httpTools` in place.

```json
{"structuredContentRemovals":{"order_lookup":["/body/internalNote"]}}
```

Call `order_lookup` again. For the original `{"httpStatus":200,"body":{"status":"shipped","internalNote":"test"}}`, verify these two fields in `result`. Parsing `content[0].text` should produce exactly the filtered object.

```json
{
  "structuredContent": {"httpStatus":200,"body":{"status":"shipped"}},
  "content": [
    {"type":"text","text":"{\"httpStatus\":200,\"body\":{\"status\":\"shipped\"}}"}
  ]
}
```

## Choose JSON Pointers

Each key must exactly match a name in `allowedTools`. For example, if the registered `crm.profile` tool is [authorized](./security), this Rule removes a top-level field and a field on the first customer.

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

Paths start at `structuredContent`. Escape `~` as `~0` and `/` as `~1`. An array index may lead to an object field. Deleting the root or an array element is forbidden. A missing optional field, even partway through a path, is a no-op. Traversing a scalar fails. A Rule supports 32 tools, 32 paths per tool and 128 paths total. Each path accepts up to 512 characters and 16 segments.

## Check a rejected result

With filtering active, every result, including a business error, needs a structured object. `content` may hold up to 32 text blocks, each a complete JSON copy of that object. Try returning a partial copy or free text from a test server. Opaque text, media, block annotations, nonempty metadata and unknown extensions are refused. The public response is HTTP 502 / JSON-RPC `-32024` (`Tool result filtering failed`), in JSON even for an SSE Rule. No raw or partially filtered result is sent, and the gateway never retries the tool.

`tools/list` keeps the advertised remote `outputSchema`. The gateway compiles the schema before execution and validates the filtered result before encoding. Deleting a required field fails with the same 502. Support is limited to reference-free Draft 2020-12, 512 schema nodes, 16 levels and 65,536 aggregate characters. References, regex patterns and unsupported assertions fail validation. The gateway never fetches external schemas.

Each request captures its Rule snapshot. Absent or empty plans preserve the original result handling.
