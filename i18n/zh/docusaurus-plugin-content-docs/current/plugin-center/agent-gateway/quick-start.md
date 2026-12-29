---
title: 通过智能体网关调用本地工具
sidebar_label: 快速入门
sidebar_position: 1
description: 注册本地工具，将认证通过的密钥绑定到服务身份，并用 JSON 或 SSE 接收工具调用结果。
---

本文使用 [2.7.3-SNAPSHOT 开发版源码](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)。请用同一份源码运行 Admin 和网关。示例通过 `POST /demo/tools` 提供一个名为 `ping` 的工具。

`agentGateway` 的 `trafficType` 区分大小写。`LLM` 创建请求上下文并继续执行插件链，后面的 [AI Proxy](../ai/ai-proxy) 可以转发模型请求。`mcp` 直接处理匹配的请求。以 `initialize` 开始的客户端需要单独配置兼容其传输方式的入口，例如 [mcpServer](../mcp/mcp-server-plugin)。启用智能体网关不会自动创建 `/mcp` 路由或授予工具权限。

## 注册本地工具

使用上面指定的源码版本，参考[本地部署](../../deployment/deployment-local)完成构建。运行 `org.apache.shenyu.admin.ShenyuAdminBootstrap`，启动参数设为 `--spring.profiles.active=h2`，然后打开 `http://localhost:9095`。等拿到绑定密钥所需的 ID 后，再按下文第 3 步启动网关。

此版本的 `shenyu-bootstrap` 已经包含两个启动器。如果在同一版本的 ShenYu 项目中自定义网关，请引入以下依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-agent-gateway</artifactId>
    <version>${project.version}</version>
</dependency>
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-key-auth</artifactId>
    <version>${project.version}</version>
</dependency>
```

创建 `shenyu-bootstrap/src/main/java/org/apache/shenyu/bootstrap/PingTool.java`。Spring 会扫描这个包，启动器按工具名注册每个 `AgentToolProvider` Bean。

```java
package org.apache.shenyu.bootstrap;

import com.google.gson.JsonObject;
import org.apache.shenyu.plugin.agent.gateway.tool.AgentToolInvocation;
import org.apache.shenyu.plugin.agent.gateway.tool.AgentToolProvider;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

@Component
public final class PingTool implements AgentToolProvider {
    @Override
    public String getName() {
        return "ping";
    }

    @Override
    public String getDescription() {
        return "Check that the local tool is reachable";
    }

    @Override
    public JsonObject getInputSchema() {
        JsonObject schema = new JsonObject();
        schema.addProperty("type", "object");
        schema.addProperty("additionalProperties", false);
        return schema;
    }

    @Override
    public void validate(JsonObject arguments) {
        if (arguments.size() != 0) {
            throw new IllegalArgumentException("ping takes no arguments");
        }
    }

    @Override
    public Mono<JsonObject> invoke(AgentToolInvocation invocation) {
        return Mono.fromSupplier(() -> {
            JsonObject result = new JsonObject();
            result.addProperty("reply", "pong");
            return result;
        });
    }
}
```

## 绑定调用方并配置路由

1. 在 Admin 中选择网关所在的命名空间并启用 [keyAuth](../security/key-auth-plugin)。新建并启用[选择器和规则](../../user-guide/admin-usage/selector-and-rule)，两者的条件都设为 `uri = /demo/tools`。打开选择器的继续匹配规则开关。将规则的处理配置设为 `{"keyName":"X-Api-Key","key":"<demo-key>"}`，用本地生成的临时密钥替换 `<demo-key>`，并将终端变量 `DEMO_KEY` 设为相同值。
2. 记录命名空间 ID 和已保存的 **keyAuth** 选择器、规则 ID。如果页面只显示名称，可查看 Admin 对应的列表接口响应。将这三个 ID 填入网关 `application.yml` 中已有的 `shenyu` 节点下。

```yaml
shenyu:
  plugins:
    agent:
      gateway:
        enabled: true
        security:
          key-auth:
            enabled: true
            bindings:
              - namespace-id: "<namespace-id>"
                selector-id: "<key-auth-selector-id>"
                rule-id: "<key-auth-rule-id>"
                tenant: demo
                subject: probe
                tool-grants: [ping]
