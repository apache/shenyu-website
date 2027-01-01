---
title: Divide Plugin
keywords: ["divide"]
description: divide plugin
---

# 1. Overview

## 1.1 Plugin Name

* `divide` Plugin

## 1.2 Appropriate Scenario

* Handling `http protocol` requests.
* Support traffic management, such as a/b test, grayscale test.
* Service Load Balancing.
* Set request timeout.

## 1.3 Plugin functionality

* Supports traffic management based on request information such as uri, header, and query.
* Supports configurable load balancing and service warm-up. See `loadBalance` in the rule configuration below for supported algorithms.
* Supports setting the maximum value of the request header, the maximum value of the request body, and the request level timeout.
* Supports setting the timeout retry policy and the number of retries. Currently, the retry policy supports: current (retrying the server that failed before) and failover (retrying other servers).

## 1.4 Plugin Code

* Core module is ```shenyu-plugin-divide```.
* Core class is ```org.apache.shenyu.plugin.divide.DividePlugin```.

# 2. How to use plugin

## 2.1 Plugin-use procedure chart

![](/img/shenyu/plugin/divide/procedure-en.png)

## 2.2 Import pom

- Import maven in shenyu-bootstrap project's `pom.xml` file.

```xml
  <dependency>
      <groupId>org.apache.shenyu</groupId>
      <artifactId>shenyu-spring-boot-starter-gateway</artifactId>
     <version>${project.version}</version>
  </dependency>
```

## 2.3 Enable plugin

- In `shenyu-admin` --> BasicConfig --> Plugin --> `divide` set Status enable.

![](/img/shenyu/plugin/divide/enable-en.png)

## 2.4 Config plugin

### 2.4.1 Configure access parameters in the client project configuration file

* Client access method and server address. The following example uses the http access method. Currently, the client supports the following access methods: http, zookeeper, etcd, nacos, consul. For detailed access configuration parameters, please refer to [Client Access Configuration](../../user-guide/property-config/register-center-access.md).
* Client configuration, including the protocol name and the routing address of the service, please use the http protocol here, and the value of contextPath must be configured as the routing address of each service.

```yaml
  shenyu:
    register:
      registerType: http
      serverLists: http://localhost:9095
      props:
        username: admin
        password: 123456
    client:
      http: # http protocol
        props:
          contextPath: /http # routing address for each service
```      

### 2.4.2 Configure upstream validity detection parameters in the shenyu-admin configuration file

The following example uses the http access method. Currently, the client supports the following access methods: http, zookeeper, etcd, nacos, consul. For detailed access configuration parameters, please refer to [Client Access Configuration](../../user-guide/property-config/register-center-access.md).
> Only http-type registries support upstream detection.

```yaml
  shenyu:
    register:
      registerType: http # Only http-type register center support upstream detection.
      serverLists: 
      props:
        checked: true # The default is true, set to false, do not detect.
        zombieCheckTimes: 5 # The maximum number of zombie upstream detections. If it exceeds 5 times, its validity will no longer be detected. The default value is 5.
        scheduledTime: 10 # Timing detection interval, the default is 10 seconds.
        zombieRemovalTimes: 60 # How many seconds the upstream is offline to be considered as a zombie upstream, the default is 60 seconds.
```

### 2.4.3 Configure the selector and rule information of the divide plugin in shenyu-admin

After the client is started, the [selector and rule](../../user-guide/admin-usage/selector-and-rule) information will be automatically registered in shenyu-admin -> Plugin List -> Proxy -> Divide.

![](/img/shenyu/plugin/divide/select-and-rule-en.png)

#### 2.4.3.1 Selector configuration

Example of divide selector. For general selector configuration, please refer to [Selectors and Rules](../../user-guide/admin-usage/selector-and-rule).

![](/img/shenyu/plugin/divide/selector-en.png)

##### 2.4.3.1.1 Selector handling information configuration

- `host`: fill in `localhost`, this field is not used currently.
- `ip:port`: `ip` and port, fill in the `ip` + port of your real service here.
- `protocol`: `http` protocol, fill in `http:` or `https:`, if not fill in, the default is: `http:`.
- `startupTime`: Startup time in milliseconds.
- `weight`: load balancing weight, the default value of service startup automatic registration is 50.
- `warmupTime`: Warmup time, in milliseconds. The server during warmup will calculate the instantaneous weight, and the calculated value will be smaller than the actual configured weight to protect the server just started. The default value of service startup registration is 10. For example, the warm-up time is 100 milliseconds, the current startup is 50 milliseconds, the configured weight is 50, and the actual weight is 25.
- `status`: On or off, this selector is valid only in the on state.

#### 2.4.3.2 Processing information configuration of rules

