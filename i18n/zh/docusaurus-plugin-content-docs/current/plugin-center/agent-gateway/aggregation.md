---
title: 远程工具聚合
sidebar_label: 远程聚合
sidebar_position: 3
description: 配置远程 MCP 服务，授权调用工具，并在目录不可用时恢复服务。
---

请先用 [2.7.3-SNAPSHOT 开发版源码](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)完成[快速入门](./quick-start)。本例在本地 `ping` 工具之外，接入远程服务的 `lookup` 工具。该工具接收字符串参数 `orderId`。请将下方三处示例地址都替换为实际服务地址。

## 配置网关部署参数

将快速入门中 `key-auth` 绑定的授权改为 `tool-grants: [ping, orders.lookup]`，配置以下属性并重启网关。

```properties
shenyu.plugins.agent.gateway.enabled=true
shenyu.plugins.agent.gateway.aggregation.enabled=true
shenyu.plugins.agent.gateway.aggregation.allowed-endpoints=https://192.0.2.10:443/mcp
shenyu.plugins.agent.gateway.aggregation.credentials-directory=/run/shenyu/mcp-credentials
```

`allowed-endpoints` 使用 IPv4 地址和明确的端口号。HTTPS 证书必须受信任，且 SAN 中要包含该 IP。本地测试还可以使用 `http://127.0.0.1:<port>/<path>`。此列表不接受域名、IPv6、链路本地地址和云元数据地址。请求不跟随重定向，也不走代理。只有运维人员能设置允许访问的地址。Admin 和调用方都无法扩大访问范围，调用工具时也不能传入目标 URL。

在 `credentials-directory` 下挂载 `service/orders/v1.json`，仅允许网关服务和运维人员读取。将 `bearerToken` 替换为上游服务令牌。网关会逐项核对文件和插件配置中的名称、地址、凭据引用及版本。

```json
{
  "name": "orders",
  "endpoint": "https://192.0.2.10:443/mcp",
  "credentialRef": "service/orders",
  "credentialVersion": "v1",
  "bearerToken": "<service-token>"
}
```

## 添加服务并授权调用

在 Admin 中保存以下**插件配置**。只使用本地工具时可留空或填写 `{}`。保存或导入时会校验顶层字段，未知字段会被拒绝。此开发版还支持独立的 `admission` 策略。

```json
{
  "aggregation": {
    "revision": "orders-v1",
    "servers": [
      {
        "name": "orders",
        "endpoint": "https://192.0.2.10:443/mcp",
        "credentialRef": "service/orders",
        "credentialVersion": "v1"
      }
    ]
  }
}
```

网关按 `shenyu.namespace` 同步插件配置，每个应用上下文独立维护目录。网关会检查本地与远程工具是否重名，并发布完整的目录快照。名称区分大小写。远程工具名为 `server.tool`，例如 `orders` 上的 `lookup` 在网关中叫 `orders.lookup`。

发现工具后，修改 `/demo/tools` 对应的**规则处理配置**。

```json
{
  "trafficType": "mcp",
  "mcp": {"allowedTools": ["ping", "orders.lookup"]}
}
```

1. 按快速入门发送 `tools/list`，应能看到两个工具。按原来的方式调用 `ping`。
2. 再次发送 `tools/call`。将请求头改成 `Mcp-Name: orders.lookup`，将 `params.name` 设为 `orders.lookup`，将 `params.arguments` 设为 `{"orderId":"A17"}`，保留 `_meta`。在测试服务上确认请求使用固定服务凭据。网关不会转发调用方的 Authorization、Cookie、主体、会话或身份元数据。
3. 从绑定的授权列表中移除 `orders.lookup` 并重启。此时列表只剩 `ping`，调用 `orders.lookup` 返回 HTTP 403 / JSON-RPC `-32602`。恢复授权并重启后继续。

## 轮换凭据和恢复目录

创建 `service/orders/v2.json`，写入新令牌并将 `credentialVersion` 设为 `v2`。在插件配置中将 `revision` 改为 `orders-v2`，将对应服务的 `credentialVersion` 改为 `v2`。确认新快照可用后再删除旧文件。每次操作都会持有一份目录快照，执行中的调用会继续使用原有凭据，直到调用结束。

此开发版收到无效配置时，旧快照最多可用到原定的过期时间。收到有效的替换配置后，网关会先撤下旧快照再解析凭据。在临时测试环境中，可以提交格式正确但凭据文件缺失的新版本。此时目录已启用但缺少完整快照，连 `tools/list` 和本地 `ping` 都会返回 HTTP 503 / JSON-RPC `-32023`。网关不会自动回退到历史快照或本地模式。

恢复凭据文件后，保存新版本的插件配置即可恢复。如果要移除远程服务，先从规则中删除相应的工具名和资源名，再保存以下空目录配置。规则中残留未注册的名称可能导致 HTTP 500 / JSON-RPC `-32603`。

```json
{"aggregation":{"revision":"local-only","servers":[]}}
```

## 协议和限制

[2.7.2 发布版](https://downloads.apache.org/shenyu/2.7.2/)的出站协议固定为 `2025-06-18`，也是本例默认使用的 `legacy-2025-06-18`。网关依次发送 `initialize`、`notifications/initialized` 和分页的 `tools/list`，上游提供会话 ID 时会复用该 ID，并通过 DELETE 关闭会话。入站请求独立校验，仍使用快速入门中的 `2026-07-28`。

开发版还可为服务设置 `protocolProfile: native-2026-07-28`，采用无状态的发现和调用方式。部署侧也可单独配置 `aggregation.allowed-routes`，将 HTTPS 主机名绑定到已批准的 IPv4 地址。仅填写域名无法通过 DNS 访问远程服务。

| 限制 | 值 |
| --- | --- |
| 服务数 | 8 |
| 每个服务的发现页数 | 4 |
| 目录中的远程工具数 | 16 |
| 单次出站请求或响应 | 8 KiB |
| 每个客户端的并发请求 | 64 |
| 旧协议会话空闲时间 | 5 分钟 |
| 旧协议会话关闭超时 | 2 秒 |

网关不会执行 OAuth 流程、恢复 GET 流或重试已发出的工具调用。远程资源发现需单独开启，详见[资源](./resources)。
