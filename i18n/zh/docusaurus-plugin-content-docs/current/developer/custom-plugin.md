---
title: 插件扩展
keywords: ["扩展"]
description: 插件扩展
---

## 说明

* 插件是 `Apache ShenYu` 网关的核心执行者，每个插件在开启的情况下，都会对匹配的流量，进行自己的处理。
* 在 `Apache ShenYu` 网关里面，插件分为两类。
  * 一类是单一职责的调用链，不能对流量进行自定义的筛选。
  * 一类是能对匹配的流量，执行自己的职责调用链。
* 用户可以参考 [shenyu-plugin](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-plugin) 模块，新增自己的插件处理，如果有好的公用插件，可以向官网提交`pr`。

## 单一职责插件

* 引入如下依赖：

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-plugin-api</artifactId>
    <version>${project.version}</version>
</dependency>
```

* 用户新增一个类 `MyShenyuPlugin`，直接实现 `org.apache.shenyu.plugin.api.ShenyuPlugin`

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
     * this is plugin name define you must Provide the right name.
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

* 接口方法详细说明

  * `execute()` 方法为核心的执行方法，用户可以在里面自由的实现自己想要的功能。

  * `getOrder()` 指定插件的排序。

  * `named()` 指定插件的名称，命名采用`Camel Case`，如：`dubbo`、`springCloud`。

  * `skip()` 在特定的条件下，该插件是否被跳过。


* 注册成`Spring`的`bean`，参考如下，或者直接在实现类上加 `@Component` 注解。

```java
    @Bean
    public ShenyuPlugin myShenyuPlugin() {
        return new MyShenyuPlugin();
    }
```

## 单一职责插件与多语言

无需匹配选择器和规则的插件可以使用 `org.apache.shenyu:shenyu-plugin-wasm-api:2.7.2`。下面用 Java 17 和 ShenYu 2.7.2 自带的 [回显示例](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-api/src/test/wasm-concurrent/echo.wat) 演示一次调用。WASM 模块导出的 `execute(i64)` 从 Java 读取消息，再把收到的字节传回。Java 插件验证返回值后继续执行插件链。

将以下代码保存到 `src/main/java/example/EchoPlugin.java`。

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

`WasmLoader` 注册 `shenyu.get_args` 和 `shenyu.put_result`，分别调用上面重写的两个方法。回显模块在偏移量 1,024 处预留了 4,096 字节。Java 先校验整个缓冲区的范围，再将 `i64` 地址转成 `int`。例如 `你好 1` 的 UTF-8 编码占 8 字节，返回 Java 字符数会导致回显内容被截断。

将 `SHENYU_HOME` 设为 `v2.7.2` 的源码根目录。在自己的插件模块下执行以下命令，将已编译的模块复制到 `src/main/resources`，文件名使用 Java 类的二进制名。

```sh
fixtures="$SHENYU_HOME"/shenyu-plugin/shenyu-plugin-wasm-api/src/test/resources
cp "$fixtures"/'org.apache.shenyu.plugin.wasm.api.WasmLoaderConcurrentTest$EchoPlugin.wasm' \
  src/main/resources/example.EchoPlugin.wasm
```

在网关的 Spring 配置中注册 `@Bean EchoPlugin echoPlugin() { return new EchoPlugin(); }`。两个 WASM 库都提供抽象类，具体的 Bean 由应用注册，库本身没有独立的 starter。回调生命周期、内存归属和执行限制见 [WASM 插件设计](../design/wasm-plugin-design.md)。

## 匹配流量处理插件

* 引入如下依赖：

```xml
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-plugin-base</artifactId>
            <version>${project.version}</version>
        </dependency>
```

* 新增一个类 `CustomPlugin`，继承 `org.apache.shenyu.plugin.base.AbstractShenyuPlugin`

* 以下是参考：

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

* 详细讲解：

  * 继承该类的插件，插件会进行选择器规则匹配。

  * 首先在 `shenyu-admin` 后台管理系统 --> 基础配置 --> 插件管理 中，新增一个插件，注意 名称与 你自定义插件的 `named()` 方法要一致。

  * 重新登陆  `shenyu-admin` 后台，可以看见刚新增的插件，然后就可以进行选择器规则匹配。

  * 在规则中，有个 `handler` 字段，是自定义处理数据，在 `doExecute()` 方法中，通过 `final String ruleHandle = rule.getHandle();` 获取，然后进行你的操作。

* 注册成`Spring`的`bean`，参考如下或者直接在实现类上加 `@Component` 注解。

```java
    @Bean
    public ShenyuPlugin customPlugin() {
        return new CustomPlugin();
    }
