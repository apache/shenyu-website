---
sidebar_position: 4.5
title: K8s 自动扩缩容与优雅下线
keywords: ["k8s", "kubernetes", "自动扩缩容", "HPA", "KEDA", "优雅下线"]
description: 在 Kubernetes 上配置 Apache ShenYu 网关自动扩缩容（HPA v2、KEDA 或 Admin 托管模式）与优雅下线。
---

:::info 版本适用范围
本页介绍的指标、副本归属模式（`shenyu.k8s.scale.controller`）、活跃长连接保护、源数据新鲜度校验以及示例清单均已在 `apache/shenyu` `master`（`2.7.3-SNAPSHOT`，Issue `#8071` / PR `#8718`）中合入，**不包含**在 `2.7.2` 发布版本中。请确保 **`shenyu-bootstrap` 和 `shenyu-admin` 均部署**包含 `#8071` 的兼容构建或固定镜像 digest；若将 `#8071` 网关与旧版 `2.7.2` Admin（会忽略 `shenyu.k8s.scale.controller`）混用，请在 Admin 上设置 `shenyu.k8s.scale.enabled=false` 并确认 Admin 已停止写入副本数后，再启用外部自动扩缩容。
:::

Apache ShenYu 暴露了基数有界的 Prometheus 指标，覆盖请求并发数、长连接会话数、摘流状态、共享线程池饱和度以及上游 HTTP 客户端连接池。在 `EXTERNAL` 模式下，`shenyu-admin` 会关闭自身的副本写入，由运维人员确保仅部署一个外部 Kubernetes 自动扩缩容控制器（HPA v2 或 KEDA）。

## 1. 副本写入权互斥

同一时刻，每个网关 Deployment 只允许**一个**控制器修改 `Deployment/scale` 的副本数。

| 归属模式 | `shenyu.k8s.scale.controller` | `shenyu.k8s.scale.enabled` | 副本写入方 | 适用场景 |
| --- | --- | --- | --- | --- |
| 禁用 | `DISABLED`（或省略） | `false` | 无（静态 Deployment） | 非 Kubernetes 或静态副本集群 |
| 外部托管 | `EXTERNAL` | `false` 或 `true`（Admin 会忽略） | HPA v2 **或** KEDA | 生产 Kubernetes 集群（推荐） |
| Admin 托管 | `ADMIN` | `false` 或 `true`（显式 `ADMIN` 优先） | `shenyu-admin`（`KubernetesScaler`） | 既有 Admin 策略托管环境 |
| Admin 托管（旧版兼容） | *(省略)* | `true` | `shenyu-admin`（`KubernetesScaler`） | 向后兼容 |

:::warning
切勿在 `shenyu-admin` 处于 `ADMIN` 模式时同时部署 HPA 或 KEDA `ScaledObject`，也切勿针对同一个 Deployment 同时部署独立的 HPA 与 KEDA `ScaledObject`。
:::

- 省略 `controller` 时保持旧版行为：`enabled=false` 映射为 `DISABLED`，`enabled=true` 映射为 `ADMIN`。
- `shenyu.k8s.scale.controller` 仅接受 `DISABLED`、`EXTERNAL`、`ADMIN` 三个有效值；拼写错误可能导致 Admin 启动时 Spring Boot 枚举绑定 `ScaleProperties` 失败（打印告警并降级为 `DISABLED` 的逻辑仅位于原始环境变量解析器中）。

## 2. 网关指标与优雅停机

### 暴露指标清单

