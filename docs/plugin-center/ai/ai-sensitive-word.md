---
title: Sensitive Word Plugin
keywords: ["sensitiveWord", "AI", "Redis"]
description: Configure request-body sensitive-word inspection in Apache ShenYu 2.7.2.
---

## Overview

In ShenYu 2.7.2, `sensitiveWord` rejects a request when its body contains a literal dictionary entry. The default ShenYu result carries `code: 403` and the request stops before the upstream. The plugin checks requests only. For masking or auditing identifiers in requests and responses, see [PII detection](./pii-detection.md).

The plugin searches the raw text first. If it finds no match in a JSON object or array, it also checks decoded string values, including Unicode escapes. This second pass skips member names, decodes strings once and stops at a parsing error or the 64-level nesting limit.

## Enable the plugin

For a new installation, use the [2.7.2 database initialization scripts](https://github.com/apache/shenyu/tree/v2.7.2/db/init). When upgrading from 2.7.1, apply the [2.7.1-upgrade-2.7.2 script for your database](https://github.com/apache/shenyu/tree/v2.7.2/db/upgrade). Check that Admin lists `sensitiveWord` and its five rule fields.

The 2.7.2 gateway includes the starter. For a custom gateway, add the following dependency.

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-ai-sensitive-word</artifactId>
    <version>2.7.2</version>
</dependency>
```

The starter loads by default. If you disabled it, set `shenyu.plugins.sensitive-word.enabled` to `true`. In Admin, enable `sensitiveWord` and set the plugin-level Redis connection.

```json
{
  "mode": "standalone",
  "url": "localhost:6379",
  "database": 0
}
```

Use an address reachable from the gateway and configure `password` when Redis requires authentication. Each deployment supplies its own dictionary. ShenYu ships no default word list.

## Rule configuration

Create a [selector and rule](../../user-guide/admin-usage/selector-and-rule.md) for a test route. The rule handle selects the dictionary and sets the failure policy.

| Field | Default | Meaning |
| --- | --- | --- |
| `redisKey` | `shenyu:sensitive:words` | Redis set containing dictionary words. |
| `refreshIntervalSeconds` | `300` | Cache lifetime in seconds. `0` or a negative value refreshes on every scan. |
| `words` | Empty | Comma- or newline-separated words to merge with the Redis set. |
| `failClosed` | `false` | Set to `true` to reject requests when inspection is unavailable. |
| `maxBodySize` | `0` | Request scan limit. `0` removes the rule limit. Codec limits still apply. |

```json
{
  "redisKey": "shenyu:sensitive:words",
  "refreshIntervalSeconds": 300,
  "words": "blocked-example",
  "failClosed": true,
  "maxBodySize": 1048576
}
```

## Try the two sources

Before the first request, add one member to the set on the test Redis instance above.

```sh
redis-cli -n 0 SADD shenyu:sensitive:words sample-restricted
redis-cli -n 0 SMEMBERS shenyu:sensitive:words
```

Send each JSON body to the matching route with `Content-Type: application/json`.

| Request body | Expected result |
| --- | --- |
| `{"input":"sample-restricted"}` | Redis match. ShenYu returns code `403`. |
| `{"input":"sample-\u0072estricted"}` | The decoded string matches the same Redis member. ShenYu returns code `403`. |
| `{"input":"blocked-example"}` | Rule-local match. ShenYu returns code `403`. |
| `{"input":"sample-allowed"}` | The next plugin receives the original body. |

The gateway reads the set with `SMEMBERS` and compiles its union with `words`. It caches the result by `redisKey` and `words`. The first scan after expiry picks up Redis changes. A rule update invalidates the cached dictionaries for both the old and new settings.

The default order is `piiDetection` (196), `sensitiveWord` (197), then `aiProxy` (199). If PII detection masks a value first, the dictionary check sees its placeholder.

## Redis failures and request rejection

When inspection is unavailable, `failClosed: false` logs a warning and forwards the request unscanned (fail-open). `failClosed: true` rejects it with code `403` (fail-closed). A dictionary match always rejects the request. The rejection omits the matched words, but server warnings can include them.

* **Redis client still initializing.** The failure policy applies even if `words` is set.
* **Redis read failed.** The plugin reuses the cached dictionary, even if expired. With no cache, it checks rule-local words alone. The failure policy applies only if neither is available. A successful read of an empty set still allows rule-local matching.
* **Request too large.** The plugin checks `Content-Length` in bytes before buffering and Java string length after reading. Either check can trigger the failure policy. For chunked requests, the second check happens after buffering and can undercount multibyte text relative to its byte size.

To test both failure modes, use a fresh rule with an uncached key and empty `words`. Make the test Redis instance unavailable after the client initializes, then send the allowed example with `failClosed` set to `false` and again with `true`. Expect forwarding first and rejection second.

Behavior and defaults are defined by the [v2.7.2 implementation](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-plugin/shenyu-plugin-ai/shenyu-plugin-ai-sensitive-word) and [`SensitiveWordHandle`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-common/src/main/java/org/apache/shenyu/common/dto/convert/rule/SensitiveWordHandle.java).
