---
title: WASM plugin design
keywords: ["WASM"]
description:  Apache ShenYu WASM plugin design
---

ShenYu 2.7.2 runs WebAssembly guests in the JVM using Chicory 1.7.3. A Java adapter supplies plugin ordering, access to request data and the decision to continue the chain. See [custom plugins](../developer/custom-plugin.md) for a runnable example.

## Develop Phase

Choose the guest export according to the Java adapter. Names are case sensitive.

| Adapter | Guest exports |
| --- | --- |
| `AbstractWasmPlugin` | `execute(i64)` |
| `AbstractShenyuWasmPlugin` | `doExecute(i64)` after selector and rule matching |
| `AbstractWasmPluginDataHandler` | Optional `handlerPlugin`, `handlerSelector`, `handlerRule`, `removePlugin`, `removeSelector` and `removeRule`, each taking an `i64` ID |

Both request adapters support optional `before(i64)` and `after(i64)` hooks. These surround creation of the reactive publisher. Use the reactive completion signal for work that must run after the response finishes. A missing required request export yields HTTP 500 with ShenYu code 533.

## Prepare Phase

[WasmLoader](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-plugin/shenyu-plugin-wasm-api/src/main/java/org/apache/shenyu/plugin/wasm/api/loader/WasmLoader.java) looks for the fully qualified binary class name plus `.wasm` at the classpath root. Keep the dots and use `$` for nested classes, for example `example.Outer$Plugin.wasm`.

The loader registers WASI Preview 1 and the host imports before instantiating the module. `initWasmCallJavaFunc(Store)` returns `void` and can add imports after the built-ins. A custom `Consumer<Store>` supplies the complete set of application imports instead and skips this hook. Registration runs during construction, so avoid relying on uninitialized subclass fields.

Chicory tries runtime compilation and can fall back to the interpreter. Each loader creates a pool of `min(availableProcessors, 8)` instances by default. Each instance runs the optional `_initialize()` once. Automatic start is disabled. The loader calls neither `_start` nor `main`.

## Runtime Phase

Each export leases an instance exclusively. The default wait for a lease is 30 seconds. `getMemory()` resolves the active instance on the callback thread. Modules without linear memory can load and run. `getMemory()` throws `IllegalStateException` if that instance has no memory or the thread has no active instance.

The guest imports two functions with the same signature.

```wat
(import "shenyu" "get_args" (func (param i64 i64 i32) (result i32)))
(import "shenyu" "put_result" (func (param i64 i64 i32) (result i32)))
```

1. Java assigns an opaque `i64` invocation ID. Keep IDs unique across concurrent calls from **all** adapters sharing an argument map. Publish the argument before entering the guest.
2. The guest passes the ID, an `i64` byte offset (widen a wasm32 pointer) and an `i32` buffer capacity to `get_args`. The host checks the range and writes the serialized bytes. Agree on encoding, short-buffer handling and return codes with the guest.
3. The guest calls `put_result` with the same parameter types and the exact byte count. The guest owns the buffer. Copy and validate the result during the callback. The next call can lease a different instance.
4. Java removes the argument in `finally`, including on failure. By the time the Java continuation runs, it must read any saved decision from request-owned storage such as the exchange. Release any custom state on completion, failure or cancellation.

## Startup limits

Set these example JVM options before constructing the loader. Recreate the component or restart the gateway to change the settings.

```text
-Dshenyu.wasm.execution-timeout-millis=1000
-Dshenyu.wasm.initialization-timeout-millis=10000
-Dshenyu.wasm.max-memory-pages=256
```

Each property defaults to `0` (disabled). A positive execution timeout changes the default initialization timeout to `10000` ms. An explicit `0` disables that initialization limit. Override a setting for the class that owns the resource with, for example, `-Dshenyu.wasm.example.EchoPlugin.execution-timeout-millis=500`. Negative deadlines, invalid numbers or a page count outside `0` to `65536` fail construction.

The initialization timeout applies separately to compilation, each initial instance creation and each `_initialize()` call during startup. The execution timeout includes waiting for a worker and an instance. For timed calls the loader allows up to one worker and one queued task per pool slot. Saturation rejects the call. With an execution timeout, cancelling a request subscription interrupts the waiting task and propagates cancellation to the guest worker.

On timeout the caller receives `ShenyuWasmException`. During timed execution a cancelled or trapped instance is replaced before its next use. A Java or native callback that ignores interruption keeps its worker and lease until it exits, potentially indefinitely. Use process isolation if hard termination is required.

Each page is 64 KiB. A budget of 256 pages allows 16 MiB of linear memory **per instance**, potentially 128 MiB for eight instances in one loader. Budget separately for Java heap allocations and other loaders. A positive budget allows at most one module-owned, unshared memory. The smaller of the module maximum and configured ceiling applies. Excessive initial memory fails initialization. `memory.grow` beyond the ceiling returns `-1`.
