---
title: 客户端属性配置
keywords: ["配置"]
description: Client属性配置
---

[2.7.2 的 HTTP 示例](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-examples/shenyu-examples-http/src/main/resources/application.yml)把 Admin 地址放在 `shenyu.register` 下，把业务服务的地址和路由前缀放在 `shenyu.client.http.props` 下。先按[客户端版本和依赖](../../developer/java-client-compatibility.md#starter)选好 starter，再在业务应用里配置这两部分。

### 属性配置

把 `SHENYU_ADMIN_USER` 和 `SHENYU_ADMIN_PASSWORD` 设为 Admin 的登录账号和密码。这里假设应用监听 8189 端口。

```yaml
shenyu:
  register:
    registerType: http
    serverLists: http://localhost:9095
    props:
      username: ${SHENYU_ADMIN_USER}
      password: ${SHENYU_ADMIN_PASSWORD}
  client:
    http:
      props:
        contextPath: /http
        appName: http
        port: 8189
        isFull: false
```

### 属性详解

##### shenyu.client 配置

| 属性 | 用途 |
| --- | --- |
| `shenyu.register.registerType` | 设为 `http`，通过 HTTP 向 Admin 注册元数据。 |
| `shenyu.register.serverLists` | 填写包含协议的 Admin 地址。多个地址用英文逗号分隔。 |
| `shenyu.register.props` | `username` 和 `password` 用于登录 Admin。 |
| `shenyu.client.http.props.contextPath` | 网关路由前缀，示例中为 `/http`。 |
| `shenyu.client.http.props.appName` | 应用名。省略时，Spring MVC starter 会读取 `spring.application.name`。 |
| `shenyu.client.http.props.host` 和 `port` | 网关能访问的业务服务地址和端口。 |
| `shenyu.client.http.props.isFull` | 默认为 `false`，只注册标注的接口。设为 `true` 时代理整个服务。 |

[gRPC 示例](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-examples/shenyu-examples-grpc/src/main/resources/application.yml)在 `shenyu.client.grpc.props` 下设置 `ipAndPort`（如 `127.0.0.1:38080`）和 `port`（如 `38080`）。

停机钩子的配置放在 `shenyu.register.props` 下。`shutdownWaitTime` 和 `delayOtherHooksExecTime` 的默认值分别是 3000 毫秒和 2000 毫秒。`applicationShutdownHooksClassName` 和 `applicationShutdownHooksFieldName` 默认指向 `java.lang.ApplicationShutdownHooks` 的 `hooks` 字段。

### 服务发现 {#discovery}

默认使用本地发现。要通过 ZooKeeper 注册实例，先加上 [ZooKeeper 依赖](../../developer/java-client-compatibility.md#starter)，再把下面的 `discovery` 放到上面已有的 `shenyu` 下，和 `register` 同级。

```yaml
shenyu:
  discovery:
    enable: true
    register: true
    type: zookeeper
    serverList: 127.0.0.1:2181
    props:
      name: http
```

`shenyu.discovery.serverList` 填 ZooKeeper 地址。注意区分它和末尾带 `s` 的 `shenyu.register.serverLists`，后者仍然指向 Admin。2.7.2 的服务发现实现从 `shenyu.discovery.props` 读取各自的参数。

| 实现 | 参数及默认值 |
| --- | --- |
| `shenyu-registry-zookeeper` | `sessionTimeout` 和 `connectionTimeout` 均为 3000 毫秒。 |
| `shenyu-registry-etcd` | `etcdTimeout` 为 3000 毫秒，`etcdTTL` 为 5 秒。 |
| `shenyu-registry-nacos` | `groupName` 为 `DEFAULT_GROUP`。`nacosNameSpace`、`username`、`password`、`accessKey` 和 `secretKey` 默认为空字符串。 |

有关 Admin 端配置和多协议示例，请看[客户端接入配置](register-center-access.md)。
