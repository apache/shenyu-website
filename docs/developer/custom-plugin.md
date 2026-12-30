---
title: Custom Plugin
keywords: ["Custom Plugin"]
description: plugins
---

## Description

* Plugins are core executors of `Apache ShenYu` gateway. Every plugin handles matched requests when enabled.
* There are two kinds of plugins in the `Apache ShenYu` gateway.
  * The first type is a chain with single responsibility, and can not custom filtering of traffic.
  * The other one can do its own chain of responsibility for matched traffic.
* You could reference from [shenyu-plugin](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-plugin) module and develop plugins by yourself. Please fire pull requests of your wonderful plugins without hesitate.

## Single Responsibility Plugins

* Add following dependency:

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-plugin-api</artifactId>
    <version>${project.version}</version>
</dependency>
```

* Declare a new class named `MyShenyuPlugin` and implements `org.apache.shenyu.plugin.api.ShenyuPlugin`

```java
public interface ShenyuPlugin {

    /**
     * Process the Web request and (optionally) delegate to the next
     * {@code WebFilter} through the given {@link ShenyuPluginChain}.
     *
     * @param exchange the current server exchange
     * @param chain    provides a way to delegate to the next filter
     * @return {@code Mono<Void>} to indicate when request processing is complete
     */
    Mono<Void> execute(ServerWebExchange exchange, ShenyuPluginChain chain);

    /**
     * return plugin order .
     * This attribute To determine the plugin execution order in the same type plugin.
     *
     * @return int order
     */
    int getOrder();

    /**
     * acquire plugin name.
     * this is plugin name define you must offer the right name.
     * if you impl AbstractShenyuPlugin this attribute not use.
     *
     * @return plugin name.
     */
    default String named() {
        return "";
    }

    /**
     * plugin is execute.
     * if return true this plugin can not execute.
     *
     * @param exchange the current server exchange
     * @return default false.
     */
    default Boolean skip(ServerWebExchange exchange) {
        return false;
    }
}

```

Detailed instruction of interface methods:

* `execute()` core method, you can do any task here freely.
* `getOrder()` get the order of current plugin.
* `named()` acquire the name of specific plugin that uses the `Camel Case`, eg: `dubbo`, `springCloud` .
* `skip()` determines whether this plugin should be skipped under certain conditions.
* Register plugin in `Spring` as a `Bean`, or simply apply `@Component` in implementation class.

```java
    @Bean
    public ShenyuPlugin myShenyuPlugin() {
        return new MyShenyuPlugin();
    }
```

## Single Responsibility Plugin in Multiple Languages

Use `org.apache.shenyu:shenyu-plugin-wasm-api:2.7.2` for a plugin that runs independently of selector and rule matching. This example uses Java 17 and the [echo guest](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-api/src/test/wasm-concurrent/echo.wat) from ShenYu 2.7.2. The guest exports `execute(i64)`, asks Java for a message and sends the bytes back. The Java plugin checks the reply before continuing the chain.

Save this class in `src/main/java/example/EchoPlugin.java`.

```java
package example;

import com.dylibso.chicory.runtime.Memory;
import org.apache.shenyu.plugin.api.ShenyuPluginChain;
import org.apache.shenyu.plugin.wasm.api.AbstractWasmPlugin;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicLong;

public final class EchoPlugin extends AbstractWasmPlugin {
    private static final AtomicLong IDS = new AtomicLong();

    @Override
    public String named() {
        return "wasmEcho";
    }

    @Override
    public int getOrder() {
        return -100;
    }

    @Override
    protected Long getArgumentId(final ServerWebExchange exchange, final ShenyuPluginChain chain) {
        return IDS.incrementAndGet();
    }

    private static int offset(final Memory memory, final long address, final int length) {
        long end = Math.min(Integer.MAX_VALUE, (long) memory.pages() * Memory.PAGE_SIZE);
        if (address < 0 || length < 0 || address > end - length) {
            throw new IllegalArgumentException("Invalid guest buffer");
        }
        return Math.toIntExact(address);
    }

    @Override
    protected long onGetArgs(final long id, final long address, final int capacity) {
        Memory memory = getMemory();
        int start = offset(memory, address, capacity);
        byte[] data = ("你好 " + id).getBytes(StandardCharsets.UTF_8);
        if (data.length > capacity) {
            throw new IllegalArgumentException("Echo buffer too small");
        }
        memory.write(start, data);
        return data.length;
    }

    @Override
    protected long onPutResult(final long id, final long address, final int length) {
        Memory memory = getMemory();
        byte[] bytes = memory.readBytes(offset(memory, address, length), length);
        String result = new String(bytes, StandardCharsets.UTF_8);
        if (!("你好 " + id).equals(result)) {
            throw new IllegalArgumentException("Unexpected echo");
        }
        return 0;
    }

