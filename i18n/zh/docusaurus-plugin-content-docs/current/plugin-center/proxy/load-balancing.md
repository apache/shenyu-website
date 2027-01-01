---
title: 如何选择负载均衡算法
description: ShenYu 2.7.2 各协议如何选择上游，以及网关在什么时机统计活跃请求。
---

本文仅适用于 [ShenYu 2.7.2](https://github.com/apache/shenyu/blob/v2.7.2/RELEASE-NOTES.md)。选算法前，先看下表中请求走的是哪条链路。要在多次请求之间比较活跃请求数或响应耗时，调用方需要保留上游对象，并更新计数或耗时样本。

## 选择算法

[注册文件](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/resources/META-INF/shenyu/org.apache.shenyu.loadbalancer.spi.LoadBalancer)列出了六个区分大小写的名称。[Divide 规则](./divide-plugin.md)和 [Kubernetes 注解](../../user-guide/kubernetes-controller/config.md)默认使用 `random`。Java SDK 和 Feign 服务发现默认使用 `roundRobin`。

| 配置值 | 如何选出下一个上游 |
| --- | --- |
| [`random`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/RandomLoadBalancer.java) | 按有效权重随机选择。权重相等时，各节点机会相同。 |
| [`roundRobin`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/RoundRobinLoadBalancer.java) | 平滑加权轮询。把各节点按权重应得的请求分散到多轮选择中。 |
| [`hash`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/HashLoadBalancer.java) | 用上游 URL 构建一致性哈希环，按指定的键或客户端 IP 选节点。虚拟节点数不随权重变化。 |
| [`leastActive`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/LeastActiveLoadBalance.java) | 优先选活跃计数 `inflight` 最小的节点。并列时按有效权重随机选择。 |
| [`shortestResponse`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/ShortestResponseLoadBalancer.java) | 用成功请求的平均耗时乘以 `inflight`，选得分最低的节点。并列时按有效权重随机选择。没有成功样本的节点得零分。 |
| [`p2c`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/P2cLoadBalancer.java) | 比较两个候选节点的延迟和活跃程度，也给长期空闲节点再次入选的机会。选中后会增加活跃计数，只有一个候选时也会增加。 |

[预热](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/spi/AbstractLoadBalancer.java)影响上面用到权重的选择。启用节点的权重和时间戳都为正时，先计算节点已运行的毫秒数。如果运行时间大于零且小于 `warmup`，就用配置权重乘以已运行时间占预热时长的比例。结果向下取整，最小为 1，最大为配置权重。其余时间使用配置权重。禁用节点的有效权重为零。只有一个可用节点时，无需比较。

例如，两个节点已完成预热，权重分别为 1 和 3。刚启动时都没有耗时样本，`shortestResponse` 会按大约 1 比 3 分流。即使一个节点更忙，它的得分仍是零。等两个节点都有样本，平均耗时分别为 10 ms 和 100 ms，活跃计数相同时就会选前者。`leastActive` 不看这两个耗时。

## Java SDK 和 Feign 如何选择网关

两条服务发现链路每次调用都会重新创建候选对象。使用 `hash` 时，两者都没有指定哈希键，[`LoadBalanceData.ip`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/entity/LoadBalanceData.java) 也保留默认值 `127.0.0.1`。改变请求头不会改变哈希输入。只要哈希环不变，所有请求就会发往同一台网关。

默认的 `roundRobin` 用首个候选节点的 URL 分组，在组内按上游标识保存轮询进度。候选列表稳定时，重新创建对象不会重置轮询进度。两台权重相同的网关会轮流接收请求。

## 各条链路实际统计了什么

[上游对象](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/entity/Upstream.java)的 `inflight` 初始值为 1。占用一次加 1，释放一次减 1。下表只描述 2.7.2 指定调用路径中的行为。

| 调用路径 | `leastActive` 和 `shortestResponse` | `p2c` 的占用和释放依据 |
| --- | --- | --- |
| [Divide HTTP](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-divide/src/main/java/org/apache/shenyu/plugin/divide/DividePlugin.java) | `leastActive` 统计到后续插件链完成、失败或取消。`shortestResponse` 在插件链成功完成时记录耗时，本身不增加活跃计数。计数相同时主要比较延迟。 | 选择器增加计数，链路结束时由 `responseTrigger` 释放。[命中会话绑定](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-divide/src/test/java/org/apache/shenyu/plugin/divide/DivideStickySessionAffinityTest.java)或[按键选节点](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-divide/src/test/java/org/apache/shenyu/plugin/divide/DivideDeterministicKeyTest.java)绕过选择器时，调用方主动增加计数。 |
| [HTTP 故障重试](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-httpclient/src/main/java/org/apache/shenyu/plugin/httpclient/DefaultRetryStrategy.java) | 首次选择的计数覆盖整条链路。重试为目标节点单独增加并释放 `leastActive` 计数。这里没有为重试目标单独记录 `shortestResponse` 耗时。 | 每次重试在 `doFinally` 中释放自己的计数。[重试测试](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-httpclient/src/test/java/org/apache/shenyu/plugin/httpclient/RetryStrategyTest.java)覆盖剩余一个和多个候选的情况。 |
| [WebSocket](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-websocket/src/main/java/org/apache/shenyu/plugin/websocket/WebSocketPlugin.java) | [`leastActive` 统计整个会话](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-websocket/src/test/java/org/apache/shenyu/plugin/websocket/WebSocketPluginTest.java)，握手完成后仍在计数。这里没有采集耗时，得分同为零时按权重选择。 | 尚未验证这条链路有配对的释放操作，不建议依赖其计数。 |
| 仅 [Apache Dubbo 灰度路由](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-rpc/shenyu-plugin-dubbo/shenyu-plugin-apache-dubbo/src/main/java/org/apache/shenyu/plugin/apache/dubbo/proxy/ApacheDubboGrayLoadBalance.java) | [过滤器](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-rpc/shenyu-plugin-dubbo/shenyu-plugin-apache-dubbo/src/main/java/org/apache/shenyu/plugin/apache/dubbo/proxy/DubboGrayInflightFilter.java)能确定调用对应的节点时，`leastActive` 统计到调用完成或失败。这里没有采集耗时，零分并列时按权重选择。普通 Dubbo 路由不在此范围内。 | [过滤器测试](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-rpc/shenyu-plugin-dubbo/shenyu-plugin-apache-dubbo/src/test/java/org/apache/shenyu/plugin/apache/dubbo/proxy/DubboGrayInflightFilterTest.java)覆盖活跃计数。尚未验证 `p2c` 的配对释放。 |
| [gRPC](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-proxy/shenyu-plugin-rpc/shenyu-plugin-grpc/src/main/java/org/apache/shenyu/plugin/grpc/loadbalance/picker/ShenyuPicker.java) | 配置了上游时，每次选择重新创建候选对象。两种算法各自的初始得分都相同，按权重选择。未配置上游时使用随机选择器。 | 尚未验证跨请求的状态反馈和配对释放。 |
| [TCP](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-protocol/shenyu-protocol-tcp/src/main/java/org/apache/shenyu/protocol/tcp/connection/DefaultConnectionConfigProvider.java) | 每条连接重新创建候选对象，两种算法都按权重选择。一条连接可以承载多次请求。 | 尚未验证跨连接的状态反馈和配对释放。 |
| [Java SDK](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-sdk/shenyu-sdk-core/src/main/java/org/apache/shenyu/sdk/core/client/AbstractShenyuSdkClient.java) 和 [Feign](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-sdk/shenyu-sdk-feign/src/main/java/org/apache/shenyu/sdk/feign/ShenyuDiscoveryClient.java) | 每次选择重新创建候选对象，两种算法得分各自相同。权重相等时均匀随机选择。 | 尚未验证跨请求的状态反馈和配对释放。 |

响应式链路成功完成不保证 HTTP 状态码是 2xx。[Netty](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-httpclient/src/main/java/org/apache/shenyu/plugin/httpclient/NettyHttpClientPlugin.java) 或 [WebClient](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-httpclient/src/main/java/org/apache/shenyu/plugin/httpclient/WebClientPlugin.java) 收到响应头时，响应体可能还在传输。插件链或重试计数无法精确表示仍在传输的流或连接数。

[灰度发布](https://github.com/apache/shenyu/blob/v2.7.2/docs/canary-routing.md)决定哪些节点可以参与选择。[会话保持](https://github.com/apache/shenyu/blob/v2.7.2/docs/divide-sticky-session-affinity.md)可以复用可选节点中的已有绑定。两者都不增加新的算法名。
