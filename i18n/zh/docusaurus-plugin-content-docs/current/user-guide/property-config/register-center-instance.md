---
title: 注册中心配置
description: 注册中心配置
---

2.7.2 的网关按需启用实例注册。注册中心 Starter 为 Bootstrap 引入 ZooKeeper、etcd、Nacos、Eureka 和 Kubernetes。SDK 和直接使用 `shenyu-registry-core` 的应用需另行引入对应实现。参见[注册中心对照表](../../deployment/plugin-ownership-migration.md)。

### 添加Maven依赖

首先，在网关的 `pom.xml` 文件中引入如下依赖。

```xml
<!--shenyu registry start-->
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-registry</artifactId>
    <version>2.7.2</version>
</dependency>
<!--shenyu registry end-->
```

### 使用zookeeper

> 请注意，从 ShenYu 2.5.0 起将不再支持 Zookeeper 3.4.x 或更低版本。如果您已经使用了 Zookeeper 3.4.x 或更低的版本，您需要使用更高的 Zookeeper 版本并重新初始化数据。

在网关的 `yml` 文件中添加如下配置：

```yaml
shenyu:
  register:
    enabled: true
    registerType: zookeeper
    serverLists: localhost:2181 #配置成你的 zookeeper 地址，集群环境请使用（,）分隔
    props:
      sessionTimeout: 3000 #可选，默认3000
      connectionTimeout: 3000 #可选，默认3000
```

### 使用etcd

在网关的 `yml` 文件中添加如下配置：

```yaml
shenyu:
  register:
    enabled: true
    registerType: etcd
    serverLists: http://localhost:2379 #配置成你的 etcd 地址，集群环境请使用（,）分隔。
    props:
      etcdTimeout: 3000 #可选，默认3000
      etcdTTL: 5 #可选，默认5
```

### 使用 Apollo

2.7.2 中的 Apollo 已弃用。除上述 Starter 外，还需引入 `org.apache.shenyu:shenyu-registry-apollo:2.7.2` 并设置对应 Portal 的 `APOLLO_OPENAPI_TOKEN`。

```yaml
shenyu:
  register:
    enabled: true
    registerType: apollo
    serverLists: http://localhost:8080
    props:
      env: DEV
      appId: shenyu
      namespace: application
      clusterName: default
      token: ${APOLLO_OPENAPI_TOKEN}
      portalUrl: http://localhost:8070
```

### 使用consul

`shenyu-registry-consul` 为外置组件。使用前请检查 [Consul 网关与 SDK 依赖](../sdk-usage/shenyu-sdk-consul.md)。