    @Override
    protected Mono<Void> doExecute(final ServerWebExchange exchange, final ShenyuPluginChain chain, final Long id) {
        return chain.execute(exchange);
    }
}
```

`WasmLoader` registers `shenyu.get_args` and `shenyu.put_result` and calls the two overrides above. The guest reserves 4,096 bytes at offset 1,024. The host checks the entire range before narrowing the `i64` address. The message `你好 1` takes eight UTF-8 bytes. Returning the Java character count would truncate the echo.

Set `SHENYU_HOME` to a checkout of `v2.7.2`. From your plugin module, copy the compiled guest into `src/main/resources` using the Java binary name as the filename.

```sh
fixtures="$SHENYU_HOME"/shenyu-plugin/shenyu-plugin-wasm-api/src/test/resources
cp "$fixtures"/'org.apache.shenyu.plugin.wasm.api.WasmLoaderConcurrentTest$EchoPlugin.wasm' \
  src/main/resources/example.EchoPlugin.wasm
```

Register `@Bean EchoPlugin echoPlugin() { return new EchoPlugin(); }` in the gateway's Spring configuration. Both WASM libraries provide abstract classes and depend on your application to register the concrete beans. Neither library has a standalone starter. See [WASM plugin design](../design/wasm-plugin-design.md) for the callback lifecycle, memory ownership and execution limits.

## Matching Traffic Processing Plugin

* Introduce the following dependency:

```xml
 <dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-plugin-base</artifactId>
    <version>${project.version}</version>
</dependency>
```

* Add a new class `CustomPlugin`, inherit from `org.apache.shenyu.plugin.base.AbstractShenyuPlugin`

* examples down below:

```java
/**
 * This is your custom plugin.
 * He is running in after before plugin, implement your own functionality.
 * extends AbstractShenyuPlugin so you must user shenyu-admin And add related plug-in development.
 *
 * @author xiaoyu(Myth)
 */
public class CustomPlugin extends AbstractShenyuPlugin {

    /**
     * return plugin order .
     * The same plugin he executes in the same order.
     *
     * @return int
     */
    @Override
    public int getOrder() {
        return 0;
    }

    /**
     * acquire plugin name.
     * return you custom plugin name.
     * It must be the same name as the plug-in you added in the admin background.
     *
     * @return plugin name.
     */
    @Override
    public String named() {
        return "shenYu";
    }

    /**
     * plugin is execute.
     * Do I need to skip.
     * if you need skip return true.
     *
     * @param exchange the current server exchange
     * @return default false.
     */
    @Override
    public Boolean skip(final ServerWebExchange exchange) {
        return false;
    }

    /**
     * this is Template Method child has Implement your own logic.
     *
     * @param exchange exchange the current server exchange
     * @param chain    chain the current chain
     * @param selector selector
     * @param rule     rule
     * @return {@code Mono<Void>} to indicate when request handling is complete
     */
    @Override
    protected abstract Mono<Void> doExecute(ServerWebExchange exchange, ShenyuPluginChain chain, SelectorData selector, RuleData rule) {
        LOGGER.debug(".......... function plugin start..............");
        /*
         * Processing after your selector matches the rule.
         * rule.getHandle() is you Customize the json string to be processed.
         * for this example.
         * Convert your custom json string pass to an entity class.
         */
        final String ruleHandle = rule.getHandle();

        final Test test = GsonUtils.getInstance().fromJson(ruleHandle, Test.class);

        /*
         * Then do your own business processing.
         * The last execution  chain.execute(exchange).
         * Let it continue on the chain until the end.
         */
        System.out.println(test.toString());
        return chain.execute(exchange);
    }
}

```

* Detailed explanation:

  * Plugins will match the selector rule for customized plugins inherit from this abstract class.

  * Firstly define a new plugin in `shenyu-admin`  –> BasicConfig –> Plugin, please mind that your plugin name should match the `named()` method overridden in your class.

  * Re-login  `shenyu-admin`, the plugin you added now showing on plugin-list page, you can choose selectors for matching.

  * There is a field named `handler` in rules, it is customized json string to be processed. You can process data after acquiring a ruleHandle (`final String ruleHandle = rule.getHandle();`) in `doExecute()` method.

* Register plugin in `Spring` as a `Bean`, or simply apply `@Component` in implementation class.

```java
    @Bean
    public ShenyuPlugin customPlugin() {
        return new CustomPlugin();
    }
```

## Matching Traffic Processing Plugin in Multiple Languages

Use `org.apache.shenyu:shenyu-plugin-wasm-base:2.7.2` and extend `AbstractShenyuWasmPlugin` to run the guest's `doExecute(i64)` after matching. The [reference plugin](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-base/src/test/java/org/apache/shenyu/plugin/wasm/base/gateway/ReferenceWasmPlugin.java) supplies a Chicory `Store` initializer to replace both default imports. These methods use `HostFunction` and `Store` from `com.dylibso.chicory.runtime`, `FunctionType` and `ValType` from `com.dylibso.chicory.wasm.types`, and `java.util.List`.

```java
public ReferenceWasmPlugin() {
    super(ReferenceWasmPlugin::registerImports);
}

