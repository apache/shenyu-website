---
title: 敏感词插件
keywords: ["sensitiveWord", "AI", "Redis"]
description: 配置 Apache ShenYu 2.7.2 的请求体敏感词检查。
---

## 概述

在 ShenYu 2.7.2 中，`sensitiveWord` 按字面匹配请求体中的词条。命中后，网关会在转发到上游前拒绝请求，默认返回的 ShenYu 结果中包含 `code: 403`。该插件只检查请求。如需对请求或响应中的个人信息脱敏或审计，请参见[个人信息检测](./pii-detection.md)。

插件先搜索原始文本。若未命中，且请求体是 JSON 对象或数组，插件还会检查解码后的字符串值，包括 Unicode 转义字符。第二轮检查跳过字段名，只对字符串解码一次，遇到解析错误或达到 64 层嵌套上限时停止。

## 启用插件

新安装时使用 [2.7.2 数据库初始化脚本](https://github.com/apache/shenyu/tree/v2.7.2/db/init)。从 2.7.1 升级时，执行[对应数据库的 2.7.1-upgrade-2.7.2 脚本](https://github.com/apache/shenyu/tree/v2.7.2/db/upgrade)。确认 Admin 中能看到 `sensitiveWord` 及其五个规则字段。

2.7.2 网关已包含该 Starter。自定义网关需添加以下依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-ai-sensitive-word</artifactId>
    <version>2.7.2</version>
</dependency>
```

Starter 默认加载。若之前禁用了它，请将 `shenyu.plugins.sensitive-word.enabled` 设为 `true`。在 Admin 中启用 `sensitiveWord`，并在插件配置中设置 Redis 连接。

```json
{
  "mode": "standalone",
  "url": "localhost:6379",
  "database": 0
}
```

地址应能被网关访问。Redis 启用认证时，还需配置 `password`。ShenYu 未内置通用词库，词条由部署方提供。

## 规则配置

为测试路由创建[选择器和规则](../../user-guide/admin-usage/selector-and-rule.md)，在规则 handle 中指定词库和失败处理方式。

| 字段 | 默认值 | 含义 |
| --- | --- | --- |
| `redisKey` | `shenyu:sensitive:words` | 保存词条的 Redis 集合键。 |
| `refreshIntervalSeconds` | `300` | 词库缓存有效期，单位为秒。`0` 或负数表示每次检查都刷新。 |
| `words` | 空 | 以逗号或换行分隔的规则内词条，与 Redis 集合合并使用。 |
| `failClosed` | `false` | 设为 `true` 时，无法检查就拒绝请求。 |
| `maxBodySize` | `0` | 请求体检查上限。`0` 表示取消规则限制，编解码器的限制仍然生效。 |

```json
{
  "redisKey": "shenyu:sensitive:words",
  "refreshIntervalSeconds": 300,
  "words": "blocked-example",
  "failClosed": true,
  "maxBodySize": 1048576
}
```

## 验证两个词条来源

发送第一条请求前，在上述测试 Redis 实例的集合中添加一个词条。

```sh
redis-cli -n 0 SADD shenyu:sensitive:words sample-restricted
redis-cli -n 0 SMEMBERS shenyu:sensitive:words
```

设置 `Content-Type: application/json`，向匹配的路由分别发送以下请求体。

| 请求体 | 预期结果 |
| --- | --- |
| `{"input":"sample-restricted"}` | 命中 Redis 词条，ShenYu 返回结果码 `403`。 |
| `{"input":"sample-\u0072estricted"}` | 解码后命中同一 Redis 词条，ShenYu 返回结果码 `403`。 |
| `{"input":"blocked-example"}` | 命中规则内词条，ShenYu 返回结果码 `403`。 |
| `{"input":"sample-allowed"}` | 下一个插件收到原始请求体。 |

网关通过 `SMEMBERS` 读取集合，与规则的 `words` 合并后编译词库，按 `redisKey` 和 `words` 的组合缓存。缓存过期后的首次检查会读取 Redis 中的变更。更新规则会使新旧配置对应的词库缓存同时失效。

默认执行顺序为 `piiDetection`（196）、`sensitiveWord`（197）、`aiProxy`（199）。如果个人信息检测插件已将某段文本脱敏，敏感词插件看到的就是占位符。

## Redis 失败与请求拒绝

无法检查时，`failClosed: false` 记录警告并放行未检查的请求（fail-open），`failClosed: true` 拒绝请求并返回结果码 `403`（fail-closed）。只要命中词条，插件就会拒绝请求。拒绝响应会省略命中的词条，但服务端警告日志可能包含这些词条。

* **Redis 客户端尚未初始化。** 即使配置了 `words`，也会直接按失败策略处理。
* **Redis 读取失败。** 插件优先复用缓存的词库，即使缓存已过期。没有缓存时，仅检查规则内词条。两者都不可用时才按失败策略处理。成功读取空集合时，规则内词条仍然生效。
* **请求体过大。** 插件在缓冲前检查 `Content-Length` 声明的字节数，读取后再检查 Java 字符串长度。任一次检查发现超限都会触发失败策略。对于分块请求，第二次检查发生在缓冲之后，多字节文本的字符数可能小于实际字节数。

要验证两种失败策略，请使用尚无缓存的键和 `words` 为空的新规则。等客户端初始化完成后，让测试 Redis 实例暂时不可用。先将 `failClosed` 设为 `false`，再设为 `true`，分别发送上表中可放行的请求，预期第一次放行，第二次拒绝。

行为及默认值以 [v2.7.2 实现](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-plugin/shenyu-plugin-ai/shenyu-plugin-ai-sensitive-word) 和 [`SensitiveWordHandle`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-common/src/main/java/org/apache/shenyu/common/dto/convert/rule/SensitiveWordHandle.java) 为准。