Example of divide rule. For general rule configuration, please refer to [selectors and rules](../../user-guide/admin-usage/selector-and-rule).

![](/img/shenyu/plugin/divide/rule-en.png)

##### 2.4.3.2.1 Rule processing information configuration

The `loadBalance`, `timeout`, `retry`, `retryStrategy` and `retryBackOffSpec` fields below describe the released `v2.7.2` implementation. `requestTimeout` and `poolGroup` are available only in `2.7.3-SNAPSHOT`.

See [load balancing by protocol](./load-balancing.md) for weights, warm-up and active request tracking.

- `loadBalance`: Selects an upstream for HTTP requests. In ShenYu 2.7.2, the supported values are `random` (default), `roundRobin`, `hash`, `leastActive`, `p2c`, and `shortestResponse`. The `hash` strategy uses consistent hashing by client IP. The `leastActive` strategy selects the upstream with the fewest in-flight requests and uses warm-up-adjusted weights to break ties.
- `timeout`: The timeout of a single call attempt to the `http` client, in milliseconds, the default value is 3000. In `v2.7.2`, or with `requestTimeout` omitted in `2.7.3-SNAPSHOT`, an attempt ends when the response headers arrive, so the deadline covers establishing the connection, waiting for the response and reading the headers - not the response body. In `2.7.3-SNAPSHOT`, configuring `requestTimeout` (including `0`) makes each attempt body-aware and caps it by this `timeout`; a positive `requestTimeout` additionally bounds the whole sequence.
- `retry`: The number of retries after a failed call, the default value is 3. Eligibility depends on the selected `retryStrategy` and `retryBackOffSpec`: the legacy `current` strategy retries `TimeoutException`, `ConnectTimeoutException`, `ReadTimeoutException` and `IllegalStateException`, but excludes `DataBufferLimitException`; the default FAILOVER path retries every error (`th -> true`), while `fixed` and `exponential` retry only `GET` requests and their transient transport failures (plus upstream 5xx statuses when used with `failover`). `DataBufferLimitException` is therefore retried only by the default FAILOVER path.
- `headerMaxSize`: The maximum value of the requested `header`.
- `requestMaxSize`: The maximum value of the request body.
- `retryStrategy`: Supported since `2.4.3`, retry strategy after failure, default `current` to maintain compatibility with lower versions. For example, there are 3 downstream services `http:localhost:1111`, `http:localhost:1112` and `http:localhost:1113`, assuming the first load balancing to `http:localhost:1111` and `call failed`. Using the `current` strategy will continue to retry calling `http:localhost:1111`; using the `failover` strategy will retry calling other services such as `http:localhost:1112` through the `load balancing`, if it fails again at this time , call to `http:localhost:1113` until no service is available.
- `retryBackOffSpec`: The back-off used between retries, the default is `default`. With `retryStrategy=current`, `default` uses a capped random back-off (20 ms initial, 20 s cap, 0.5 jitter); `fixed` uses a flat 2 s delay; `exponential` uses an exponential back-off starting at 500 ms with a 5 s cap. With `retryStrategy=failover`, `default` retries immediately with no back-off, while `fixed` and `exponential` keep their respective delays. In `v2.7.2`, `current` retries and `fixed`/`exponential` retries (including FAILOVER) are guarded by the aggregate budget `(retry + 1) * timeout + retry * maximumBackoff`, where `maximumBackoff` is 20 s, 2 s or 5 s respectively; the default FAILOVER path has neither this budget nor back-off.
- `requestTimeout`: Optional whole-request deadline in milliseconds, available only in `2.7.3-SNAPSHOT`. Omitted (`null`) selects the legacy mode: each attempt is bounded by `timeout` only up to the response headers, and the sequence is guarded by an implicit aggregate budget `(retry + 1) * timeout + retry * maximumBackoff`, except for the default FAILOVER path, where neither the budget nor back-off applies. A positive value bounds the whole retry sequence - every attempt, the back-off in between and writing the response body - and an expired deadline returns `HTTP 504`; the implicit aggregate budget is skipped because this deadline owns the sequence. `0` disables the whole-request timer and skips the implicit budget, but each attempt remains body-aware and is still capped by `timeout`.
- `poolGroup`: Optional, available only in `2.7.3-SNAPSHOT`. Selects a named connection pool defined in `shenyu.httpclient.pool-groups` (see the gateway property config page). An unknown group name returns `HTTP 503` instead of falling back to the shared default pool.

In `v2.7.2`, the legacy `current` strategy maps attempt-count exhaustion to `HTTP 408` ("the maximum number of retry times has been exceeded"). `fixed` and `exponential` rethrow the last failure, which surfaces as `HTTP 504` for transport timeouts. `failover` still uses the `retry` count: it returns `HTTP 503` when no healthy upstream remains, but an exhausted configured attempt timeout maps to `HTTP 504`, not 503 or 408. For the budgeted paths, expiry of the aggregate retry budget returns `HTTP 504`.

