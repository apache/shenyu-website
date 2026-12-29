---
title: 实例诊断
description: 打开指定 ShenYu 实例的监控页面，并从目标网关下载诊断包。
---

**仅适用于开发版。** 示例基于 `2.7.3-SNAPSHOT` 的 [ShenYu `59c9f00`](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)。使用前请核对 Admin 和网关各自的构建版本。

| 排查问题 | 查看位置 |
| --- | --- |
| 客户端或网关上次何时上报心跳？ | 在[实例管理](../user-guide/admin-usage/instance.md)中查看心跳。即使心跳正常，也需要单独确认路由是否可用。 |
| 故障期间发生了什么？ | 通过 Admin 生成的链接，在已有的可观测平台上查询指标、日志和调用链。 |
| 目标网关当前的运行状态如何？ | 直接从该网关下载 ZIP 诊断包。网关收到请求后，在配置的限制内按需采集。 |

## 打开实例的监控页面 {#admin-links}

在 Admin 的 `application.yml` 中配置链接模板，按实际平台修改地址和查询参数。请勿在模板中填写凭据，包括查询字符串。Admin 在本地生成链接，遥测数据由各平台存储，访问权限也由各平台独立校验。

```yaml
shenyu:
  observability:
    metrics-url-template: 'https://metrics.example.org/d/gw?var-namespace={namespace}&var-instance={instanceIp}:{instancePort}&from={startTime}&to={endTime}'
    logs-url-template: 'https://logs.example.org/search?ip={instanceIp}&from={startTimeIso}&to={endTimeIso}'
    trace-url-template: 'https://traces.example.org/search?service={instanceType}&ip={instanceIp}&boot={bootTime}&from={startTime}&to={endTime}'
```

用实例记录的 `id` 请求 `GET /instance/{id}/diagnostics`。Admin 账号需要 `system:instance:edit` 权限。将 `ADMIN_URL` 设为 Admin 的基础地址，`ADMIN_TOKEN` 设为其访问令牌。请把 `instance-1` 和示例时间替换为目标实例 ID 和故障时间范围。

```bash
curl -fsS -H "X-Access-Token: $ADMIN_TOKEN" \
  "$ADMIN_URL/instance/instance-1/diagnostics?startTime=1700000100000&endTime=1700000200000" |
  jq '.data | {instanceKey, startTime, endTime, links}'
```

两个参数均为可选的 Unix 毫秒时间戳，非正值按省略处理。`endTime` 默认为当前时间。`startTime` 默认取结束时间往前 15 分钟与实例启动时间中较晚的一个。若开始时间晚于结束时间，Admin 会将开始时间调整为结束时间。

假设 `bootstrap` 实例的地址为 `10.0.0.1:9195`，命名空间为 `prod/eu`，启动时间为 `1700000000000`，则 `data.links` 的第一项如下。

```json
{
  "type": "METRICS",
  "state": "READY",
  "url": "https://metrics.example.org/d/gw?var-namespace=prod%2Feu&var-instance=10.0.0.1:9195&from=1700000100000&to=1700000200000"
}
```

Admin 会对每个代入的值进行 UTF-8 URL 编码，例如 `/` 编码为 `%2F`，值中的空格编码为 `+`。请直接使用表中的占位符。

| 占位符 | 取值 |
| --- | --- |
| `{namespace}`、`{instanceIp}`、`{instancePort}`、`{instanceType}` | 实例记录的命名空间 ID、IP 地址、端口和类型 |
| `{bootTime}` | 实例上报的进程启动时间，单位为 Unix 毫秒 |
| `{startTime}`、`{endTime}` | 实际查询的起止时间，单位为 Unix 毫秒 |
| `{startTimeIso}`、`{endTimeIso}` | 同一时间范围的 ISO 8601 UTC 表示，例如 `2023-11-14T22:15:00Z` |

分别检查 `METRICS`、`LOGS` 和 `TRACE` 的状态。`READY` 表示 Admin 成功生成了 URL。请打开链接验证访问权限，并确认平台按预期的实例和时间范围进行筛选。`TRACE` 打开的是实例范围的查询。要定位单次请求，请在追踪平台使用该请求的真实 trace ID。

