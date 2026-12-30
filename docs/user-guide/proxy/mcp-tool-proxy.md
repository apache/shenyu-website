---
title: McpTool Service Integration  
keywords: ["Mcp"]  
description: McpTool Service Integration  
---

This document is intended to help the `mcpTool` service access the `Apache ShenYu` gateway. The `Apache ShenYu` gateway uses the `mcpServer` plugin to connect with `mcpTool` services.

Before the connection, start `shenyu-admin` correctly, start  `mcpServer` plugin and add related dependencies on the gateway and `mcpTool` application client service side. You can refer to the previous [Quick Start with McpServer](../../quick-start/quick-start-mcpServer).

For details about client access configuration, see [Application Client Access Config](../property-config/register-center-access.md) .

For details about data synchronization configurations, see [Data Synchronization Config](../property-config/use-data-sync.md) .

## Add mcpServer and proxy plugins in gateway

* Add the following dependencies to the gateway’s `pom.xml` file:

```xml
    <!--Mcp Server Plugin Start-->
    <dependency>
        <groupId>org.apache.shenyu</groupId>
        <artifactId>shenyu-spring-boot-starter-plugin-mcp-server</artifactId>
        <version>${project.version}</version>
    </dependency>
    <!--Mcp Server Plugin End-->
```

## Integrate mcpTool with the gateway (for springMvc)

Refer to the example project: [shenyu-examples-mcp](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-mcp)

* `SpringBoot` Users

    1. Add the following dependencies to your `mcpTool` service’s `pom.xml` file:

  ```xml
  <dependency>
      <groupId>org.apache.shenyu</groupId>
      <artifactId>shenyu-spring-boot-starter-client-mcp</artifactId>
      <version>${shenyu.version}</version>
  </dependency>
  ```

    2. Add the following configuration in `application.yaml`:

  ```yaml
  shenyu:
    register:
      registerType: http #zookeeper #etcd #nacos #consul
      serverLists: http://localhost:9095 #localhost:2181 #http://localhost:2379 #localhost:8848
      props:
        username: admin
        password: 123456
    client:
      mcp:
        props:
          contextPath: /mcp
          appName: mcp
  ```

* `Spring` Users

  Add the following dependencies to your HTTP service’s `pom.xml` file:

  ```xml
  <dependency>
      <groupId>org.apache.shenyu</groupId>
      <artifactId>shenyu-client-mcp</artifactId>
      <version>${shenyu.version}</version>
  </dependency>
  ```

  Then add the following bean definitions to your XML configuration file:

  ```xml
  <bean id="clientConfig" class="org.apache.shenyu.register.common.config.PropertiesConfig">
      <property name="props">
        <map>
          <entry key="contextPath" value="/yourContextPath"/>
          <entry key="appName" value="yourAppName"/>
        </map>
      </property>
  </bean>
  
  <bean id="shenyuRegisterCenterConfig" class="org.apache.shenyu.register.common.config.ShenyuRegisterCenterConfig">
     <property name="registerType" value="http"/>
     <property name="serverList" value="http://localhost:9095"/>
  </bean>
  
  <bean id="shenyuClientRegisterRepository" class="org.apache.shenyu.client.core.register.ShenyuClientRegisterRepositoryFactory" factory-method="newInstance">
         <property name="shenyuRegisterCenterConfig" ref="shenyuRegisterCenterConfig"/>
   </bean>
  
  <bean id="McpServiceEventListener" class="org.apache.shenyu.client.mcp.McpServiceEventListener">
     <constructor-arg name="clientConfig" ref="clientConfig"/>
     <constructor-arg name="shenyuClientRegisterRepository" ref="shenyuClientRegisterRepository"/>
     <constructor-arg name="env" ref="environment"/>  
  </bean>
  ```

  Add the `@ShenyuMcpTool` annotations to your controller interfaces.

  You need to add the `@ShenyuMcpTool` annotation on the `Controller` class. Only controllers annotated with `@ShenyuMcpTool` will be recognized as `mcpTool`.

### Example 1

This example demonstrates full McpTool configuration. You can fully customize your configuration by annotations, including parameter information defined in the operation.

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

### Example 2