| 指标名 | 类型 | 标签 | 说明 |
| --- | --- | --- | --- |
| `shenyu_gateway_requests_inflight` | Gauge | *(无)* | 当前正在 `ShenyuWebHandler` 中执行的活跃网关请求数。 |
| `shenyu_gateway_streams_active` | Gauge | `protocol`（`sse`、`websocket`） | 活跃的 SSE 响应与代理 WebSocket 会话数。 |
| `shenyu_gateway_draining` | Gauge | *(无)* | 实例摘流状态（`0` = 正常服务，`1` = 正在摘流）。 |
| `shenyu_gateway_threadpool_active_threads` | Gauge | `pool`（`shared`） | 已注册数据面线程池中的活跃工作线程数。 |
| `shenyu_gateway_threadpool_max_threads` | Gauge | `pool`（`shared`） | 已注册数据面线程池配置的最大工作线程数。 |
| `shenyu_gateway_threadpool_queue_size` | Gauge | `pool`（`shared`） | 已注册数据面线程池中的排队任务数。 |
| `shenyu_gateway_threadpool_rejected_total` | Counter | `pool`（`shared`） | 队列重试后仍被拒绝执行的累计次数。 |
| `shenyu_httpclient_pool_pending_acquires` | Gauge | `pool` | 连接池内跨所有目标地址累计的等待获取数。对于 HTTP/2，汇总 Reactor Netty 的待处理流指标（不受 `pendingAcquireMaxCount` 限制）。 |
| `shenyu_httpclient_pool_max_connections` | Gauge | `pool` | 配置的单目标地址最大连接数。若多个活跃 provider 共用同一池名，则会求和。 |
| `shenyu_httpclient_pool_max_pending_acquires` | Gauge | `pool` | 配置的单目标地址最大等待获取数（`-1` 表示无上限）。 |
| `shenyu_httpclient_pool_acquire_total` | Counter | `pool`、`outcome`（`success`、`timeout`、`rejected`、`cancelled`、`error`） | 按连接池与终态统计的累计连接或 HTTP/2 流获取结果。 |

:::note 口径说明
- 活跃的 SSE 或代理 WebSocket 请求会**同时**计入 `shenyu_gateway_requests_inflight` 与 `shenyu_gateway_streams_active`，请勿将两者相加。
- Reactor Netty 按单个目标地址应用 `maxConnections` 和 `pendingAcquireMaxCount`，而 `shenyu_httpclient_pool_pending_acquires` 按连接池名称汇总所有目标地址。
:::

### 开启指标采集

指标采集在**网关侧**配置，而非通过 Admin 数据库里的插件开关控制。

| 配置项 | 默认值 | 行为说明 |
| --- | --- | --- |
| `shenyu.metrics.enabled` | `false` | 需在网关 classpath 中包含 `shenyu-spring-boot-starter-plugin-metrics`。开启后会启用 `PrometheusMetricsService`、注册 `GatewayAutoscalingMetricsCollector`，并激活 `ShenyuWebHandler` 与 `WebSocketPlugin` 中的计数钩子；为 `false` 时在热路径上直接跳过。 |
| `shenyu.httpclient.pool.metrics` | `false` | 为 `false` 时，直接通过 `HttpClientPoolAutoscalingMetrics` 注册 Reactor Netty 的 `ConnectionProvider.MeterRegistrar`（不依赖 Micrometer）。为 `true` 时，保留既有 `shenyu.httpclient.pool.acquire` Micrometer 计时器，并将 `pending.connections` / `pending.streams` 指标桥接到 `shenyu_httpclient_pool_pending_acquires`。 |

### Prometheus 抓取与标签重标记

网关 `/metrics` 暴露的 `shenyu_gateway_streams_active`（仅含 `protocol` 标签）及其他扩缩容指标本身不包含 `namespace` 或 `pod` 标签。需要在 Prometheus 的 Kubernetes 服务发现阶段补齐这两个标签；否则 Admin 的活跃长连接保护、Prometheus Adapter 规则以及 KEDA 查询均无法按 Pod 匹配序列。

```yaml
scrape_configs:
  - job_name: shenyu-gateway
    scrape_interval: 15s
    scrape_timeout: 10s
    kubernetes_sd_configs:
      - role: pod
        namespaces:
          names: [shenyu]
    relabel_configs:
      - source_labels: [__meta_kubernetes_pod_container_port_name]
        regex: metrics
        action: keep
      - source_labels: [__meta_kubernetes_pod_phase]
        regex: (Pending|Succeeded|Failed)
        action: drop
      - source_labels: [__meta_kubernetes_namespace]
        target_label: namespace
      - source_labels: [__meta_kubernetes_pod_name]
        target_label: pod
      - source_labels: [__meta_kubernetes_pod_label_app]
        target_label: app
```