| 状态 | 排查方法 |
| --- | --- |
| `NOT_CONFIGURED` | 检查对应的 [Admin 链接模板](../user-guide/property-config/admin-property-config.md#observability)是否缺失或为空。 |
| `INVALID_TEMPLATE` | 使用合法的 `http` 或 `https` 地址，检查 URL 中是否嵌入了用户信息或不支持的占位符。 |
| `MISSING_INSTANCE_DATA` | 模板需要 `{bootTime}`，但实例没有上报数值型启动时间。对于旧实例，可去掉该筛选条件，再确认查询期间进程是否重启过。 |

## 下载网关诊断包 {#gateway-bundle}

网关默认关闭诊断功能，显式启用后才会注册 `GET /actuator/diagnostics/bundle`。请先将该路径限制在运维网络内，在网关入口强制鉴权，并阻止绕过入口直接访问网关。示例假设 HTTPS 代理会校验 Bearer 令牌，并将请求转发至目标网关。这些访问控制由部署方提供，与 Admin 权限相互独立。

请在复现问题前，在目标网关的 `application.yml` 中启用采集。重启会改变进程启动时间，上一进程保存在内存中的观测数据也会丢失。

```yaml
shenyu:
  diagnostics:
    enabled: true
```

将 `GATEWAY_URL` 设为该实例受保护的入口地址，`OPS_TOKEN` 设为代理认可的访问令牌。确认匿名请求会被拒绝后再下载。

```bash
umask 077
curl -fsS -H "Authorization: Bearer $OPS_TOKEN" \
  "$GATEWAY_URL/actuator/diagnostics/bundle" -o diagnostics.zip
unzip -l diagnostics.zip
unzip -p diagnostics.zip manifest.json | jq .
```

### 先看清单

用 `instance.hostAddress`、`instance.bootTimeEpochMs` 和 `instance.uptimeMs` 核对目标进程。`softwareVersions` 记录 ShenYu、Java 和操作系统信息。ShenYu 版本可能为 `unknown`，请另行记录部署时的源码提交 SHA。

`generatedAtEpochMs` 表示开始采集的时间。`atomicSnapshot` 为 `false`，各项采集期间配置可能发生变化。关联分析前，请逐项核对观测时间 `observedAtEpochMs`、耗时 `durationMs`、内容字节数 `sizeBytes`、状态 `status` 和可选的原因 `reason`。

| `sections/` 下的文件 | 内容 |
| --- | --- |
| `runtime.json` | JVM、操作系统、内存和线程数量 |
| `plugins.json` | 已安装的插件和可用的执行路径信息 |
| `config-digest.json` | 元数据数量，以及插件配置、选择器和规则的 `handle` 值对应的 SHA-256 摘要 |
| `divide-upstream-eligibility.json` | Divide 插件记录的上游节点可选性信息，取决于数据源是否可用 |
| `tls-certificates.json` | TLS 证书目录提供的证书元数据，取决于目录是否可用 |
| `config-lifecycle.json` | 当前进程的配置事件、数据源覆盖情况和缓存摘要 |

[较早的 `44a7f75` 快照](https://github.com/apache/shenyu/blob/44a7f7572dbc604931d322cd1266088bf0ed134d/shenyu-web/src/main/java/org/apache/shenyu/web/diagnostics/DiagnosticsConfiguration.java)只注册了前三项。请以当前构建导出的 `manifest.json` 为准。完整应用日志请从日志平台获取。堆转储和 JFR 录制需另行采集，参见 [JVM 和 GC 诊断](https://github.com/apache/shenyu/issues/8160)。

### 判断采集结果是否完整

即使 HTTP 请求成功，诊断包也可能只有部分数据。空的采集项也可能在 ZIP 中保留文件。

| 状态 | 含义 |
| --- | --- |
| `OK` | 采集器在预算内完成采集。 |
| `TRUNCATED` | 内容被截断。即使 UTF-8 字符完整，JSON 也可能不完整。 |
| `FAILED` | 采集出错、超时或被取消，请查看 `reason`。 |
| `STALE` | 观测数据早于本次采集窗口。 |
| `UNSUPPORTED` | 当前构建或配置缺少相应的数据源，例如 TLS 证书目录。 |
| `SKIPPED` | 采集时间或可用字节数不足，或网关已达到并发上限。 |

诊断包内容不完整时，请核对[网关的采集限制](../user-guide/property-config/gateway-property-config.md#diagnostics)。

* **大小**。将 `unzip -l` 中包含清单在内的所有条目未压缩长度之和与 `max-total-bytes` 比较。对于较小的诊断包，ZIP 文件头等额外开销可能让文件大小超过该限制。
* **时间**。采集器串行执行，单项采集最多只能使用剩余的采集时间。总时间耗尽后，后续项目会跳过。获取实例信息、生成清单、压缩和传输还需要额外时间。
* **并发**。如果所有项目都显示 `concurrent collection limit reached`，请等已有任务完成后重试。

## 提交排障信息

* 记录部署版本和源码提交 SHA、Admin 实例 ID 和命名空间、网关地址和启动时间。
* 提供带时区的故障时间范围、故障现象和已知的请求 trace ID。请分别注明故障发生时间和诊断包采集时间。
* 汇总清单中各项的状态以及数据缺失原因。
* 分享前逐一检查清单和所有文件。脱敏器会遮盖可识别的敏感值，但地址、标识符、证书详情和未识别的敏感值仍可能保留。公开发布前请移除敏感信息。
