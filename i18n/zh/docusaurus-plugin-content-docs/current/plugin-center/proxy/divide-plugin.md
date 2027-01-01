---
title: Divide插件
keywords: ["divide"]
description: divide插件
---

# 1. 概述

## 1.1 插件名称

* `divide`插件

## 1.2 适用场景

* 处理 `http协议` 请求
* 支持流量治理，例如a/b 测试、灰度测试
* 服务负载均衡
* 设置接口的超时时间

## 1.3 插件功能

* 支持根据 uri、header、query 等请求信息做流量的治理
* 支持配置负载均衡策略和服务预热。可用算法见下方规则配置中的 `loadBalance` 字段。
* 支持设置接口级别请求头最大值、请求体最大值、请求超时时间
* 支持设置超时重试策略和重试次数，目前重试策略支持：current（重试之前失败的服务器）和failover（重试其它服务器）

## 1.4 插件代码

* 核心模块 ```shenyu-plugin-divide```
* 核心类 ```org.apache.shenyu.plugin.divide.DividePlugin```

# 2. 如何使用插件

## 2.1 插件使用流程图

![](/img/shenyu/plugin/divide/procedure-cn.png)

## 2.2 导入 pom

- 在网关的 `pom.xml` 文件中添加插件 maven 配置。

```xml
  <dependency>
      <groupId>org.apache.shenyu</groupId>
      <artifactId>shenyu-spring-boot-starter-gateway</artifactId>
     <version>${project.version}</version>
  </dependency>
```

## 2.3 启用插件

- 在 `shenyu-admin` --> 基础配置 --> 插件管理 --> `divide` 设置为开启。

![](/img/shenyu/plugin/divide/enable-cn.png)

## 2.4 配置插件

### 2.4.1 在客户端项目配置文件中配置接入参数

  * 客户端接入方式和服务器地址，下面的示例使用了 http 接入方式，目前客户端支持的接入的方式有以下几种：http、zookeeper、etcd、nacos、consul，详细的接入配置参数请参考[客户端接入配置](../../user-guide/property-config/register-center-access.md)。
  * 客户端配置，包含协议名称以及服务的路由地址，这里请使用 http 协议，并且必须配置 contextPath 的值作为每个服务的路由地址。
  
```yaml
  shenyu:
    register:
      registerType: http
      serverLists: http://localhost:9095
      props:
        username: admin
        password: 123456
    client:
      http: # http 协议
        props:
          contextPath: /http # 每个服务的路由地址
```      

### 2.4.2 在 shenyu-admin 配置文件中配置 upstream 有效性的检测参数

下面的示例使用了 http 接入方式，目前客户端支持的接入的方式有以下几种：http、zookeeper、etcd、nacos、consul，详细的接入配置参数请参考[客户端接入配置](../../user-guide/property-config/register-center-access.md)。

> 只有 http 类型的注册中心才支持 upstream 检测

```yaml
  shenyu:
    register:
      registerType: http # 只有 http 类型的注册中心才支持检测 upstream
      serverLists: 
      props:
        checked: true # 默认为 ture，设置为 false，不检测
        zombieCheckTimes: 5 # 僵尸 upstream 最大检测次数，超过 5 次不再检测其有效性，默认为 5
        scheduledTime: 10 # 定时检测时间间隔，默认 10 秒
        zombieRemovalTimes: 60 # upstream 多少秒不在线认定为僵尸 upstream，默认 60 秒
```

### 2.4.3 在 shenyu-admin 配置 divide 插件的选择器和规则信息

客户端启动之后会在 shenyu-admin -> 插件列表 -> Proxy -> Divide 自动注册[选择器和规则](../../user-guide/admin-usage/selector-and-rule)信息。
![](/img/shenyu/plugin/divide/select-and-rule-cn.png)

#### 2.4.3.1 选择器的配置

divide 选择器示例，通用选择器配置请参考[选择器和规则](../../user-guide/admin-usage/selector-and-rule)。

![](/img/shenyu/plugin/divide/selector-cn.png)

##### 2.4.3.1.1 选择器处理信息配置

