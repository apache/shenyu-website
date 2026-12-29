---
title: WASM插件设计
keywords: ["WASM"]
description:  Apache ShenYu WASM插件设计
---

ShenYu 2.7.2 使用 Chicory 1.7.3 在 JVM 中运行 WebAssembly 模块。Java 适配器负责插件排序、访问请求数据并决定是否继续执行插件链。可运行的示例见[自定义插件](../developer/custom-plugin.md)。

## 开发阶段

根据 Java 适配器选择模块要导出的函数。函数名区分大小写。

| 适配器 | 模块导出的函数 |
| --- | --- |
| `AbstractWasmPlugin` | `execute(i64)` |
| `AbstractShenyuWasmPlugin` | 选择器和规则匹配后调用 `doExecute(i64)` |
| `AbstractWasmPluginDataHandler` | 可选的 `handlerPlugin`、`handlerSelector`、`handlerRule`、`removePlugin`、`removeSelector` 和 `removeRule`，每个函数接收一个 `i64` 类型的调用 ID |

两种请求适配器都支持可选的 `before(i64)` 和 `after(i64)` 钩子。它们在创建响应式发布者前后执行。需要在响应结束后执行的操作，请使用响应式流的完成信号。缺少必需的请求处理函数时，网关返回 HTTP 500，ShenYu 错误码为 533。

## 准备阶段

[WasmLoader](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-api/src/main/java/org/apache/shenyu/plugin/wasm/api/loader/WasmLoader.java) 在类路径根目录查找以 Java 类的全限定二进制名加 `.wasm` 命名的文件。保留包名中的点，嵌套类使用 `$`，例如 `example.Outer$Plugin.wasm`。

加载器先注册 WASI Preview 1 和宿主函数，再创建模块实例。`initWasmCallJavaFunc(Store)` 返回 `void`，可在内置函数注册后追加导入。如果传入自定义 `Consumer<Store>`，就由它注册应用所需的全部导入，加载器会跳过这个钩子。注册发生在构造期间，请避免依赖子类中尚未初始化的字段。

Chicory 先尝试运行时编译，必要时可回退到解释执行。默认情况下，每个加载器创建一个包含 `min(availableProcessors, 8)` 个实例的池。每个实例各执行一次可选的 `_initialize()`。加载器禁用自动启动，也不会调用 `_start` 或 `main`。

## 运行阶段

每次调用导出函数时，调用方独占一个实例，默认最多等待 30 秒获取实例。`getMemory()` 根据当前回调线程定位正在执行的实例。没有线性内存的模块也可以加载运行。实例没有内存或当前线程未绑定实例时，调用 `getMemory()` 会抛出 `IllegalStateException`。

模块导入的两个宿主函数具有相同的签名。

```wat
(import "shenyu" "get_args" (func (param i64 i64 i32) (result i32)))
(import "shenyu" "put_result" (func (param i64 i64 i32) (result i32)))
```

1. Java 为本次调用分配一个 `i64` 类型的 ID。共用同一张参数表的所有适配器都要保证并发调用的 ID 唯一。进入模块前先将参数写入表中。
2. 模块向 `get_args` 传入 ID、`i64` 字节偏移量（需将 wasm32 指针扩展到 64 位）和 `i32` 缓冲区容量。宿主校验范围后写入序列化的字节。双方需约定编码、缓冲区不足时的处理方式和返回码。
3. 模块调用 `put_result`，最后一个参数为结果的实际字节数。缓冲区归模块所有。宿主要在回调期间复制并校验结果，因为下次调用可能使用另一个实例。
4. Java 在 `finally` 中移除参数，调用失败也会清理。Java 后续处理方法需要使用结果时，应从当前请求的 `exchange` 等位置读取已保存的值。请求完成、失败或取消时都要清理自定义状态。

## 启动参数

在构造加载器前设置 JVM 参数。以下是一组示例值。修改参数后需重新创建组件或重启网关。

```text
-Dshenyu.wasm.execution-timeout-millis=1000
-Dshenyu.wasm.initialization-timeout-millis=10000
-Dshenyu.wasm.max-memory-pages=256
```

各项默认为 `0`，表示关闭相应限制。执行超时为正数时，初始化超时默认改为 `10000` 毫秒，显式设置为 `0` 可关闭初始化超时。可以按资源所属类覆盖单项配置，例如 `-Dshenyu.wasm.example.EchoPlugin.execution-timeout-millis=500`。超时为负数、数值格式错误或页数超出 `0` 至 `65536` 的范围都会导致加载器构造失败。

启动时，编译、创建每个初始实例、执行每次 `_initialize()` 分别计算初始化超时。执行超时包括等待工作线程和实例的时间。对于设置了超时的调用，工作线程数和排队任务数的上限分别等于实例池容量。队列已满且线程都在忙时，加载器拒绝新任务。启用执行超时后，取消请求订阅会中断等待中的任务，并将取消信号传递给执行模块的工作线程。

超时时，调用方收到 `ShenyuWasmException`。启用执行超时后，发生取消或陷阱（trap）的实例会在下一次使用前被替换。如果 Java 或原生回调忽略中断，它会一直占用工作线程和实例，直到回调实际退出。需要强制终止时，请使用进程隔离。

每页为 64 KiB。设置 256 页后，**每个实例**最多可使用 16 MiB 线性内存，单个加载器的 8 个实例合计可达 128 MiB。还需要单独估算 Java 堆分配和其他加载器的用量。启用内存限制后，模块最多可以拥有一块非共享的自有内存。实际页数上限取模块声明值和配置值中较小的一项。初始内存超限会导致初始化失败，`memory.grow` 超限时返回 `-1`。
