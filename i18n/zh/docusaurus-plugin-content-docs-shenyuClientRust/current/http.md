---
title: HTTP 注册示例
description: 使用 Rust 客户端通过 HTTP 将服务注册到 ShenYu Admin，并检查注册和下线结果。
---

## 通过 HTTP 注册 Rust 服务 {#the-http-type-register}

下面以 [Axum 示例](https://github.com/apache/shenyu-client-rust/tree/main/examples/axum-example)为例。Rust 客户端向 ShenYu Admin 注册接口和服务地址。配置同步到网关后，网关就可以把匹配的请求转发给该服务。

### 准备 ShenYu Admin

启动 ShenYu Admin，确认 Rust 服务可以访问它的 HTTP 端口。示例使用 `http://127.0.0.1:9095`。如果客户端和 Admin 在不同容器中运行，请改用客户端可以访问的 Admin 地址。

### 配置客户端

在示例项目的 [config.yml](https://github.com/apache/shenyu-client-rust/blob/main/examples/axum-example/config.yml) 中设置 `shenyu.register`。下面只展示注册部分。请保留完整配置中的 `uri` 和 `discovery`，根据实际服务填写地址和服务发现参数。

```yaml
shenyu:
  register:
    register_type: "http"
    servers: "http://127.0.0.1:9095"
    namespace_id: ""
    props:
      username: "your-username"
      password: "your-password"
```

将 `username` 和 `password` 替换为可以登录 ShenYu Admin 的账号和密码。

### 创建并注册服务

下面的代码接在路由定义之后。`app` 是已添加业务路由的 `ShenYuRouter` 实例。`app.app_name()` 提供应用名，`app.uri_infos()` 提供接口信息。示例中的 `3000` 是业务服务监听的端口。

```rust
use shenyu_client_rust::config::ShenYuConfig;
use shenyu_client_rust::core::ShenyuClient;
use shenyu_client_rust::IRouter;

let config = ShenYuConfig::from_yaml_file("config.yml").unwrap();
let client = ShenyuClient::new(config, app.app_name(), app.uri_infos(), 3000).unwrap();
client.register().expect("failed to register with ShenYu Admin");
```

客户端先向 Admin 获取注册令牌，再依次提交接口元数据、服务地址和服务发现配置。请分别检查以下日志。只看到登录成功，还不能确认服务已经注册。

| 日志关键字 | 对应步骤 |
| --- | --- |
| `get register token success` | 客户端取得注册令牌。 |
| `register metadata success` | Admin 收到接口信息，例如 `/xxx/health`。 |
| `register uri success` | Admin 收到服务的主机地址、端口和上下文路径。 |
| `register discover config success` | Admin 收到服务发现配置，例如 ZooKeeper 的连接地址和监听路径。 |

如果出现 `Can't get register token`，请先检查 Admin 是否已启动，再核对 `servers`、用户名和密码。如果只出现某个注册步骤的失败日志，请根据日志中的接口路径检查对应的配置。

### 服务下线

在服务的关闭逻辑中调用客户端的下线方法。

```rust
client.offline_register();
```

看到 `offline success` 后，核对日志中的应用名、上下文路径、主机地址和端口，确认下线的是目标实例。