- `host`：填写 `localhost`，该字段暂时没使用。
- `ip:port`：`ip` 与端口，这里填写你真实服务的 `ip` + 端口。
- `protocol`：：`http` 协议，填写 `http://` 或者 `https://`，不填写默认为：`http://`
- `startupTime`： 启动时间，单位毫秒。
- `weight`：负载均衡权重，服务启动自动注册的默认值为 50。
- `warmupTime`：预热时间，单位毫秒，在预热中的服务器会计算瞬时权重，计算值会小于实际配置的权重，以保护刚启动的服务器，服务启动注册的默认值为 10。举个例子预热时间 100 毫秒，目前启动了 50 毫秒，配置的权重 50， 实际的权重是 25。
- `status`：开启或关闭，开始状态此处理器才有效。

#### 2.4.3.2 规则的处理信息配置

divide 规则示例，通用规则配置请参考[选择器和规则](../../user-guide/admin-usage/selector-and-rule)。

![](/img/shenyu/plugin/divide/rule-cn.png)

##### 2.4.3.2.1 规则处理信息配置

下列 `loadBalance`、`timeout`、`retry`、`retryStrategy` 和 `retryBackOffSpec` 字段描述已发布的 `v2.7.2` 实现；`requestTimeout` 与 `poolGroup` 仅在 `2.7.3-SNAPSHOT` 中提供。

各协议如何使用权重、预热和活跃计数，请参阅[负载均衡算法选择指南](./load-balancing.md)。

- `loadBalance`：为 HTTP 请求选择上游实例。ShenYu 2.7.2 支持 `random`（默认）、`roundRobin`、`hash`、`leastActive`、`p2c` 和 `shortestResponse`。`hash` 根据客户端 IP 执行一致性哈希。`leastActive` 优先选择正在处理请求数最少的实例，并在数量相同时按预热调整后的权重选择。
- `timeout`：调用`http`客户端的单次尝试超时时间，单位毫秒，默认值为 `3000`。在 `v2.7.2` 中，或 `2.7.3-SNAPSHOT` 未设置 `requestTimeout` 时，一次尝试在响应头到达时结束，因此该期限覆盖建连、等待响应和读取响应头，但不覆盖响应体。在 `2.7.3-SNAPSHOT` 中，设置 `requestTimeout`（包括 `0`）后，每次尝试变为 body-aware，并受该 `timeout` 上限约束；正的 `requestTimeout` 还会额外约束整个序列。
- `retry`：调用`http`客户端失败后的重试次数，默认值为 `3`。哪些失败会被重试取决于所选的 `retryStrategy` 与 `retryBackOffSpec`：旧版 `current` 策略重试 `TimeoutException`、`ConnectTimeoutException`、`ReadTimeoutException` 与 `IllegalStateException`，但排除 `DataBufferLimitException`；默认 FAILOVER 路径重试所有错误（`th -> true`）；而 `fixed` 与 `exponential` 只重试 `GET` 请求的瞬时传输失败（与 `failover` 搭配时还包括上游 5xx 状态）。因此，只有默认 FAILOVER 路径会重试 `DataBufferLimitException`。
- `headerMaxSize`：请求`header`的最大值。
- `requestMaxSize`：请求体的最大值。
- `retryStrategy`：从`2.4.3版本`开始支持，失败后的重试策略，默认`current`以保持对低版本的兼容。 比如下游有3个服务`http://localhost:1111`、`http://localhost:1112`和`http://localhost:1113`，假设第一次负载均衡到`http://localhost:1111`并且`调用失败`。使用`current`策略会继续重试调用`http://localhost:1111`；使用`failover`策略会通过`负载均衡`重试调用到其他服务如`http://localhost:1112`，此时如果又失败了，则调用到`http://localhost:1113`，直到没有可用的服务为止。
- `retryBackOffSpec`：重试之间的退避策略，默认为 `default`。`retryStrategy=current` 时，`default` 使用带上限的随机退避（初始 20 毫秒、上限 20 秒、抖动 0.5）；`fixed` 使用固定 2 秒延迟；`exponential` 使用从 500 毫秒起、上限 5 秒的指数退避。`retryStrategy=failover` 时，`default` 立即重试且没有退避，而 `fixed` 与 `exponential` 仍使用各自的延迟。在 `v2.7.2` 中，`current` 以及 `fixed`/`exponential` 的重试（包括 FAILOVER）受总预算 `(retry + 1) * timeout + retry * maximumBackoff` 约束，其中 `maximumBackoff` 分别为 20 秒、2 秒或 5 秒；默认 FAILOVER 路径既没有该预算，也没有退避。
- `requestTimeout`：可选的整请求期限，单位毫秒，仅在 `2.7.3-SNAPSHOT` 中提供。省略（`null`）时进入旧模式：每次尝试只受 `timeout` 约束到响应头为止，序列由隐式总预算 `(retry + 1) * timeout + retry * maximumBackoff` 兜底，默认 FAILOVER 路径除外。正值会约束整个重试序列——所有尝试、之间的退避以及响应体的写回——期限到期时返回 `HTTP 504`；此时隐式总预算被跳过，因为该期限已接管整个序列。`0` 会关闭整请求计时器并跳过隐式预算，但每次尝试仍是 body-aware，且仍受 `timeout` 上限约束。
- `poolGroup`：可选，仅在 `2.7.3-SNAPSHOT` 中提供。选择 `shenyu.httpclient.pool-groups` 定义的命名连接池（见网关属性配置页）。未知的分组名称会返回 `HTTP 503`，而不会回退到共享的默认连接池。

