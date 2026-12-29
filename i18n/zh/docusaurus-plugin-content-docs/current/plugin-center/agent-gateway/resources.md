---
title: 智能体网关资源
sidebar_label: 资源
sidebar_position: 6
description: 注册本地资源，授予读取权限，并发现远程服务上的资源。
---

本例仅适用于 [2.7.3-SNAPSHOT 开发版源码](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)。请先完成[快速入门](./quick-start)。即使调用方可以使用 `ping`，读取资源仍需单独授权。

## 注册本地资源

创建 `shenyu-bootstrap/src/main/java/org/apache/shenyu/bootstrap/StatusResource.java`。Spring 在启动时注册这个 `AgentResourceProvider` Bean。资源定义的元数据不可变，订阅后才会读取内容。

```java
package org.apache.shenyu.bootstrap;

import java.util.List;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceContent;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceDefinition;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceInvocation;
import org.apache.shenyu.plugin.agent.gateway.resource.AgentResourceProvider;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

@Component
public final class StatusResource implements AgentResourceProvider {
    @Override
    public AgentResourceDefinition getDefinition() {
        return new AgentResourceDefinition("local_status", "test://status", "Status", "text/plain", false);
    }

    @Override
    public Mono<List<AgentResourceContent>> read(AgentResourceInvocation invocation) {
        return Mono.fromSupplier(() -> List.of(
                AgentResourceContent.text(invocation.getUri(), "text/plain", "ready")));
    }
}
```

在同一条 `key-auth` 绑定中，与 `tool-grants: [ping]` 同级添加 `resource-grants: [local_status]`，然后重启网关。为 `/demo/tools` 保存以下 `agentGateway` 规则处理配置。

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["ping"],
    "allowedResources": ["local_status"]
  }
}
```

## 列出并读取资源

执行以下请求，确保 `Mcp-Name` 与 `params.uri` 一致。预期返回 HTTP 200，`result.contents[0].text` 的值为 `ready`。

```bash
curl -i http://127.0.0.1:9195/demo/tools \
  -H "X-Api-Key: ${DEMO_KEY:?Set DEMO_KEY first}" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: resources/read' \
  -H 'Mcp-Name: test://status' \
  --data-binary '{
    "jsonrpc":"2.0","id":2,"method":"resources/read",
    "params":{
      "uri":"test://status",
      "_meta":{
        "io.modelcontextprotocol/protocolVersion":"2026-07-28",
        "io.modelcontextprotocol/clientCapabilities":{}
      }
    }
  }'
```

将请求头和正文中的方法都改为 `resources/list`，删除 `Mcp-Name` 和 `uri`，保留 `_meta`。应能看到 `local_status`，其 URI 为 `test://status`。再将方法改为 `resources/templates/list`。本例没有注册模板，因此 `resourceTemplates` 为空。两个列表都一次返回全部结果，传入游标会返回 HTTP 400 / JSON-RPC `-32602`。

移除 `resource-grants` 并重启，资源会从列表中消失。读取时返回 HTTP 403 / JSON-RPC `-32002`，与读取未知 URI 的响应相同。列出和读取资源都要求规则和可信授权同时包含精确的资源定义名。工具授权和双参数构造的 `AgentMcpIdentity` 都不授予资源权限。恢复资源授权后继续。

## 发现远程资源

配置[远程聚合](./aggregation)，并在网关中额外开启以下属性。该属性默认为 `false`。网关仅向声明支持资源的 `legacy-2025-06-18` 服务发送资源发现请求。

```properties
shenyu.plugins.agent.gateway.aggregation.resources-enabled=true
```

如果 `orders` 提供名为 `status` 的资源，发现后将 `orders.status` 同时加入 `allowedResources` 和 `resource-grants`。修改部署侧授权后重启网关。远程权限名采用 `server.resourceName` 格式。原始 URI `test://status` 映射为 `mcp-resource://orders/test%3A%2F%2Fstatus`，读取请求的两处 URI 都填写映射后的完整值。

`mcp-resource://server/<encoded-original-uri>` 是远程资源的保留命名空间。URI 必须匹配唯一的已注册回调。网关只解码一次原始 URI，核对返回内容中的 URI 后再改写成对外公开的值。网关不会把标识当作任意文件或 HTTP 地址来访问。内容格式错误或标识冲突时会拒绝返回结果。内部处理失败时返回 HTTP 500 / JSON-RPC `-32603`。

## 限制和更新

支持精确 URI 和简单的命名模板变量。暂不支持完整的 RFC 6570 操作符、订阅和补全。提示词有独立的配置和权限。读取内容支持文本或规范的 base64 数据，受[规则的字节数和超时设置](./quick-start)限制。

| 限制 | 值 |
| --- | --- |
| 本地定义数 | 16 |
| 远程资源和模板总数 | 16 |
| 每个列表的远程发现页数 | 4 |
| 单次读取的内容项数 | 16 |

网关将资源与工具一起发布到同一份目录快照。启用目录后，缺少完整快照时返回 HTTP 503 / JSON-RPC `-32023`。即使配置发生更新，正在执行的列表和读取操作也会持有原来的快照。取消只释放当前请求及其租约，远程操作可能已经生效。排查读取问题时请查看资源读取指标。`tools/call` 的指标和链路追踪只记录工具调用。
