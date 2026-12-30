---
title: McpTool 服务接入
keywords: ["Mcp"]
description: McpTool 服务接入
---

本文介绍如何将 `mcpTool` 服务接入到 `Apache ShenYu` 网关。ShenYu 网关通过 `mcpServer` 插件连接 `mcpTool` 服务。

接入前，请先正确启动 `shenyu-admin`，在网关侧启用 `mcpServer` 插件，并在网关和 `mcpTool` 应用服务侧添加相关依赖。快速开始可参考 [McpServer 快速开始](../../quick-start/quick-start-mcpServer)。

客户端接入配置请参考[客户端接入配置](../property-config/register-center-access)，数据同步配置请参考[数据同步配置](../property-config/use-data-sync)。

## 网关添加 mcpServer 插件

在网关 `pom.xml` 中添加依赖：

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-mcp-server</artifactId>
    <version>${project.version}</version>
</dependency>
```

## Spring MVC McpTool 接入

示例工程可参考 [shenyu-examples-mcp](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-mcp)。

### Spring Boot 项目

在 `mcpTool` 服务的 `pom.xml` 中添加依赖：

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-client-mcp</artifactId>
    <version>${shenyu.version}</version>
</dependency>
```

在 `application.yaml` 中添加配置：

```yaml
shenyu:
  register:
    registerType: http
    serverLists: http://localhost:9095
    props:
      username: admin
      password: 123456
  client:
    mcp:
      props:
        contextPath: /mcp
        appName: mcp
```

### Spring 项目

在 HTTP 服务的 `pom.xml` 中添加依赖：

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-client-mcp</artifactId>
    <version>${shenyu.version}</version>
</dependency>
```

然后在 XML 配置中声明注册中心配置、客户端配置和 `McpServiceEventListener`。

## 使用注解注册工具

在 Controller 类或接口上添加 `@ShenyuMcpTool` 注解。只有带有 `@ShenyuMcpTool` 注解的接口会被识别为 `mcpTool`。

```java
@GetMapping("/findById")
@ShenyuMcpTool
public OrderDTO findById(@ShenyuMcpToolParam final String id) {
    OrderDTO dto = new OrderDTO();
    dto.setId(id);
    return dto;
}
```

当前支持 `@RequestMapping`、`@GetMapping`、`@PostMapping`、`@DeleteMapping` 和 `@PutMapping`，并且只会取第一个 path。

服务启动后，接口会自动接入网关。可以在 ShenYu Admin 的 `Plugin List -> HTTP process -> mcpServer` 中查看自动创建的 endpoints 和 tools。

## 非 Spring MVC 场景

非 Spring MVC 或其他语言服务可在 ShenYu Admin 中先找到 `mcpServer` 插件，再手动添加选择器和规则来匹配流量。选择器和规则配置请参考[选择器和规则管理](../admin-usage/selector-and-rule)。

## 客户端请求 {#sessions}

使用网关地址和[选择器对应的传输路径](../../plugin-center/mcp/mcp-server-plugin.md)。首次连接和断线重连时，按[快速开始](../../quick-start/quick-start-mcpServer.md)中的步骤完成握手。

* **SSE** 通过 POST 地址中的 `sessionId` 关联已打开的事件流。缺少该参数时返回 400，未知 ID 返回 404。断开后重新打开事件流，使用新的消息地址。
* **Streamable HTTP** 优先读取查询参数 `sessionId`，再读取 `Mcp-Session-Id` 请求头。建议使用请求头，并让同一会话的请求落到同一网关实例。除初始化请求外，缺少 ID 时网关会创建临时会话，并在结果中省略该 ID。传入未知 ID 也会创建临时会话，响应可能带回不同的 ID。请求结束或取消后，网关会清理临时会话。需要后续复用时，请重新执行 `initialize`。
* **并发调用** 在同一会话中使用不同的 JSON-RPC ID。例如，携带同一会话头并发发送 ID 为 `11` 和 `12` 的请求，按响应中的 `id` 匹配结果，允许乱序返回。Streamable HTTP 收到与待处理请求重复的 ID 时返回 400。发送通知时省略 `id`。

### 变更路由

1. 记录选择器 URI、`messageEndpoint` 和工具规则，等待进行中的调用完成。修改规则会影响后续请求使用的参数映射。
2. 修改选择器路径会重建传输并结束已有的 SSE 会话。**仅开发版**在合入 [#8086](https://github.com/apache/shenyu/pull/8086) 后，单独修改 `messageEndpoint` 也会重建传输。使用 2.7.2 时，请为计划切换的消息端点配置新的选择器路径。
3. 等待同步完成，重新连接并初始化。例如将 `/message` 改成 `/inbox` 后，应从新的 SSE 事件中读到 `/mcp/inbox?sessionId=...`。执行 `tools/list` 并调用一个只读工具，确认成功后再恢复流量。
4. 回滚时，恢复原选择器和规则，等待同步完成，用新的会话 ID 重新握手并验证调用。

### 常见问题

| 现象 | 排查方法 |
| --- | --- |
| SSE POST 失败或客户端仍请求旧路由 | 对照选择器 URI 和当前 `endpoint` 事件检查客户端地址，一起复制新路径和查询串。 |
| 能列出工具但调用失败 | 检查工具的 `requestTemplate.url`、代理插件、匹配的 Divide 规则、HTTP 客户端和上游健康状态。 |
| 202 响应体为空或 GET 返回 405 | Streamable HTTP 使用 202 确认通知。调用工具请发送 POST，请求持久事件流请使用 SSE 地址。 |
| 结果错位或缺失 | 核对 JSON-RPC ID 和会话，检查 `result.isError` 以及请求是否落在同一节点。 |
| 表单或文件编码失败 | 使用一维数组和标量表单字段，按[示例](../../plugin-center/mcp/mcp-server-plugin.md#request-examples)检查 Base64 内容、文件字段和具体媒体类型。 |
| `MCP response exceeds the 1 MiB capture limit` | 两种传输方式对单次工具响应最多缓冲 1,048,576 字节。返回 1,048,577 字节即使分块也会失败。HTTP 200 响应中可能包含 `result.isError: true`。请在上游分页或缩减结果。 |

SSE 传输 MCP 消息。每次工具调用返回一份完整捕获的结果。大文件下载或实时进度应使用单独的应用接口。