This example shows the configuration for a McpTool function without parameters.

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
@ApiDoc(desc = "findAll")
public String findAll() {
        return "hello apache shenyu , mcp findAll success";
}
```

### Example 3

This is a simplified usage that requires only a simple annotation to register the `McpTool` to the gateway.

> Special note: Currently only supports `@RequestMapping`, `@GetMapping`, `@PostMapping`, `@DeleteMapping`, and `@PutMapping` annotations. Only the first path of the `@XXXMapping` annotation is effective.

```java
@GetMapping("/findByName")
@ShenyuMcpTool
@ApiDoc(desc = "findName")
public OrderDTO findByName(@ShenyuMcpToolParam final String name) {
        OrderDTO dto = new OrderDTO();
        dto.setName(name);
        return dto;
}
```

* Start your project. Your service interfaces will be connected to the gateway. In the `shenyu-admin` backend management system, go to `Plugin List -> HTTP process -> mcpServer`, and you will see the automatically created endpoints and Tools.

## McpTool integration with gateway (Other Languages, Non-SpringMvc)

* First, find the `mcpServer` plugin in `shenyu-admin`, then add selectors and rules to filter traffic accordingly.

* If you are unsure how to configure, please refer to [Selector and Rule Management](../admin-usage/selector-and-rule).

## User requests {#sessions}

Use the gateway origin and the [selector's transport URL](../../plugin-center/mcp/mcp-server-plugin.md). Follow the [handshake examples](../../quick-start/quick-start-mcpServer.md) when opening a connection or reconnecting.

* **SSE** associates the open event stream with `sessionId` in the advertised POST URL. A missing ID returns 400 and an unknown ID returns 404. Open a new stream and use its new endpoint after a disconnect.
* **Streamable HTTP** reads `sessionId` from the query first, then `Mcp-Session-Id`. Prefer the header and keep each session on the same gateway instance. For a non-initialize request with no ID, the handler creates a temporary session and omits its ID from the result. An unknown ID also creates a transient session and the response can contain a different ID. Each transient session is removed when the request finishes or is cancelled. Run `initialize` again for a reusable session.
* **Concurrent calls** need distinct JSON-RPC IDs within a session. For example, send IDs `11` and `12` with the same session header and match each response by `id`, regardless of arrival order. A duplicate pending ID on Streamable HTTP returns 400. Notifications omit `id`.

### Changing a route

1. Record the selector URI, `messageEndpoint` and tool rules. Let outstanding calls finish. Updating a rule changes the mapping used for subsequent calls.
2. Changing the selector path replaces the transport and ends existing SSE sessions. **Development build only** — after [#8086](https://github.com/apache/shenyu/pull/8086), changing just `messageEndpoint` also rebuilds the transport. On 2.7.2, use a new selector path for a planned endpoint change.
3. After synchronization, reconnect and initialize again. For example, after changing `/message` to `/inbox`, check the new SSE event for `/mcp/inbox?sessionId=...`. Test `tools/list` and one read-only tool before resuming traffic.
4. To roll back, restore the saved selector and rules, wait for synchronization and repeat the handshake and test call with fresh session IDs.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| SSE POST fails or the client still calls an old route | Compare the selector URI and current `endpoint` event with the client's URL. Copy the new path and query string together. |
| Tools are listed but calls fail | Check the tool's `requestTemplate.url`, the proxy plugin, matching Divide rule, HTTP client and upstream health. |
| Empty 202 or GET returns 405 | Streamable HTTP acknowledges notifications with 202. Send requests by POST. Use the SSE URL for a persistent stream. |
| Unexpected or missing result | Match the JSON-RPC ID and session, inspect `result.isError`, and check that requests reach the same node. |
| Form or file encoding fails | Flatten arrays, use scalar form fields, and check base64, file keys and concrete media types against the [examples](../../plugin-center/mcp/mcp-server-plugin.md#request-examples). |
| `MCP response exceeds the 1 MiB capture limit` | Both transports buffer up to 1,048,576 bytes per tool response. A 1,048,577-byte response fails the call, even in chunks. A 200 HTTP response can carry `result.isError: true`. Page or reduce the upstream result before capture. |

SSE transports MCP messages. Each tool invocation returns a single captured result. For large downloads or live progress, expose a separate application endpoint.