```

## 匹配流量处理插件与多语言

引入 `org.apache.shenyu:shenyu-plugin-wasm-base:2.7.2` 并继承 `AbstractShenyuWasmPlugin`，即可在选择器和规则匹配后调用模块导出的 `doExecute(i64)`。[参考插件](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-base/src/test/java/org/apache/shenyu/plugin/wasm/base/gateway/ReferenceWasmPlugin.java) 通过 Chicory 的 `Store` 初始化函数替换两个默认导入。下面的方法使用 `com.dylibso.chicory.runtime` 中的 `HostFunction` 和 `Store`、`com.dylibso.chicory.wasm.types` 中的 `FunctionType` 和 `ValType`，以及 `java.util.List`。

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

两个回调都操作当前调用的 `Instance` 的内存。`getArgs` 把选择器、规则和请求字段写入带版本号的二进制帧，缓冲区不足时返回 `-1`，由模块重试。`putResult` 将模块的判断结果复制到当前请求的 `exchange`。收到 `allow` 时 Java 继续执行插件链，收到 `deny` 时返回 HTTP 403。帧格式和返回码由本示例约定。

参照 [WasmGatewayTest](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-base/src/test/java/org/apache/shenyu/plugin/wasm/base/gateway/WasmGatewayTest.java)，在网关中注册插件和[配置处理器](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-base/src/test/java/org/apache/shenyu/plugin/wasm/base/gateway/ReferenceWasmPluginDataHandler.java)。两个 Bean 分别加载各自的 `.wasm` 资源。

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

用 JDK 17 在 ShenYu `v2.7.2` 源码根目录运行以下命令。测试直接使用仓库内的二进制文件。网关测试通过本地随机端口发送真实 HTTP 请求，验证放行和拒绝两条路径。另两组测试分别验证并发回显、超时和内存限制。

```sh
./mvnw -B -ntp -pl shenyu-plugin/shenyu-plugin-wasm-base -am test \
  -Dtest=WasmGatewayTest,WasmLoaderConcurrentTest,WasmExecutionLimitsTest \
  -Dsurefire.failIfNoSpecifiedTests=false -DskipRemoteResources=true -Djacoco.skip=true
```

## 订阅你的插件数据，进行自定义的处理

* 新增一个类 `PluginDataHandler`，实现 `org.apache.shenyu.plugin.base.handler.PluginDataHandler`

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

* 注意 `pluginNamed()` 要和你自定义的插件名称相同。

* 注册成`Spring`的`bean`，参考如下或者直接在实现类上加 `@Component` 注解。

```java
@Bean
public PluginDataHandler pluginDataHandler() {
    return new PluginDataHandler();
}
```

## 动态加载自定义插件

* 当使用此功能时候，上述扩展 `ShenyuPlugin`, `PluginDataHandler`, 不用成为 `spring bean`。只需要构建出扩展项目的jar包即可。

* 使用以下配置：

```yaml
shenyu:
  extPlugin:
    path:  //加载扩展插件jar包路径
    enabled: true //是否开启
    threads: 1  //加载插件线程数量
    scheduleTime: 300 //间隔时间（单位：秒）
    scheduleDelay: 30 //网关启动后延迟多久加载（单位：秒）
```

#### 插件加载路径详解

* 此路径是为存放扩展插件jar包的目录。

* 可以使用 `-Dplugin-ext=xxxx` 指定，也可以使用 `shenyu.extPlugin.path`配置文件指定，如果都没配置，默认会加载网关启动路径下的 `ext-lib`目录。

* 优先级 ：`-Dplugin-ext=xxxx` > `shenyu.extPlugin.path` > `ext-lib(default)`



## 插件jar包上传

* 当使用这个功能时候, 需要把上述扩展的`ShenyuPlugin` 打包成自定义的 ShenyuPlugin Jar 包
* 并且在 ShenyuAdmin 进行配置
  * 进入 ShenyuAdmin - BasicConfig - Plugin 进行添加 plugin 在 pluginJar 中可以添加自定义的 plugin Jar 包
* 自定义的 ShenyuPlugin 如果依赖了其他的第三方包可以 ShenyuBootstrap 启动时加载到 -cp 的第三方jar包目录

注意:

上传jar包插件支持热加载
如果你需要在线修改jar包. 你可以重新打一个jar包. 并且提升版本号, 例如 `1.0.1` 升高至 `1.0.2`