In `2.7.3-SNAPSHOT`, when `requestTimeout` is configured (including `0`) and the terminal failure is a `TimeoutException`, that failure is rethrown and maps to `HTTP 504` instead of `HTTP 408`; other terminal failures keep the `HTTP 408` mapping. When a positive `requestTimeout` expires first, the client returns `HTTP 504`.

A status can only be set while the response headers are still unwritten. Once a streaming response has been committed, a deadline that expires afterwards can only truncate the body, not replace the status the client already received.

* An ordinary request is bounded per attempt by `timeout` (3000 ms by default). With the default `current` strategy, exhausting the retry count returns `HTTP 408`; if the aggregate budget expires first, the result is `HTTP 504`.
* A slow streaming response (SSE, long polling) is a different case. In `v2.7.2`, or with `requestTimeout` omitted in `2.7.3-SNAPSHOT`, an active stream can outlive `timeout` as long as the reads keep completing. In `v2.7.2`, size the transport timeouts for the expected stream. In `2.7.3-SNAPSHOT`, set a positive `requestTimeout` to bound the whole sequence including the body; with `requestTimeout: 0`, the whole-request timer is off, but each attempt remains body-aware and is capped by `timeout`. Disabling `shenyu.httpclient.responseTimeout` alone does not remove the transport-level read deadlines (`shenyu.httpclient.readTimeout` and the idle thresholds).

## 2.5 Examples

### 2.5.1 A/B test by request header {#divide-canary}

