---
title: Mcp Server 快速开始
description: Mcp Server 快速开始
---

本文档演示如何通过 `McpServer` 快速接入 `Apache ShenYu` 网关。您可以直接在工程下找到本文档的 [示例代码](https://github.com/apache/shenyu/tree/v2.7.1/shenyu-examples/shenyu-examples-mcp)。

## 环境准备

请参考运维部署的内容，选择一种方式启动 `shenyu-admin`。比如，通过 [本地部署](../deployment/deployment-local) 启动 `Apache ShenYu` 后台管理系统。

启动成功后，需要在基础配置 `->` 插件管理中开启 `McpServer` 和 `divide` 插件。

![启用 McpServer 插件](/img/shenyu/quick-start/mcpServer/mcp-server-enable-zh.png)

![启用 Divide 插件](/img/shenyu/quick-start/mcpServer/divide-enable-zh.png)

启动网关。如果是通过源码的方式启动，可以直接运行 `shenyu-bootstrap` 模块中的 `ShenyuBootstrapApplication`。

> 注意：启动前，请确保网关已经引入相关依赖。

如需支持 `McpServer`，请在网关的 `pom.xml` 文件中增加如下依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-divide</artifactId>
    <version>${project.version}</version>
</dependency>

<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-httpclient</artifactId>
    <version>${project.version}</version>
</dependency>

<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-mcp-server</artifactId>
    <version>${project.version}</version>
</dependency>
```

## 运行 shenyu-examples-mcp 项目

下载 [shenyu-examples-mcp](https://github.com/apache/shenyu/tree/v2.7.1/shenyu-examples/shenyu-examples-mcp)。

运行 `org.apache.shenyu.ShenyuTestMcpApplication` 的 `main` 方法启动项目。

示例服务默认监听 `8150` 端口。启动后，在日志中检查 `Started ShenyuTestMcpApplication` 和 `mcp client register success`，分别确认服务已启动、工具已注册。

## 测试

`shenyu-examples-mcp` 项目启动成功后，会自动将带有 `@ShenyuMcpTool` 和 `@ShenyuSpringMvcClient` 注解的接口方法注册到 `Apache ShenYu` 网关。

打开 `插件列表 -> mcp -> McpServer` 和 `插件列表 -> proxy -> divide`，可以看到插件规则配置列表。

![McpServer 工具规则](/img/shenyu/quick-start/mcpServer/mcp-server-rule-list.png)

![Divide 转发规则](/img/shenyu/quick-start/mcpServer/divide-rule-list.png)

请确保 `divide` 插件的 `discovery upstream` 中包含如下配置。

![Divide 的上游服务地址](/img/shenyu/quick-start/mcpServer/divide-discovery-upstream-config.png)

下面通过 SSE 连接网关，使用 Agent 调用注册好的工具。

创建 MCP 客户端，填写选择器中配置的端点地址。例如，网关在本机的 `9195` 端口运行且服务的 `contextPath` 为 `/mcp` 时，可以填写 `http://localhost:9195/mcp/sse`。

![创建 MCP 客户端](/img/shenyu/quick-start/mcpServer/create-mcp-client.png)

![配置 SSE 地址](/img/shenyu/quick-start/mcpServer/add-url.png)

让 Agent 发起一次工具调用。

![提交工具调用请求](/img/shenyu/quick-start/mcpServer/user-question-zh.png)

![查看工具返回结果](/img/shenyu/quick-start/mcpServer/agent-result-zh.png)