```

3. 运行 `ShenyuBootstrapApplication`，确认网关同步的是上述命名空间的 Admin 数据。此时启动器会提供一个 `AgentMcpSecurityResolver`。其他身份来源见[可信身份与工具授权](./security)。
4. 在 Admin 中启用 `agentGateway`，确保执行顺序在 `keyAuth` 之后。为它新建并启用选择器和规则，同样打开继续匹配规则开关，两者均匹配 `uri = /demo/tools`。保存以下 **agentGateway** 规则处理配置，等待同步完成。

```json
{
  "trafficType": "mcp",
  "mcp": {
    "allowedTools": ["ping"],
    "responseMode": "json"
  }
}
```

`responseRequestId` 默认为 `false`。将它与 `trafficType` 放在同一层，设为 `true` 即可返回 `X-Shenyu-Agent-Request-Id` 响应头。若选择器配置 `continued=false`，插件会跳过规则并继续执行后续插件。

## 调用 ping

```bash
curl -i -N http://127.0.0.1:9195/demo/tools \
  -H "X-Api-Key: ${DEMO_KEY:?Set DEMO_KEY first}" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: ping' \
  --data-binary '{
    "jsonrpc":"2.0","id":1,"method":"tools/call",
    "params":{
      "name":"ping","arguments":{},
      "_meta":{
        "io.modelcontextprotocol/protocolVersion":"2026-07-28",
        "io.modelcontextprotocol/clientCapabilities":{}
      }
    }
  }'
```

预期返回 HTTP 200，`id` 为 `1`，`result.isError` 为 `false`，`result.structuredContent` 为 `{"reply":"pong"}`。结果中还有一份文本表示。仅将 `responseMode` 改为 `sse`，等待同步后重新执行同一命令。本地工具只返回一个最终的 `event: message` 事件，`data:` 行承载 JSON-RPC 响应，调用过程中没有进度事件。

要查看可用工具列表，将请求头和正文中的方法都改为 `tools/list`，去掉 `Mcp-Name`、`name` 和 `arguments`，保留 `_meta`。列表中应包含 `ping`。

## 客户端要求和排查方法

此版本的入口只接受 `2026-07-28`。每次 POST 发送一个 UTF-8 编码的 JSON-RPC 2.0 请求，ID 为字符串或整数，`params` 为对象，包含示例中的两个 `_meta` 字段。每个对应的请求头只发一次。版本与元数据一致，`Mcp-Method` 与 `method` 一致，调用工具时 `Mcp-Name` 与 `params.name` 一致。客户端须支持这种逐请求传递元数据的方式。入口不提供初始化握手、入站会话、GET 监听或 DELETE 会话接口，也不接受通知和批量请求。

| 现象 | 排查方法 |
| --- | --- |
| 401 | 有效密钥也可能缺少身份绑定。检查三个 ID 和已启用的解析器。错误密钥可能先被 `keyAuth` 拒绝。 |
| 403，JSON-RPC `-32602` | 核对工具名、授权、拒绝项和规则允许列表。未知工具和无权调用的工具会返回相同错误。 |
| 400，`-32602` | 检查 `_meta`，尤其是客户端能力字段是否为对象。 |
| 400，`-32020` 或 `-32022` | 检查请求头是否缺失、重复或与正文不一致，两处版本都要使用受支持的版本号。 |
| 406 | 即使选择 JSON 也要显式接受两种媒体类型，且各自的质量值为正。仅使用通配符会失败，媒体类型格式错误可能返回 400。 |
| Admin 拒绝保存或网关返回 500 | 检查字段名、类型、`trafficType` 大小写和数值范围。Admin 在保存和导入时校验。已存配置无效或 `allowedTools` 包含未注册工具可能导致运行时错误。 |

## 规则限制

| `mcp` 配置项 | 默认值 | 允许值 |
| --- | --- | --- |
| `allowedTools` | `[]` | 精确工具名 |
| `allowedOrigins` | `[]` | 精确的 HTTP(S) 来源。请求携带未列入的 Origin 时返回 403。 |
| `responseMode` | `json` | `json` 或 `sse` |
| `timeoutMs` | 30000 | 100–120000 |
| `maxRequestBytes` | 262144 | 1024–1048576 |
| `maxResponseBytes` | 1048576 | 1024–4194304，包含 SSE 帧开销 |

每个请求保留独立的身份和权限快照。从解析身份到写出响应共用一次超时预算。超时或客户端断开连接会取消响应式订阅。工具提供方负责处理取消，并在需要时补偿已经执行的业务操作。

## 继续阅读运维指南

- [远程工具聚合](./aggregation)，了解固定远程目录和恢复流程。
- [配置 HTTP 工具](./http-tools)，了解如何复用已有网关路由。
- [结构化结果过滤](./result-filtering)，了解明确的 JSON 字段删除。
- [资源](./resources)，了解仅限开发版的资源契约。
- [可信身份与工具授权](./security)，了解四类指南共用的身份边界。
