---
title: 客户端接入配置
description: 客户端接入配置
---

业务应用通过 HTTP 把元数据注册到 Admin，再由 Admin 把配置同步给网关。应用本身可以提供 HTTP 或 Dubbo 等服务。接入 Java 应用前，先核对 [starter 版本和 Admin 联调记录](../../developer/java-client-compatibility.md)。接入流程见[客户端接入原理](../../design/register-center-design.md)。

<img src="/img/shenyu/register/register-center-config-dir-zh.png" width="70%" height="60%" />

### Http方式注册配置

#### shenyu-admin配置

以下是 [Admin 2.7.2 的配置](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/application.yml)中和 HTTP 注册、上游健康检查相关的部分。

```yaml
shenyu:
  register:
    registerType: http
    props:
      checked: true
      zombieCheckTimes: 5
      scheduledTime: 10
```

#### shenyu-client配置

在业务应用里把 `shenyu.register.serverLists` 指向 Admin，并通过环境变量设置登录账号和密码。这里以监听 8189 端口的 Spring MVC 应用为例。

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

使用 ZooKeeper 时，把实例发现地址填在 `shenyu.discovery.serverList`，具体见[客户端属性配置](client-property-config.md#discovery)。

### 同时注册多种服务类型

如果应用同时引入了 2.7.2 的 Spring MVC 和 [Apache Dubbo starter](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-examples/shenyu-examples-dubbo/shenyu-examples-apache-dubbo-service/src/main/resources/application.yml)，两者共用一份 `register` 配置，在 `client` 下分别指定路由前缀和应用名。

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
    dubbo:
      props:
        contextPath: /dubbo
        appName: dubbo
```