**Development build (2.7.3-SNAPSHOT).** These examples adapt the [Canary routing guide](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/canary-routing.md) from [#8151](https://github.com/apache/shenyu/pull/8151). They cover ShenYu `59c9f004`. Before enabling these settings, verify that Admin and every gateway include support for Canary, sticky sessions and draining.

Start two HTTP servers in an empty directory on the gateway host. These loopback addresses assume a shared network namespace. Each server returns its version at `GET /version`.

```shell
mkdir stable canary
printf 'stable\n' > stable/version
printf 'canary\n' > canary/version
python3 -m http.server 8081 --bind 127.0.0.1 --directory stable &
stable_pid=$!
python3 -m http.server 8082 --bind 127.0.0.1 --directory canary &
canary_pid=$!
```

Create an enabled Divide [selector and rule](../../user-guide/admin-usage/selector-and-rule.md) matching `/version` in a test environment. Use LOCAL discovery, the default Canary decision service and a selector without a developer profile. Send requests without the `specify-domain` override. [Register and label both upstreams](../../user-guide/discovery/discovery-mode.md#divide-labels) and keep `selector.json` for the rule update.

Save the following rule handle as `canary-handle.json`. The outer rule matches the path. Inside `handle`, `canary.conditions` lets requests with `X-Canary-Eligible: yes` reach Canary. The other requests go to Stable.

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

With an authenticated Admin client, save the `GET /rule/{id}` response as `rule.json`. Use `jq` to merge the example into the existing handle and encode it as a JSON string. The selector supplies the namespace.

```shell
jq -e --slurpfile selector selector.json --slurpfile handle canary-handle.json '
  .data | select(.selectorId == $selector[0].data.id) |
  {id, selectorId, name, matchMode, enabled, logged, sort, matchRestful,
   namespaceId: $selector[0].data.namespaceId,
   ruleConditions: [.ruleConditions[] | {id, ruleId, paramType, paramName, operator, paramValue}],
   handle: ((.handle | fromjson) + $handle[0] | tojson)}
' rule.json > rule-update.json
```

Submit `rule-update.json` to `PUT /rule/{id}`. For each change, edit `canary-handle.json`, read the latest rule, regenerate the body and check the Admin response for `code: 200` and `data: 1` (one rule updated). Wait for **every gateway** to apply the rule and discovery updates. Run both requests against each gateway. The first should return `stable` and the second `canary`.

```shell
curl -fsS http://localhost:9195/version
curl -fsS -H 'X-Canary-Eligible: yes' http://localhost:9195/version
```

### 2.5.2 Gradual rollout and rollback

Set `conditions` to `[]` to include all requests matching the rule. Check `percentage` at `0` (Stable) and `100` (Canary) in the test environment, then set it to `10`. Repeat the update and synchronization steps after each edit.

```shell
curl -fsS http://localhost:9195/version
for id in user-1 user-1 user-2 user-3; do
  curl -fsS -H "X-Canary-Key: $id" http://localhost:9195/version
done
```

At 10%, the first request returns `stable`. With both pools healthy, the two `user-1` requests should return the same version. The percentage applies to identifier buckets, so a small sample can return only `stable`.

| Rule setting | How Divide selects a pool |
| --- | --- |
| `enabled` | Defaults to `false`. A disabled `canary` object still selects labeled Stable nodes. Removing it or setting it to `null` restores legacy routing, including `gray`. |
| `conditions`, `matchMode` | Missing or empty conditions admit all matching requests. `0` (default) requires all conditions (AND), `1` requires any (OR). A failed match selects Stable. |
| `percentage`, `stickyKey` | `0` (default) selects Stable. At `1`–`99`, an enabled rule requires `stickyKey`. Divide hashes the rule ID and extracted value together. A missing or blank value selects Stable. At `100`, requests passing the conditions go to Canary without a key. |
| `stableLabels`, `canaryLabels` | Both maps are required even when disabled. Use nonblank string keys and values with at least one shared key whose values differ. A node must match every label in its pool. Extra labels are allowed. |
| `fallbackPolicy` | When Canary is selected but initially has no healthy candidates, `STABLE` (default) tries Stable once. `REJECT` returns HTTP 503. If Stable is selected directly or by fallback and its pool is empty, Divide returns HTTP 503. |

Divide resolves the pool **before** circuit-breaker admission. If the breaker blocks every candidate, Divide returns HTTP 503. Neither breaker rejection nor a later backend failure triggers a switch to Stable. Retries stay in the resolved pool, including after an initial fallback. With any non-null `canary`, even when disabled, the [validator](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/shenyu-common/src/main/java/org/apache/shenyu/common/dto/convert/rule/canary/CanaryConfigValidator.java#L53-L74) accepts `retry > 0` only with `retryStrategy: "current"` (the default), which retries the selected node. It rejects `failover` with positive retries. The example disables retries with `retry: 0`.

#### Keep a client on one upstream

`canary.stickyKey` determines the pool. Optional [sticky session affinity](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/divide-sticky-session-affinity.md) reuses a node **inside** that pool and is disabled by default. To try it, add `sticky` alongside `canary` in the handle. Replace the placeholder with a private signing key shared by the gateways.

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

With this configuration, `loadBalance` chooses a node for a new session. Divide issues an HMAC-signed cookie valid for one hour by default. The default name is `Shenyu-Route-` followed by the first 12 hex characters of the rule ID's SHA-256 digest. Other explicit names are used verbatim. Rules sharing one name on the same host overwrite each other's cookies (`Path=/`). A missing, invalid, expired or foreign-rule cookie starts a new allocation, even under `STRICT`.

A valid binding can reuse only a healthy, ready, non-draining node in the resolved pool that the breaker admits. If the bound node is ineligible, `REBIND` (default) chooses another admitted node and updates the cookie. `STRICT` returns HTTP 503. Downstream retries never rewrite the original binding.

The first entry in `secrets` signs cookies and all entries verify them. To rotate keys, synchronize `[old, new]` across all gateways, then synchronize `[new, old]`. Keep the old verification key for a full cookie lifetime after the last gateway stops signing with it, then deploy `[new]`.

#### Test a drain and roll back

1. With `conditions: []`, `percentage: 100` and sticky sessions enabled, run `curl -i -c route.jar http://localhost:9195/version`. Expect `canary` and a `Set-Cookie` header.
2. [Drain the only Canary node](../../user-guide/discovery/discovery-mode.md#divide-draining) and wait for synchronization. Run `curl -i -b route.jar http://localhost:9195/version`. With `STABLE` and `REBIND`, expect `stable` and a replacement cookie. Replay the original file under `STRICT` to see HTTP 503. A fresh request without the cookie still reaches Stable. With `REJECT`, even that fresh request returns HTTP 503.
3. Restore `STABLE` and `REBIND`, clear the drain marker and verify that Canary serves traffic again. For a rollout, start at `0` and increase the percentage in steps. Check errors and latency in both pools after each change.
4. To roll back, verify Stable capacity. Use `REBIND` to move clients with valid Canary cookies to Stable, or expect HTTP 503 for those bindings under `STRICT`. Set `canary.enabled` to `false`, wait for all gateways and verify `stable` before draining Canary.

To restore legacy routing, set `"canary": null` in `canary-handle.json`. The `jq` merge preserves omitted fields. Check the original `gray` flags first because those nodes can receive traffic again.

After testing, disable the test route, wait for traffic to finish and stop the servers in the original shell with `kill "$stable_pid" "$canary_pid"`.

# 3. How to disable plugin

- In `shenyu-admin` --> BasicConfig --> Plugin --> `divide` set Status disable.

![](/img/shenyu/plugin/divide/disable-en.png)