private static void registerImports(final Store store) {
    FunctionType type = FunctionType.of(List.of(ValType.I64, ValType.I64, ValType.I32), List.of(ValType.I32));
    store.addFunction(new HostFunction("shenyu", "get_args", type, ReferenceWasmPlugin::getArgs));
    store.addFunction(new HostFunction("shenyu", "put_result", type, ReferenceWasmPlugin::putResult));
}
```

The two callbacks use the calling `Instance`'s memory. `getArgs` writes a versioned binary frame with the selector, rule and request fields. It returns `-1` for a short buffer so the guest can retry. `putResult` copies the guest's decision to the exchange. Java continues the chain on `allow` and returns HTTP 403 on `deny`. The frame and return codes belong to this example.

Register the plugin and its [configuration handler](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-base/src/test/java/org/apache/shenyu/plugin/wasm/base/gateway/ReferenceWasmPluginDataHandler.java) in the gateway, as in [WasmGatewayTest](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-base/src/test/java/org/apache/shenyu/plugin/wasm/base/gateway/WasmGatewayTest.java). Each bean loads its own `.wasm` resource.

```java
@Bean
ReferenceWasmPlugin referenceWasmPlugin() {
    return new ReferenceWasmPlugin();
}

@Bean
ReferenceWasmPluginDataHandler referenceWasmPluginDataHandler() {
    return new ReferenceWasmPluginDataHandler();
}
```

To try this example, run the following from the ShenYu `v2.7.2` source root with JDK 17. The tests use checked-in binaries. The gateway test sends real HTTP requests to a random local port and checks both allowed and rejected requests. The other suites exercise the echo guest concurrently and check timeouts and memory limits.

```sh
./mvnw -B -ntp -pl shenyu-plugin/shenyu-plugin-wasm-base -am test \
  -Dtest=WasmGatewayTest,WasmLoaderConcurrentTest,WasmExecutionLimitsTest \
  -Dsurefire.failIfNoSpecifiedTests=false -DskipRemoteResources=true -Djacoco.skip=true
```

## Subscribe your plugin data and do customized jobs

* Declare a new class named `PluginDataHandler` and implements `org.apache.shenyu.plugin.base.handler.PluginDataHandler`

```java
public interface PluginDataHandler {

    /**
     * Handler plugin.
     *
     * @param pluginData the plugin data
     */
    default void handlerPlugin(PluginData pluginData) {
    }

    /**
     * Remove plugin.
     *
     * @param pluginData the plugin data
     */
    default void removePlugin(PluginData pluginData) {
    }

    /**
     * Handler selector.
     *
     * @param selectorData the selector data
     */
    default void handlerSelector(SelectorData selectorData) {
    }

    /**
     * Remove selector.
     *
     * @param selectorData the selector data
     */
    default void removeSelector(SelectorData selectorData) {
    }

    /**
     * Handler rule.
     *
     * @param ruleData the rule data
     */
    default void handlerRule(RuleData ruleData) {
    }

    /**
     * Remove rule.
     *
     * @param ruleData the rule data
     */
    default void removeRule(RuleData ruleData) {
    }

    /**
     * Plugin named string.
     *
     * @return the string
     */
    String pluginNamed();

}
```

* Ensure `pluginNamed()` is same as the plugin name you defined.
* Register defined class as a `Spring Bean`, or simply apply `@Component` in implementation class.

```java
@Bean
public PluginDataHandler pluginDataHandler() {
  return new PluginDataHandler();
}
```

## Dynamic loading

* When using this feature, the above extensions `ShenyuPlugin`, `PluginDataHandler`, do not need to be `spring bean`. You just need to build the jar package of the extension project.

* Config in Yaml:

```yaml
shenyu:
  extPlugin:
    path:  //Load the extension plugin jar package path
    enabled: true //Whether to turn on 
    threads: 1  //Number of loading plug-in threads
    scheduleTime: 300  //Cycle time (in seconds)
    scheduleDelay: 30 //How long the shenyu gateway is delayed to load after it starts (in seconds)
```

#### Plugin loading path details

* This path is for the directory where the extended plugin jar package is stored。

* Used `-Dplugin-ext=xxxx`, Also used `shenyu.extPlugin.path` in yaml, If neither is configured, the `ext-lib` directory in the apache shenyu gateway boot path will be loaded by default.

* Priority:`shenyu.extPlugin.path` > `-Dplugin-ext=xxxx` > `ext-lib(default)`


## Plugin jar upload

* To use this feature, you will need to package the `ShenyuPlugin` extension as a custom ShenyuPlugin Jar
* Configure it in ShenyuAdmin
  * use  `ShenyuAdmin - BasicConfig - Plugin` add plugin in `pluginJar` click upload button
* Custom ShenyuPlugin can be started by loading third-party jars into the `-cp` directory if it depends on other third-party packages in shenyu-bootstrap

Tips:

The Upload jar package plugin supports hot loading
If you need to modify the jar online. You can make a new jar. And raise the version number, for example '1.0.1' to '1.0.2'


