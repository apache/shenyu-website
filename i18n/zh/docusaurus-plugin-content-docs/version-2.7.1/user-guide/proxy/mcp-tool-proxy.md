---
title: McpTool 服务接入
keywords: ["Mcp"]
description: McpTool 服务接入
---

本文介绍如何将 `mcpTool` 服务接入到 `Apache ShenYu` 网关。ShenYu 网关通过 `mcpServer` 插件连接 `mcpTool` 服务。

接入前，请先正确启动 `shenyu-admin`，在网关侧启用 `mcpServer` 插件，并在网关和 `mcpTool` 应用服务侧添加相关依赖。快速开始可参考 [McpServer 快速开始](../../quick-start/quick-start-mcpServer)。

客户端接入配置请参考[客户端接入配置](../property-config/register-center-access)，数据同步配置请参考[数据同步配置](../property-config/use-data-sync)。

## 网关添加 mcpServer 插件

在网关 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-plugin-mcp-server</artifactId>
    <version>${project.version}</version>
</dependency>
```

## Spring MVC McpTool 接入

示例工程可参考 [shenyu-examples-mcp](https://github.com/apache/shenyu/tree/v2.7.1/shenyu-examples/shenyu-examples-mcp)。

### Spring Boot 项目

在 `mcpTool` 服务的 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-client-mcp</artifactId>
    <version>${shenyu.version}</version>
</dependency>
```

在 `application.yaml` 中添加配置。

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

在 HTTP 服务的 `pom.xml` 中添加依赖。

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-client-mcp</artifactId>
    <version>${shenyu.version}</version>
</dependency>
```

然后在 XML 配置中声明注册中心配置、客户端配置和 `McpServiceEventListener`。

## 使用注解注册工具

示例项目同时使用 `shenyu-spring-boot-starter-client-springmvc` 和 `shenyu-spring-boot-starter-client-mcp`，分别注册 HTTP 路由和 MCP 工具。完整的注解和参数描述见 [OrderController](https://github.com/apache/shenyu/blob/v2.7.1/shenyu-examples/shenyu-examples-mcp/src/main/java/org/apache/shenyu/controller/OrderController.java)。

先在 Controller 类上添加 `@ShenyuMcpTool`，再为要注册的方法添加同名注解。客户端先筛选带注解的类，再逐个检查方法。下面三个方法都放在这个类里。

```java
@RestController
@RequestMapping("/order")
@ShenyuMcpTool(
        definition = @OpenAPIDefinition(
                servers = @Server(url = "http://localhost:8150")
        )
)
@ShenyuSpringMvcClient("/order")
@ApiModule(value = "order")
public class OrderController {
    // 在这里添加工具方法
}
```

### 带参数的工具

用 `@ShenyuMcpToolParam` 声明订单编号，用 `requestConfig` 指定调用上游时携带的请求头。这里使用 `@RequestParam` 接收查询参数。

```java
@GetMapping("/findById")
@ShenyuMcpTool(
        operation = @Operation(
                method = "GET", description = "find order by id"
        ),
        requestConfig = @ShenyuMcpRequestConfig(
                bodyToJson = "false",
                headers = {
                        @ShenyuMcpHeader(key = "aaa", value = "bbb")
                }
        ),
        enabled = true, toolName = "findOrderById"
)
@ShenyuSpringMvcClient("/findById")
@ApiDoc(desc = "findById")
public OrderDTO findById(@ShenyuMcpToolParam(
        parameter = @Parameter(
                name = "id",
                in = ParameterIn.QUERY,
                description = "the id of order",
                required = true,
                schema = @Schema(
                        type = "string",
                        defaultValue = "1"
                )
        )
) @RequestParam("id") final String id) {
    OrderDTO dto = new OrderDTO();
    dto.setId(id);
    return dto;
}
```

### 无参数的工具

查询全部订单时，无需声明工具参数。

```java
@GetMapping("/findAll")
@ShenyuMcpTool(
        operation = @Operation(
                method = "GET", description = "find all order"
        ),
        requestConfig = @ShenyuMcpRequestConfig(
                bodyToJson = "false",
                headers = {
                        @ShenyuMcpHeader(key = "aaa", value = "bbb")
                }
        ),
        enabled = true, toolName = "findAllOrder"
)
@ShenyuSpringMvcClient("/findAll")
@ApiDoc(desc = "findAll")
public String findAll() {
    return "hello apache shenyu , mcp findAll success";
}
```

### 使用默认配置

不需要自定义工具名和请求头时，可以只标记工具方法和参数。

```java
@GetMapping("/findByName")
@ShenyuMcpTool
@ShenyuSpringMvcClient("/findByName")
@ApiDoc(desc = "findName")
public OrderDTO findByName(@ShenyuMcpToolParam final String name) {
    OrderDTO dto = new OrderDTO();
    dto.setName(name);
    return dto;
}
```

当前支持 `@RequestMapping`、`@GetMapping`、`@PostMapping`、`@DeleteMapping` 和 `@PutMapping`，并且只会取第一个 path。

服务启动后，接口会自动接入网关。可以在 ShenYu Admin 的 `Plugin List -> HTTP process -> mcpServer` 中查看自动创建的 endpoints 和 tools。

## 非 Spring MVC 场景

非 Spring MVC 或其他语言服务可在 ShenYu Admin 中先找到 `mcpServer` 插件，再手动添加选择器和规则来匹配流量。选择器和规则配置请参考[选择器和规则管理](../admin-usage/selector-and-rule)。

## 客户端请求

`mcpTool` 服务接入网关后，`McpClient` 应使用选择器中配置的 `endPoint` 作为请求地址。

* 原本的 `endPoint` 域名是业务服务地址，接入后需要改为 ShenYu 网关地址。
* ShenYu 网关需要带上接入项目中配置的 `contextPath`。
* 例如 `contextPath` 为 `/mcp` 时，`endPoint` 可配置为 `http://localhost:9195/mcp/sse`。
* `mcpServer` 插件本身不负责请求转发，如需远程工具调用，请同时启用对应的代理插件。可参考 [McpServer 快速开始](../../quick-start/quick-start-mcpServer)。