### 优雅停机与摘流顺序

Spring `SmartLifecycle` 按 phase 从高到低依次停止组件：

| Phase | 组件 | 行为 |
| --- | --- | --- |
| `Integer.MAX_VALUE` | `GatewayDrainLifecycle` | 在 Web 服务开始摘流之前先将 `shenyu_gateway_draining` 置为 `1`。 |
| `Integer.MAX_VALUE - 1024` | Spring Boot `WebServerGracefulShutdownLifecycle` | 停止接收新连接，并排空正在处理的响应式请求。 |
| `Integer.MAX_VALUE - 4096` | `ShenyuThreadPoolExecutorDestructor` | 在 `stop()` / `start()` 重启期间保持 `shared` 线程池存活；仅在 Web 摘流完成或超时后的 `ContextClosedEvent` / `destroy()` 阶段关闭。 |

面向 Kubernetes 滚动发布与缩容，建议在 `shenyu-bootstrap/src/main/resources/application.yml` 中配置以下选项：

| 配置项 | 建议值 | 作用 |
| --- | --- | --- |
| `server.shutdown` | `graceful` | 在停机完成前排空活跃的 Netty 请求。 |
| `spring.lifecycle.timeout-per-shutdown-phase` | `30s` | 限制每个 `SmartLifecycle` 停机阶段的超时时间（需放在 Pod `terminationGracePeriodSeconds` 之内，并大于最坏情况排空耗时）。 |
| `management.endpoint.health.probes.enabled` | `true` | 在未通过 `KUBERNETES_SERVICE_HOST` 自动识别 Kubernetes 环境时，显式暴露 `/actuator/health/liveness` 与 `/actuator/health/readiness`。 |

## 3. Kubernetes 部署、HPA v2 与 KEDA（`EXTERNAL` 模式）

### 生产部署检查清单

| 最佳实践 | 配置与验证要点 |
| --- | --- |
| 等待首次路由同步完成 | 通过环境变量 `SHENYU_SYNC_WEBSOCKET_INITIALSYNCREADINESS: "true"` 开启 `shenyu.sync.websocket.initial-sync-readiness: true`（标准 Spring Boot 命名；`SHENYU_SYNC_WEBSOCKET_INITIAL_SYNC_READINESS` 同样可绑定）。不开启时，新 Pod 可能在路由到达前就开始接流量。首次同步完成后，即使后续 Admin 重启，就绪状态也会保持 `UP`。 |
| 使用 `preStop` 延迟 `SIGTERM` | Kubernetes 会并发更新 EndpointSlice 并发送 `SIGTERM`。请配置 `preStop` 睡眠（例如 `10s`），并确保 `terminationGracePeriodSeconds` 严格大于 `preStop + spring.lifecycle.timeout-per-shutdown-phase` 再留出其他停机阶段和清理的余量（例如 `10s + 30s + 20s = 60s`）。原生 `preStop.sleep` 在 Kubernetes `1.30–1.33` 中为 beta（默认开启），自 `1.34` 起转正。 |
| 验证 `websocketSync` 探针 | 未知网关路径仍会返回 HTTP `200`（业务码 `-107`），因此 `readinessProbe` 路径拼错或缺失探针配置会静默通过。Bootstrap 默认开启 `show-details: always`，因此 `/actuator/health/readiness` 会返回组件明细；请确认存在 `websocketSync` 组件，且新 Pod 在首次同步前返回非 2xx、同步完成后转为 `UP`。 |
| 关闭 Service 链接环境变量 | 在网关与 Admin 的 Pod 上设置 `enableServiceLinks: false`，避免 Kubernetes 注入的 Service 环境变量（如 `SHENYU_BOOTSTRAP_*`）与 Spring Boot 宽松绑定冲突。 |
| 合理设置 JVM 堆与直接内存 | 在 `2Gi` 容器限额下覆盖镜像默认的 `-Xms2g -Xmx2g`（例如改为 `-Xms1g -Xmx1g -XX:MaxDirectMemorySize=256m`），为 metaspace、线程和 Netty 堆外缓冲留出余量。 |
| 处理 cAdvisor 时间戳 | 优先使用 `EXTERNAL` 模式搭配 HPA v2（CPU 直接来自 `metrics-server`，可避开 Prometheus cAdvisor 回看窗口保留）。若在 `ADMIN` 模式下启用 `source-freshness-mode: strict`，请在 cAdvisor 抓取任务上开启 `track_timestamps_staleness: true`（Prometheus `>= 2.48.0`），避免已删除的 Pod 阻塞缩容最长 `5m`。该配置仅对开启后新抓取的样本生效。 |

