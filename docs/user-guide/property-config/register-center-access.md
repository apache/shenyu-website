---
title: Application Client Access Config
keywords: ["register center"]
description: register center access
---

Your application registers metadata with Admin over HTTP. Admin then syncs the configuration to the gateway. The application itself can serve HTTP, Dubbo or other protocols. For Java applications, check the [starter versions and Admin test results](../../developer/java-client-compatibility.md) first. See [Application Client Access](../../design/register-center-design.md) for the registration flow.

<img src="/img/shenyu/register/app-client-access-config-en.png" width="70%" height="60%" />

### Http Registry Config

#### shenyu-admin config

These settings from the [Admin 2.7.2 configuration](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/application.yml) cover HTTP registration and upstream health checks.

```yaml
shenyu:
  register:
    registerType: http
    props:
      checked: true
      zombieCheckTimes: 5
      scheduledTime: 10
```

#### shenyu-client config

In your application, point `shenyu.register.serverLists` at Admin and set the login credentials through environment variables. This Spring MVC application listens on port 8189.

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

If you use ZooKeeper, put its address in `shenyu.discovery.serverList`. See [Instance discovery](client-property-config.md#discovery).

### Register different type API at same time

If your application uses both the Spring MVC and [Apache Dubbo starters](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-examples/shenyu-examples-dubbo/shenyu-examples-apache-dubbo-service/src/main/resources/application.yml) from 2.7.2, share the `register` section. Give each protocol its own route prefix and application name under `client`.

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
