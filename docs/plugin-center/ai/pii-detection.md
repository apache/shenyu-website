---
title: PII Detection Plugin
description: Block, mask or audit personal information in supported OpenAI requests and responses with Apache ShenYu 2.7.2.
---

The [ShenYu 2.7.2 `piiDetection` plugin](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-plugin/shenyu-plugin-ai/shenyu-plugin-ai-pii) detects personally identifiable information (PII) in OpenAI message text. Choose an action for each type of identifier and which directions to check. For literal dictionary matches in request bodies, use [Sensitive Word](./ai-sensitive-word.md).

## Mask an email before forwarding

The 2.7.2 gateway includes `org.apache.shenyu:shenyu-spring-boot-starter-plugin-ai-pii`. Use the matching starter version in a custom gateway. It loads by default unless `shenyu.plugins.pii-detection.enabled` is `false`.

Check that Admin lists `piiDetection` and all eight rule fields. The [2.7.2 MySQL initialization script](https://github.com/apache/shenyu/blob/v2.7.2/db/init/mysql/schema.sql#L2420-L2429) registers them. The 2.7.1 to 2.7.2 upgrade scripts omit these entries, so verify the metadata after an upgrade.

Enable `piiDetection` in Admin. Create a [selector and rule](../../user-guide/admin-usage/selector-and-rule.md) for a test route such as `/v1/chat/completions` and use this rule handle.

```json
{
  "detectors": "EMAIL",
  "scope": "request",
  "defaultAction": "REDACT",
  "failClosed": true
}
```

Send the following JSON with `Content-Type: application/json`. Change `defaultAction` and repeat the request to check each outcome.

```json
{
  "model": "demo",
  "messages": [{"role": "user", "content": "Reply to sample@example.invalid"}]
}
```

| `defaultAction` | Expected result |
| --- | --- |
| `REDACT` | The upstream receives `Reply to <EMAIL>`. Each placeholder identifies a type and cannot be reversed. |
| `BLOCK` | The gateway rejects the entire request before forwarding. The default ShenYu result contains `code: 403` and omits the matched value. A blocked response returns HTTP 403. |
| `AUDIT` | The upstream receives the original text. The audit record reports one `EMAIL` match in the request. |

The default `PiiAuditSink` logs the type, count, direction, action and rule ID without the matched value. Register a `PiiAuditSink` bean to send these records to your own storage.

## Scan requests and responses

This rule blocks national ID matches, audits order numbers and masks other enabled types. When matches overlap, `BLOCK` takes precedence over `REDACT`, then `AUDIT`.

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

Have the test upstream return this JSON with `Content-Type: application/json`. The client should see `ORD-12345678 for <EMAIL>`. The audit sink records the order match without the order number.

```json
{
  "choices": [{"message": {"role": "assistant", "content": "ORD-12345678 for sample@example.invalid"}}]
}
```

## Rule configuration

| Rule field | Default | Meaning |
| --- | --- | --- |
| `detectors` | Empty | Comma-separated built-in types. An empty list or a list with no recognized types enables all built-ins. |
| `customPatterns` | Empty | One `TYPE=REGEX` per line. Use distinct names from the built-ins. |
| `actions` | Empty | Comma-separated `TYPE=ACTION` overrides. |
| `defaultAction` | `REDACT` | Replace a match with `<TYPE>` unless overridden. An unknown default falls back to `REDACT`. |
| `scope` | `request` | `request`, `response` or `request,response`. An unusable scope falls back to `request`. |
| `maxBodySize` | `1048576` | Bytes per direction. `0` removes the rule limit. Negative values fall back to 1 MiB. |
| `failClosed` | `false` | Set to `true` to reject unsupported or unscannable traffic. |
| `detectorTimeoutMs` | `500` | Milliseconds shared by all detectors and fields in each direction. The deadline covers matching only. Nonpositive values fall back to `500`. |

`EMAIL` matches email address patterns. `PHONE_CN` matches 11-digit mainland Chinese mobile numbers bounded by non-digits or the ends of the text. `NATIONAL_ID_CN` checks the MOD 11-2 checksum. `CREDIT_CARD` requires 13–19 consecutive digits, a valid Luhn checksum and at least two distinct digits. These patterns can miss identifiers, so test the formats you handle.

`customPatterns` accepts up to 32 nonblank lines, 2,048 Java UTF-16 code units per regex and 32,768 for the entire string, including line breaks. Duplicate and malformed lines count toward the entry limit. The plugin skips malformed entries and warns when skipping an invalid regex, a built-in name or an unknown action override.

Exceeding a limit rejects the entire update and retains the previous compiled policy. A configured rule with no compiled policy rejects traffic even in fail-open mode. Clearing the handle removes the policy and disables inspection for that rule.

## Which fields are checked

| Profile | Request | Response |
| --- | --- | --- |
| `openai-chat` | `messages[].content` as a string or the `text` of each content part | `choices[].message.content` in the same forms |
| `openai-responses` | `input` as a string or the text in `input[]` items (`content`, `content[].text` or `text`) | `output[].content[].text`, string `content` or item `text` |

In 2.7.2, tool arguments, tool definitions, binary attachments and unrelated fields are outside the scan. A valid image-only message can have no text to inspect. Support is limited to the two OpenAI profiles above. The plugin passes through upstream errors with a non-null `error` object and scans successful responses with `"error": null`.

**Development version.** The [2.7.3-SNAPSHOT implementation at `59c9f004`](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23/shenyu-plugin/shenyu-plugin-ai/shenyu-plugin-ai-pii) also extracts text from supported document and UTF-8 file parts and scans values in JSON tool call arguments. It still excludes tool definitions. This build resolves the request profile by path, then header hints, then body shape. A chat body sent to `/v1/responses` triggers the failure policy.

## Failure behavior

Server-sent events (SSE) and bodies with a `Content-Encoding` other than `identity` cannot be scanned. The default fail-open policy logs a warning when it skips inspection. Treat the affected content as unchecked.

| Condition | Fail-open (`failClosed: false`) | Fail-closed (`failClosed: true`) |
| --- | --- | --- |
| Compressed request | Forward the original wire bytes, `Content-Encoding` and framing headers. | Reject before calling the upstream, even for `scope=response`. |
| SSE or compressed response in scope | Pass through the original bytes and encoding. | Reject the response with HTTP 403. |
| `stream: true` with `scope=request,response` | Scan the request and skip response inspection with a warning. | Reject before calling the model. |
| `stream: true` with `scope=response` | Skip reading the request. Use the response content type to pass through SSE or scan supported JSON. | Read the request for the streaming flag and reject before calling the model. |
| Unsupported payload shape, detector timeout or request over the rule limit | Pass the affected body through unscanned. | Reject it. |

The plugin buffers a response up to `maxBodySize` and scans it when complete. If a chunk crosses the limit, fail-open immediately streams the buffered prefix, that chunk and the rest unscanned. Fail-closed cancels the upstream and returns HTTP 403 before sending any upstream body bytes.

When the plugin reads a request, the independent `spring.codec.max-in-memory-size` limit still applies. Exceeding this codec limit consumes the body and forces rejection even in fail-open mode.

## Plugin order

The default order is `piiDetection` (196), `sensitiveWord` (197), then `aiProxy` (199). The dictionary check sees any placeholders inserted during request redaction. Keep `aiResponseTransformer` (66) and `piiDetection` on separate traffic. The transformer can replace the entire response and overwrite the redaction.
