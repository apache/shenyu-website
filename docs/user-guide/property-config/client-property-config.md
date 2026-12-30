---
title: Client Property Config
keywords: ["Config"]
description: Client Property Config
---

The [2.7.2 HTTP example](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-examples/shenyu-examples-http/src/main/resources/application.yml) puts the Admin address under `shenyu.register` and your service address and route prefix under `shenyu.client.http.props`. [Choose the starter and its dependencies](../../developer/java-client-compatibility.md#starter), then configure both sections in the application.

### Property Config

Set `SHENYU_ADMIN_USER` and `SHENYU_ADMIN_PASSWORD` to the login credentials for Admin. This example assumes the application listens on port 8189.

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

### Property Detail

##### shenyu.client config

| Property | How to use it |
| --- | --- |
| `shenyu.register.registerType` | Set `http` to register metadata with Admin over HTTP. |
| `shenyu.register.serverLists` | Include the scheme in each Admin URL. Separate multiple URLs with commas. |
| `shenyu.register.props` | The client uses `username` and `password` to log in to Admin. |
| `shenyu.client.http.props.contextPath` | The gateway route prefix, `/http` in this example. |
| `shenyu.client.http.props.appName` | The application name. The Spring MVC starter falls back to `spring.application.name`. |
| `shenyu.client.http.props.host` and `port` | The host and port the gateway can use to reach your service. |
| `shenyu.client.http.props.isFull` | Defaults to `false` for annotated endpoints. Set `true` to proxy the whole service. |

The [gRPC example](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-examples/shenyu-examples-grpc/src/main/resources/application.yml) sets `ipAndPort` (`127.0.0.1:38080`) and `port` (`38080`) under `shenyu.client.grpc.props`.

Shutdown hook settings go under `shenyu.register.props`. `shutdownWaitTime` defaults to 3000 ms and `delayOtherHooksExecTime` to 2000 ms. The defaults for `applicationShutdownHooksClassName` and `applicationShutdownHooksFieldName` point to the `hooks` field in `java.lang.ApplicationShutdownHooks`.

### Instance discovery {#discovery}

Discovery defaults to local mode. To register instances with ZooKeeper, add the [ZooKeeper dependency](../../developer/java-client-compatibility.md#starter) and merge this `discovery` section alongside `register` under the existing `shenyu` key.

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

`shenyu.discovery.serverList` points to ZooKeeper. The plural `shenyu.register.serverLists` still points to Admin. In 2.7.2 each provider reads its settings from `shenyu.discovery.props`.

| Provider | Settings and defaults |
| --- | --- |
| `shenyu-registry-zookeeper` | `sessionTimeout` and `connectionTimeout` both default to 3000 ms. |
| `shenyu-registry-etcd` | `etcdTimeout` defaults to 3000 ms and `etcdTTL` to 5 seconds. |
| `shenyu-registry-nacos` | `groupName` defaults to `DEFAULT_GROUP`. `nacosNameSpace`, `username`, `password`, `accessKey` and `secretKey` default to empty strings. |

See [Application Client Access Config](register-center-access.md) for the Admin settings and a multi-protocol example.