在 `v2.7.2` 中，旧版 `current` 策略把尝试次数耗尽映射为 `HTTP 408`（"超过最大重试次数"）。`fixed` 与 `exponential` 会重新抛出最后一次失败，传输层超时表现为 `HTTP 504`。`failover` 仍使用 `retry` 次数：没有健康上游时返回 `HTTP 503`，而配置的尝试超时耗尽映射为 `HTTP 504`，不是 503 或 408。对于有预算的路径，总预算先到期时返回 `HTTP 504`。

在 `2.7.3-SNAPSHOT` 中，配置 `requestTimeout`（包括 `0`）且终态失败是 `TimeoutException` 时，该失败会被重新抛出并映射为 `HTTP 504`，而不是 `HTTP 408`；其他终态失败仍按 `HTTP 408` 映射。正的 `requestTimeout` 先到期时返回 `HTTP 504`。

状态码只能在响应头尚未写回时设置。一旦流式响应已经开始下发，之后到期的期限只能截断响应体，而无法替换客户端已经收到的状态码。

* 普通请求的每一次尝试受 `timeout`（默认 3000 毫秒）约束。使用默认 `current` 策略时，重试次数耗尽返回 `HTTP 408`；总预算先到期则返回 `HTTP 504`。
* 慢速流式响应（SSE、长轮询）是另一种情况。在 `v2.7.2` 中，或 `2.7.3-SNAPSHOT` 未设置 `requestTimeout` 时，只要读取持续完成，活跃的流就可以超过 `timeout`。在 `v2.7.2` 中，应按预期流时长设置传输层超时。在 `2.7.3-SNAPSHOT` 中，可设置正的 `requestTimeout` 来约束含响应体在内的整个序列；`requestTimeout: 0` 时整请求计时器关闭，但每次尝试仍是 body-aware，并受 `timeout` 上限约束。仅禁用 `shenyu.httpclient.responseTimeout` 并不会移除传输层的读取期限（`shenyu.httpclient.readTimeout` 与各 idle 阈值）。

## 2.5 示例

### 2.5.1 按请求头进行 A/B 测试 {#divide-canary}