### 示例清单

所有示例清单均位于 `apache/shenyu` 仓库的 `shenyu-examples/shenyu-examples-http/k8s/autoscaling/` 目录下：

| 文件 | 用途 | 关键说明 |
| --- | --- | --- |
| [`shenyu-gateway-deployment-graceful.yml`](https://github.com/apache/shenyu/blob/master/shenyu-examples/shenyu-examples-http/k8s/autoscaling/shenyu-gateway-deployment-graceful.yml) | 网关 Deployment | 镜像占位符为 `apache/shenyu-bootstrap:<pinned-tag-or-digest>`（请替换为包含 `#8071` 的版本或 digest）。已配置 `enableServiceLinks: false`、`SHENYU_SYNC_WEBSOCKET_INITIALSYNCREADINESS=true`、`preStop`、优雅停机、健康探针与 `:8090` 指标端口。 |
| [`prometheus-adapter-rules.yml`](https://github.com/apache/shenyu/blob/master/shenyu-examples/shenyu-examples-http/k8s/autoscaling/prometheus-adapter-rules.yml) | Prometheus Adapter 规则（`>= 0.11.x`） | 使用 Kind 实测通过的 `sum(<<.Series>>{<<.LabelMatchers>>}) by (<<.GroupBy>>)` 写法暴露 `shenyu_gateway_requests_inflight`、`shenyu_gateway_streams_active` 和 `shenyu_httpclient_pool_pending_acquires`。 |
| [`shenyu-gateway-hpa.yml`](https://github.com/apache/shenyu/blob/master/shenyu-examples/shenyu-examples-http/k8s/autoscaling/shenyu-gateway-hpa.yml) | Kubernetes `autoscaling/v2` HPA | 基于并发请求、活跃长连接、连接池等待获取数与 CPU 的多指标扩缩容（`minReplicas: 2`、`maxReplicas: 10`、`300s` 缩容稳定窗口）。 |
| [`shenyu-gateway-keda-scaledobject.yml`](https://github.com/apache/shenyu/blob/master/shenyu-examples/shenyu-examples-http/k8s/autoscaling/shenyu-gateway-keda-scaledobject.yml) | 可选 KEDA `ScaledObject`（`keda.sh/v1alpha1`） | Adapter + 独立 HPA 的替代方案；每个 Prometheus 触发器均设置了 `ignoreNullValues: "false"`。 |

:::caution 终止中 Pod 与指标缺失的注意事项
- **终止中 Pod：** 即使 Adapter 返回了对应长连接样本，Kubernetes HPA 的 `Pods` 指标计算仍会丢弃带 `deletionTimestamp` 的 Pod。KEDA 的 Prometheus `sum(...)` 则会在抓取期间继续计入终止中 Pod。两者都不能保证某条具体的活跃会话在缩容时不被中断。
- **可选摘流过滤（进阶）：** 若能保证 `shenyu_gateway_draining` 始终被正常抓取，可在请求和连接池查询末尾追加 `and on(namespace, pod) (shenyu_gateway_draining == 0)` 以排除摘流中的 Pod。但若某个 Pod 缺失 `shenyu_gateway_draining`，该 join 会直接丢弃该 Pod 的样本。
- **KEDA `ignoreNullValues: "false"`：** 只会把**空**查询结果转为 scaler 错误，而不会把它当成零负载；它无法检测 `sum(...)` 中**部分** Pod 序列丢失的情况。
:::

### 接线顺序

1. 创建 `shenyu` 命名空间，部署 `shenyu-admin`（使用兼容 `#8071` 的构建并设置 `shenyu.k8s.scale.controller=EXTERNAL`；若使用旧版 `2.7.2` Admin 则设置 `shenyu.k8s.scale.enabled=false`）及其 Service；若开启了 WebSocket 令牌校验，同步创建 sync-token Secret。
2. 修改 `shenyu-gateway-deployment-graceful.yml` 中的 `image`、`SHENYU_SYNC_WEBSOCKET_URLS`，以及（开启令牌校验时）从上述 Secret 注入的 `SHENYU_SYNC_WEBSOCKET_TOKEN`。应用该清单，创建指向 `9195` 端口的 `Service/shenyu-bootstrap`，确认 `/actuator/health/readiness` 中 `websocketSync` 为 `UP`。
3. 添加上文的 Prometheus `shenyu-gateway` 抓取任务（补齐 `namespace` 与 `pod` 标签），确认网关抓取目标处于 `UP` 状态。
4. **二选一**接入外部自动扩缩容：
   - **HPA v2（Kubernetes `>= 1.26`）：** 将 `prometheus-adapter-rules.yml` 加载到 `prometheus-adapter` 中（仅 apply `ConfigMap` 不会生效；使用 `prometheus-community/prometheus-adapter` Helm Chart 时，可将 `rules.existing` 指向该 ConfigMap，或将规则复制到 `rules.custom` 并设置 `rules.default: false`）。请先确认 `metrics-server`（供 HPA 中的 CPU 资源指标使用）和 `custom.metrics.k8s.io/v1beta1`（供三个自定义指标使用）均已就绪，再应用 `shenyu-gateway-hpa.yml`。
   - **KEDA：** 按需更新 `serverAddress` 并应用 `shenyu-gateway-keda-scaledobject.yml`。

### 已验证组件版本

| 组件 | 实测版本 |
| --- | --- |
| Kubernetes / Kind | `v1.35.8`（`kind v0.33.0`，1 control-plane + 2 worker，开启 API 审计日志） |
| Prometheus | `v3.13.7` |
| `prometheus-adapter` | `v0.12.0` |
| `metrics-server` | `v0.9.2` |
| KEDA | `2.21.2`（配合 Kubernetes `v1.35.8`，其他组合请查阅 KEDA [兼容性矩阵](https://keda.sh/docs/2.21/operate/cluster/#kubernetes-compatibility)） |
| PostgreSQL | `16-alpine` |

## 4. Admin 托管扩缩容（`ADMIN` 模式）

仅当通过 `shenyu-admin` 托管网关副本数时使用 `ADMIN` 模式（`shenyu.k8s.scale.controller=ADMIN`，或省略且 `enabled=true`），无需变更数据库表结构。

### 副本边界、稳定窗口与 API 凭据

在 `shenyu-admin/src/main/resources/application.yml` 中配置以下属性：

| 配置项 | 默认值 | 效果说明 |
| --- | --- | --- |
| `shenyu.k8s.scale.min-replicas` | `1` | 生效的副本下限（会被钳制为 `>= 1`）。 |
| `shenyu.k8s.scale.max-replicas` | `0` | 固定/时间窗口策略的显式副本上限（`0` 表示在 `min-replicas` 之上不封顶）。动态扩缩容在 `<= 0` 时默认取 `20`，且始终至少等于 `effectiveMinReplicas`。 |
| `shenyu.k8s.scale.scale-up-stabilization-ms` | `60000` | 成功执行 `SCALE_UP` 后，距下次 `SCALE_UP` 的冷却时间。 |
| `shenyu.k8s.scale.scale-down-stabilization-ms` | `300000` | 两次 `SCALE_DOWN` 操作之间的冷却时间。 |
| `shenyu.k8s.scale.startup-grace-ms` | `120000` | 冷启动及扩容后的宽限窗口（外部固定/时间窗口变更也会触发），期间阻止立即 `SCALE_DOWN`。 |
| `shenyu.k8s.scale.max-metric-staleness-ms` | `60000` | 将早于该窗口（或超前本地时钟 `> 60s`）的响应标记为陈旧。仅否决 `SCALE_DOWN`；设为 `0` 会关闭陈旧年龄校验，但仍保留超前时钟校验。 |
| `shenyu.k8s.prometheus.url` | `http://localhost:9090` | Admin 查询的 Prometheus 地址；在 Kubernetes 环境中需显式配置为 Admin 可访问的集群内 Prometheus URL。 |

- **副本步长语义：** 动态 `SCALE_DOWN` 每次向 `min-replicas` 递减 `1`，因此从高于 `max-replicas` 的副本数开始可能需要多轮 tick。动态 `SCALE_UP` 会将 `currentReplicas + 1` 钳制到 `[effectiveMinReplicas, effectiveMaxReplicas]`（例如默认动态扩缩容下为 `[1, 20]`），因此从低于 `min-replicas` 开始可能在一次写入中增加多个副本。
- **多规则评估：** 每轮 tick 会同时评估所有启用规则，`SCALE_UP` 优先于 `SCALE_DOWN`，每轮最多执行一次扩缩容写入；执行中的 tick 会针对策略切换和停止事件做隔离保护。
- **就绪门禁与乐观锁：** 执行动态 `SCALE_DOWN` 前，`KubernetesScaler` 会调用 `readNamespacedDeployment`，在未观测、滚动发布中、未协调完成或未就绪状态下跳过缩容。同时向 `replaceNamespacedDeploymentScale` 传递 `resourceVersion` 与 `uid`，使并发变更以 `409 Conflict` 失败。
- **显式 API 凭据：** `shenyu-admin` 通过 `Config.fromToken(apiServer, token, true)` 构造 `AppsV1Api` 并直接读取 `caCertPath`，**不会**自动发现集群内 ServiceAccount 文件。请显式配置 `shenyu.k8s.deployment.apiServer`、`token` 与 `caCertPath`（例如 `https://kubernetes.default.svc`、ServiceAccount token Secret 以及 `/var/run/secrets/kubernetes.io/serviceaccount/ca.crt`）。

### Pod 正则匹配、超长 Deployment 名称与 RBAC

规则查询模板支持位置参数：`%1$s`（`deployment.namespace`）、`%2$s`（原始 `deployment.name`）和 `%3$s`（解析后的 Pod 正则匹配器）。内置查询使用 `namespace='%1$s', pod=~'%3$s'`。

| Deployment 名称长度 | `%3$s` 解析方式 | 失败 / 边界行为 |
| --- | --- | --- |
| `<= 46` 个字符 | `<escapedDeploymentName>-[a-z0-9]{1,10}-[a-z0-9]{5}` | 隔离前缀重叠的 Deployment（例如 `gateway` 与 `gateway-canary`）及 StatefulSet（如 `gateway-foo-0`）；符合相同后缀模式的同级工作负载仍会匹配。 |
| `> 46` 个字符 | 按 Deployment label selector 分页调用 `listNamespacedPod`（`limit=500`，最多 `100` 页），每轮 tick（`monitor-interval`，默认 `10s`）执行一次，返回 `pod1\|pod2\|...` | 排除终态 `Succeeded` / `Failed` 的 Pod，保留终止中 Pod 以与短名称分支保持一致。编码后 URL 超过 `2048` 字符时自动从 `GET` 切换为 `POST /api/v1/query`（`application/x-www-form-urlencoded`）。无活跃归属 Pod 时返回 `null`；查询或 RBAC 失败会打印限流 `WARN` 并回退到 `<escapedPrefixUpTo58Chars>.*`，保证紧急 `SCALE_UP` 仍可工作。 |

- 使用 `%3$s` 的模板必须全程使用显式位置占位符（`%1$s`、`%2$s`、`%3$s`）；混用 `%s` 或 `%<s` 会按 fail-closed 策略拒执行并打印限流 `WARN`。
- 不含 `%3$s` 的自定义模板保持旧版双参数格式化（`String.format(template, namespace, deploymentName)`）。维护自定义 `application.yml` 的运维人员建议将 `pod=~'%s.*'` 迁移为 `namespace='%1$s', pod=~'%3$s'`。

Admin 所需 RBAC：

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: shenyu-admin-autoscaler
  namespace: shenyu
rules:
  # 始终需要
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get"]
  - apiGroups: ["apps"]
    resources: ["deployments/scale"]
    verbs: ["get", "update"]
  # 仅当 deployment.name > 46 字符或开启 block-scale-down-with-active-streams=true 时需要
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["list"]
```

请同时创建对应的 `RoleBinding`，将 `shenyu-admin-autoscaler` 绑定到 `shenyu.k8s.deployment.token` 所对应的 ServiceAccount 或身份。

### 活跃长连接缩容保护

可选开启以下保护，防止在仍有长寿命 SSE 或 WebSocket 会话时执行动态缩容：

| 配置项 | 默认值 | 效果说明 |
| --- | --- | --- |
| `shenyu.k8s.scale.block-scale-down-with-active-streams` | `false` | 开启后，在动态 `SCALE_DOWN` 前（通过 Deployment 就绪和 `minReplicas` 校验后）校验 Pod 完整性与活跃长连接数。 |
| `shenyu.k8s.scale.max-active-streams-for-scale-down` | `0` | 预期归属 Pod 上允许存在的活跃长连接总数上限（钳制为 `>= 0`）。默认 `0` 表示只要有任意活跃长连接即阻止缩容。 |

Fail-closed 校验规则：

- **标签要求：** Prometheus 必须为 `shenyu_gateway_streams_active` 补齐 `namespace` 与 `pod` 标签。标签缺失会导致动态缩容被持续阻塞。
- **Pod 完整性：** 无论 Deployment 名称多长，均需 `pods/list` RBAC。若存在处于 `deletionTimestamp + 60s` 内的非终态终止中 Pod，则阻止缩容；超过 `60s` 的超时终止中 Pod 会打印限流 `WARN` 并忽略，避免卡死删除阻塞扩缩容。活跃的非终止归属 Pod 数量必须等于 Deployment 的 `spec.replicas`。
- **按 Pod PromQL 校验：** 查询 `shenyu_gateway_streams_active{namespace='<namespace>', pod=~'<pod1|pod2|...>', protocol=~'sse|websocket'}`（排序并 RE2 转义；编码后超过 `2048` 字符自动切换为 `POST`）。当 `max-metric-staleness-ms > 0` 时追加 `(time() - timestamp(...)) <= <max-metric-staleness-ms / 1000>`。通过 `max` 去重重复的 `(pod, protocol)` 目标，并要求每个预期 Pod 的 `sse` 与 `websocket` 样本均新鲜、有限、非负且无告警。请确保 `max-metric-staleness-ms >= 2x scrape_interval`（Prometheus 默认 `1m` 抓取正好贴在 `60000ms` 边界上），并避免设为 `0`（会关闭内联 `timestamp(...)` 过滤）。
- **冷却与旁路：** 否决时会跳过缩容且不推进 `scale-down-stabilization-ms`，按 `monitor-interval`（默认 `10s`）重新评估。固定副本与时间窗口操作（`scaleByNum`）会绕过此保护。

### 规则指标源数据新鲜度校验

Prometheus `/api/v1/query` 在响应 `value[0]` 中写入的是查询评估时间而非底层抓取时间，因此仅检查响应时间会漏掉位于 Prometheus 默认 `5m` 回看窗口内的陈旧样本。Admin 支持伴随源年龄探针，仅在动态 `SCALE_DOWN` 时评估：

| 配置项 | 默认值 | 效果说明 |
| --- | --- | --- |
| `shenyu.k8s.scale.source-freshness-mode` | `off` | `off` 跳过规则指标探针（保持升级兼容）；`best-effort` 检查已配置探针，对未配置指标告警并放行；`strict` 在任意启用规则（包括 `minimum` 为空的 `NEUTRAL` 规则）缺少探针时直接否决。 |
| `shenyu.k8s.prometheus.request-timeout-ms` | `5000` | 总超时上限（毫秒），用于封顶以下各阶段超时；`<= 0` 时回退为 `5000`，上限 `120000`。 |
| `shenyu.k8s.prometheus.connect-timeout-ms` | `5000` | OkHttp 连接超时（毫秒），封顶于 `request-timeout-ms`。 |
| `shenyu.k8s.prometheus.read-timeout-ms` | `5000` | OkHttp 读取超时（毫秒），封顶于 `request-timeout-ms`。 |
| `shenyu.k8s.prometheus.call-timeout-ms` | `5000` | OkHttp 整次调用超时（毫秒），封顶于 `request-timeout-ms`。 |
| `shenyu.k8s.prometheus.freshness-queries.<metric>` | 内置 `cpu_usage`、`memory_usage`、`request_count` | 返回最老源样本年龄（秒）的伴随 PromQL。复用 `%1$s` / `%2$s` / `%3$s`、Pod 发现以及 `GET` / `POST` 逻辑。 |

关键运行边界：

- **使用裸向量选择器：** 向 `timestamp(...)` 传入裸即时向量选择器（如 `shenyu_request_total{namespace='%1$s', pod=~'%3$s'}`）。包一层 `rate(...)` 只会返回评估时间而非源样本时间。
- **仅限缩容且 fail-closed：** 仅当本轮 tick 选出 `SCALE_DOWN` 并通过冷却与反向规则检查后才执行探针（`SCALE_UP` 永不触发），且在 `ScaleObserver` 状态锁外执行（完成后会重新复核冷却时间）。会检查所有启用规则（含 `minimum` 为空的 `NEUTRAL` 规则）的不同指标键，遇到首个否决即停止。设置 `max-metric-staleness-ms <= 0` 会跳过全部规则指标探针。空结果、错误、告警、响应时钟偏差/陈旧、负值/非有限值或年龄 `> max-metric-staleness-ms / 1000` 均会否决且不触发 `scale-down-stabilization-ms`。
- **陈旧样本 vs 序列消失：** 该探针捕获的是残留的陈旧样本（例如显式时间戳的 cAdvisor 序列），**不会**捕获因抓取目标丢失导致的序列消失（`StaleNaN`）。**活跃长连接指标**（`shenyu_gateway_streams_active`）的按 Pod 序列完整性由上文的活跃长连接保护单独负责；规则指标（如单个 Pod 的 CPU 或内存序列）的部分丢失不会被这两个保护机制检测到。
- **与活跃长连接保护相互独立：** `source-freshness-mode: off` 仅控制规则指标探针；`ActiveStreamsTelemetryClient` 中的内联 `timestamp(...)` 过滤继续遵循 `max-metric-staleness-ms > 0`。
- **cAdvisor 容器重启与已删除 Pod：** cAdvisor 会附带显式时间戳（默认 `honor_timestamps: true`、`track_timestamps_staleness: false`）。内置的 `cpu_usage` 与 `memory_usage` 探针使用 `time() - min(max by (pod) (timestamp(...)))`，避免 Pod 内单容器重启造成误否决。请将 `max-metric-staleness-ms` 配为 `>= 2x scrape_interval`。若未在 cAdvisor 抓取任务上启用 `track_timestamps_staleness: true`（Prometheus `>= 2.48.0`）或 `honor_timestamps: false`，已删除的 Pod 最多可能使动态 `SCALE_DOWN` 暂停 `5m`（在 `best-effort` 模式下可移除 `freshness-queries` 下的 `cpu_usage` / `memory_usage` 条目以退出校验）。
- **保持自定义查询一致：** 覆盖 `shenyu.k8s.prometheus.queries.<metric>` 时，请同步更新或移除对应的 `freshness-queries.<metric>` 条目，确保探针检查的是同一批序列。