**开发版（2.7.3-SNAPSHOT）。** 以下示例改编自 [#8151](https://github.com/apache/shenyu/pull/8151) 的 [Canary 路由指南](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/canary-routing.md)，依据 ShenYu `59c9f004` 的实现编写。启用前，确认 Admin 和所有网关均支持 Canary 路由、粘性会话和节点排空。

在网关所在主机的空目录中启动两个 HTTP 服务。使用回环地址的前提是服务与网关共享网络命名空间。访问 `GET /version` 时，两个服务分别返回各自的版本名。

```shell
mkdir stable canary
printf 'stable\n' > stable/version
printf 'canary\n' > canary/version
python3 -m http.server 8081 --bind 127.0.0.1 --directory stable &
stable_pid=$!
python3 -m http.server 8082 --bind 127.0.0.1 --directory canary &
canary_pid=$!
```

在测试环境中为 Divide 创建并启用匹配 `/version` 的[选择器和规则](../../user-guide/admin-usage/selector-and-rule.md)。使用 LOCAL 服务发现和默认的 Canary 决策服务，选择未启用开发者配置的选择器。测试请求中省略 `specify-domain` 请求头。[注册两个上游节点并添加标签](../../user-guide/discovery/discovery-mode.md#divide-labels)，保留 `selector.json` 供更新规则时使用。

将以下规则处理配置保存为 `canary-handle.json`。外层规则匹配路径，`handle` 内的 `canary.conditions` 让带有 `X-Canary-Eligible: yes` 的请求进入 Canary 池，其余请求进入 Stable 池。

```json
{
  "loadBalance": "random",
  "timeout": 3000,
  "retry": 0,
  "retryStrategy": "current",
  "canary": {
    "enabled": true,
    "conditions": [
      {"paramType": "header", "paramName": "X-Canary-Eligible", "operator": "=", "paramValue": "yes"}
    ],
    "matchMode": 0,
    "percentage": 100,
    "stickyKey": {"paramType": "header", "paramName": "X-Canary-Key"},
    "stableLabels": {"release": "stable"},
    "canaryLabels": {"release": "canary"},
    "fallbackPolicy": "STABLE"
  }
}
```

通过已认证的 Admin 客户端将 `GET /rule/{id}` 的响应保存为 `rule.json`。用 `jq` 将示例配置合并到现有的 `handle` 中，再编码为 JSON 字符串。命名空间取自选择器。

```shell
jq -e --slurpfile selector selector.json --slurpfile handle canary-handle.json '
  .data | select(.selectorId == $selector[0].data.id) |
  {id, selectorId, name, matchMode, enabled, logged, sort, matchRestful,
   namespaceId: $selector[0].data.namespaceId,
   ruleConditions: [.ruleConditions[] | {id, ruleId, paramType, paramName, operator, paramValue}],
   handle: ((.handle | fromjson) + $handle[0] | tojson)}
' rule.json > rule-update.json
```

将 `rule-update.json` 提交到 `PUT /rule/{id}`。每次修改 `canary-handle.json` 后，重新读取最新规则，生成请求体并检查 Admin 响应中的 `code: 200` 和 `data: 1`（已更新一条规则）。等待**所有网关**应用规则和服务发现配置。逐一向各网关发送以下两个请求，预期依次返回 `stable` 和 `canary`。

```shell
curl -fsS http://localhost:9195/version
curl -fsS -H 'X-Canary-Eligible: yes' http://localhost:9195/version
```

### 2.5.2 灰度发布与回滚

将 `conditions` 改为 `[]`，让所有命中规则的请求参与分流。在测试环境中先将 `percentage` 设为 `0`（Stable）和 `100`（Canary）分别验证，再设为 `10`。每次修改后都要重新提交并等待同步。

```shell
curl -fsS http://localhost:9195/version
for id in user-1 user-1 user-2 user-3; do
  curl -fsS -H "X-Canary-Key: $id" http://localhost:9195/version
done
```

比例为 10% 时，第一个请求返回 `stable`。两个池都健康时，两次 `user-1` 请求应返回相同版本。百分比作用于用户标识的哈希桶，样本较小时可能全部返回 `stable`。

| 规则配置 | Divide 选择上游池的方式 |
| --- | --- |
| `enabled` | 默认为 `false`。保留 `canary` 对象并禁用时，仍按标签选择 Stable 节点。删除该对象或设为 `null` 会恢复原有路由逻辑，包括 `gray` 行为。 |
| `conditions`、`matchMode` | 省略条件或使用空数组时，所有命中规则的请求都参与分流。`0`（默认）要求全部条件满足（AND），`1` 要求至少一个条件满足（OR）。匹配失败时选择 Stable。 |
| `percentage`、`stickyKey` | `0`（默认）选择 Stable。启用后，比例为 `1` 至 `99` 时必须配置 `stickyKey`。Divide 将规则 ID 与提取的标识一起做哈希运算。标识缺失或为空白时选择 Stable。比例为 `100` 时，满足条件的请求直接进入 Canary 池，无需标识。 |
| `stableLabels`、`canaryLabels` | 即使禁用也必须配置两个标签集合。键和值均为非空白字符串，两个集合至少有一个同名键的值不同。节点必须匹配所属池的所有标签，可以有额外标签。 |
| `fallbackPolicy` | 初选 Canary 时若没有健康候选节点，`STABLE`（默认）会尝试一次 Stable 池，`REJECT` 返回 HTTP 503。直接选择或回退到 Stable 时，若该池为空，Divide 返回 HTTP 503。 |

Divide **先确定上游池，再进行熔断准入检查**。若熔断器拦截所有候选节点，Divide 返回 HTTP 503。熔断拒绝和后续的后端调用失败都不会触发切换到 Stable 的逻辑。重试沿用已确定的池，包括初选时回退到的 Stable 池。只要 `canary` 非 `null`，即使已禁用，[校验器](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/shenyu-common/src/main/java/org/apache/shenyu/common/dto/convert/rule/canary/CanaryConfigValidator.java#L53-L74)在 `retry > 0` 时也只接受 `retryStrategy: "current"`（默认），即重试已选节点。此时配置 `failover` 会被拒绝。示例使用 `retry: 0` 关闭重试。

#### 将客户端绑定到同一节点

`canary.stickyKey` 决定上游池。可选的[粘性会话](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/divide-sticky-session-affinity.md)在**池内**复用节点，默认关闭。要试用此功能，在规则 `handle` 中与 `canary` 同级的位置添加 `sticky`，并将占位符替换为各网关共享的私密签名密钥。

```json
{
  "sticky": {
    "enabled": true,
    "secrets": ["<replace-with-a-private-key>"],
    "maxAgeSeconds": 3600,
    "onUnavailable": "REBIND"
  }
}
```

使用上述配置时，`loadBalance` 为新会话选择节点。Divide 签发带 HMAC 签名的 Cookie，默认有效期为一小时。默认名称为 `Shenyu-Route-` 加上规则 ID 的 SHA-256 摘要的前 12 个十六进制字符。显式指定其他名称时按原样使用。同一主机下使用相同名称的规则会互相覆盖 Cookie（`Path=/`）。如果 Cookie 缺失、无效、已过期或属于其他规则，即使采用 `STRICT`，也会按新会话分配节点。

有效绑定只能复用已选池中健康、就绪、未处于排空状态且通过熔断检查的节点。如果绑定的节点失去资格，`REBIND`（默认）会重新选择可用节点并更新 Cookie，`STRICT` 则返回 HTTP 503。下游重试不会改写原绑定。

`secrets` 中的第一把密钥用于签名，所有密钥都可用于验签。轮换时先将 `[old, new]` 同步到所有网关，再同步 `[new, old]`。从最后一个网关停止使用旧密钥签名时算起，保留旧密钥验签，等满一个 Cookie 有效期后再发布 `[new]`。

#### 验证节点排空并回滚

1. 设置 `conditions: []` 和 `percentage: 100`，启用粘性会话，执行 `curl -i -c route.jar http://localhost:9195/version`。预期返回 `canary` 和 `Set-Cookie` 响应头。
2. [排空唯一的 Canary 节点](../../user-guide/discovery/discovery-mode.md#divide-draining)并等待同步。执行 `curl -i -b route.jar http://localhost:9195/version`。使用 `STABLE` 和 `REBIND` 时，预期返回 `stable` 和新 Cookie。改用 `STRICT` 后，携带原文件中的 Cookie 重试会收到 HTTP 503，未携带 Cookie 的新请求仍会到达 Stable。改用 `REJECT` 后，即使是新请求也会收到 HTTP 503。
3. 恢复 `STABLE` 和 `REBIND`，清除排空标记，验证 Canary 能再次接收请求。正式发布时，从 `0` 开始逐步提高比例，每次调整后观察两个池的错误率和延迟。
4. 回滚前确认 Stable 容量充足。使用 `REBIND` 可让持有有效 Canary Cookie 的客户端转到 Stable，使用 `STRICT` 时这些绑定会触发 HTTP 503。将 `canary.enabled` 设为 `false`，等待所有网关同步，验证返回 `stable` 后再排空 Canary。

如需恢复原有路由，在 `canary-handle.json` 中显式设置 `"canary": null`。`jq` 合并时会保留省略的字段。先检查原有的 `gray` 标记，因为这些节点可能再次收到流量。

测试完成后，禁用测试路由，等待请求处理完毕，再在启动服务的终端中执行 `kill "$stable_pid" "$canary_pid"` 停止服务。

# 3. 如何禁用插件

- 在 `shenyu-admin` --> 基础配置 --> 插件管理 --> `divide` 设置为禁用。

![](/img/shenyu/plugin/divide/disable-cn.png)
