---
title: Data Synchronization Config
keywords: ["Data Synchronization"]
description: use different data-sync strategy
---

:::note 2.7.2

External components (`shenyu-spring-boot-starter-sync-data-consul`) come from [plugin-store](https://github.com/apache/shenyu-plugin-store), outside the default 2.7.2 distribution. Install a compatible extension release first; `shenyu-plugin-store.version` refers to the extension version, not automatically the gateway version. External protocol examples are pinned to a plugin-store commit.

:::

This document focuses on how to use different data synchronization strategies. Data synchronization refers to the strategy used to synchronize data to ShenYu gateway after shenyu-admin background operation data. ShenYu gateway currently supports ZooKeeper, WebSocket, HTTP Long Polling, Nacos, Etcd and Consul for data synchronization.

<img src="/img/shenyu/dataSync/data-sync-config-dir-en.png" width="70%" height="60%" />


For details about the data synchronization principles, see [Data Synchronization Design](../../design/data-sync) in the design document.

### WebSocket Synchronization Config(default strategy, recommend)

* `Apache ShenYu` gateway config

  Add these dependencies in `pom.xml`:

```xml
    <!-- apache shenyu data sync start use websocket-->
    <dependency>
        <groupId>org.apache.shenyu</groupId>
        <artifactId>shenyu-spring-boot-starter-sync-data-websocket</artifactId>
        <version>${project.version}</version>
    </dependency>
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-websocket-pom.png" width="80%" height="70%" />

On 2.7.2, inject the same `SHENYU_SYNC_WEBSOCKET_TOKEN` into Admin and each gateway through a secret store. Keep this node credential separate from user JWTs. The URL below is for loopback only. Use private WSS URLs across hosts and separate multiple URLs with commas.

**Bootstrap (gateway)**

```yaml
shenyu:
  sync:
    websocket:
      urls: ws://localhost:9095/websocket
      token: ${SHENYU_SYNC_WEBSOCKET_TOKEN}
```

**Admin**

```yaml
shenyu:
  sync:
    websocket:
      enabled: true
      token: ${SHENYU_SYNC_WEBSOCKET_TOKEN}
```

A matching token allows the initial configuration sync. If the handshake fails, check that both processes received the same nonempty secret version and that the proxy forwards `X-Shenyu-Sync-Token`. In an isolated environment, verify rejection with a missing or different token, then restore it and restart. Never print the token. See the [security model](../../help/security-model/security-model.md).

After the connection is established, the data will be fully obtained once, and the subsequent data will be updated and added increments, with good performance. It also supports disconnection (default: `30` seconds). This mode is recommended for data synchronization and is the default data synchronization strategy of ShenYu.

### Zookeeper Synchronization Config

> Please pay attention! From ShenYu 2.5.0, ShenYu will no longer support Zookeeper 3.4.x or below version. If you're already using Zookeeper, You need to use Zookeeper with a higher version and initialize the data.

* `Apache ShenYu` gateway config

  Add these dependencies in `pom.xml`:

 ```xml
        <!-- apache shenyu data sync start use zookeeper-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-zookeeper</artifactId>
            <version>${project.version}</version>
        </dependency>
 ```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-zk-pom.png" width="80%" height="70%" />


Add these config values in  yaml file:


```yaml
shenyu:
  sync:
    zookeeper:
      url: localhost:2181
       #url: config with your zk address, used by the cluster environment, separated with (,).
      sessionTimeout: 5000
      connectionTimeout: 2000
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-zk-yml.png" width="80%" height="70%" />


* `shenyu-admin` config

Add these config values in  yaml file:


```yaml
shenyu:
  sync:
    zookeeper:
      url: localhost:2181
       #url: config with your zk address, used by the cluster environment, separated with (,).
      sessionTimeout: 5000
      connectionTimeout: 2000
```


  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-zk-yml.png" width="80%" height="70%" />


It is a good idea to use ZooKeeper synchronization mechanism with high timeliness, but we also have to deal with the unstable environment of ZK, cluster brain splitting and other problems.



### HTTP Long Polling Synchronization Config

* `Apache ShenYu` gateway config

Add these dependencies in `pom.xml`:

```xml
        <!-- apache shenyu data sync start use http-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-http</artifactId>
            <version>${project.version}</version>
        </dependency>
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-http-pom.png" width="80%" height="70%" />


Add these config values in  yaml file:

```yaml
shenyu:
    sync:
        http:
             url: http://localhost:9095
        #url: config your shenyu-admin  ip and port,cluster IP by split by (,)
```

   <img src="/img/shenyu/dataSync/shenyu-data-sync-http-yml.png" width="80%" height="70%" />


* `shenyu-admin` config

  Add these config values in  yaml file:

```yaml
shenyu:
  sync:
    http:
      enabled: true
```

   <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-http-yml.png" width="80%" height="70%" />


HTTP long-polling makes the gateway lightweight, but less time-sensitive. It pulls according to the group key, if the data is too large, it will have some influences, a small change under a group will pull the entire group.



### Nacos Synchronization Config

* `Apache ShenYu` gateway config


Add these dependencies in `pom.xml`:

```xml
        <!-- apache shenyu data sync start use nacos-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-nacos</artifactId>
            <version>${project.version}</version>
        </dependency>
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-nacos-pom.png" width="80%" height="70%" />


Add these config values in  yaml file:

```yaml
shenyu:
  sync:
    nacos:
      url: localhost:8848
         # url: config with your nacos address, please use (,) to split your cluster environment.
      namespace: 1c10d748-af86-43b9-8265-75f487d20c6c
      username:
      password:
      acm:
        enabled: false
        endpoint: acm.aliyun.com
        namespace:
        accessKey:
        secretKey:
     # other configure,please refer to the naocs website.
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-nacos-yml.png" width="80%" height="70%" />


* `shenyu-admin` config

  Add these config values in  yaml file:

```yaml
shenyu:
  sync:
      nacos:
        url: localhost:8848
        namespace: 1c10d748-af86-43b9-8265-75f487d20c6c
        username:
        password:
        acm:
          enabled: false
          endpoint: acm.aliyun.com
          namespace:
          accessKey:
          secretKey:
        # url: config with your nacos address, pls use (,) to split your cluster environment.
        # other configure,pls refer to the naocs website.
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-nacos-yml.png" width="80%" height="70%" />


### Etcd Synchronization Config

* `Apache ShenYu` gateway config

  Add these dependencies in `pom.xml`:

```xml
        <!-- apache shenyu data sync start use etcd-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-etcd</artifactId>
            <version>${project.version}</version>
            <exclusions>
                <exclusion>
                    <groupId>io.grpc</groupId>
                    <artifactId>grpc-grpclb</artifactId>
                </exclusion>
                <exclusion>
                    <groupId>io.grpc</groupId>
                    <artifactId>grpc-netty</artifactId>
                </exclusion>
            </exclusions>
        </dependency>
```

<img src="/img/shenyu/dataSync/shenyu-data-sync-etcd-pom.png" width="80%" height="70%" />

Add these config values in  yaml file:

```yaml
shenyu:
    sync:
       etcd:
         url: http://localhost:2379
       #url: config with your etcd address, used by the cluster environment, separated with (,).
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-etcd-yml.png" width="80%" height="70%" />


* `shenyu-admin` config

  Add these config values in  yaml file:

```yaml
shenyu:
  sync:
    etcd:
      url: http://localhost:2379
       #url: config with your etcd address, used by the cluster environment, separated with (,).
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-etcd-yml.png" width="80%" height="70%" />


### Consul Synchronization Config

* `Apache ShenYu` gateway config

Add these dependencies in `pom.xml`:

```xml
<!-- apache shenyu data sync start use consul-->
<dependency>
  <groupId>org.apache.shenyu</groupId>
  <artifactId>shenyu-spring-boot-starter-sync-data-consul</artifactId>
  <version>${shenyu-plugin-store.version}</version>
</dependency>
```

  <img src="/img/shenyu/dataSync/shenyu_consul_sync_gateway.jpg" width="80%" height="70%" />


Add these config values in  yaml file:

```yaml
shenyu:
    sync:
      consul:
        url: http://localhost:8500
        waitTime: 1000	# query wait time
        watchDelay: 1000	# Data synchronization interval                             
```

  <img src="/img/shenyu/dataSync/shenyu_consul_gateway_sync_config.jpg" width="80%" height="70%" />


* `shenyu-admin` config

  Add these config values in  yaml file:

```yaml
shenyu:
  sync:
    consul:
      url: http://localhost:8500
```

  <img src="/img/shenyu/dataSync/shenyu_consul_admin_sync_config.jpg" width="80%" height="70%" />

### Apollo Synchronization Config

If you want to use Apollo as the data sync center, make sure the Apollo deployment and client runtime are compatible with JDK 17.

* `Apache ShenYu` gateway config

Download the corresponding version of the jar package from `https://repo1.maven.org/maven2/org/apache/shenyu/shenyu-spring-boot-starter-sync-data-apollo/`, and then put the jar package into the `/lib` directory.

Add these config values in  yaml file:

```yaml
shenyu:
  sync:
    apollo:
    appId: shenyu
    meta: http://localhost:8080
    env: dev
    clusterName: test
    namespace: application
```

* `Apache ShenYu Admin` config

Download the corresponding version of the jar package from `https://repo1.maven.org/maven2/org/apache/shenyu/shenyu-admin-listener-apollo/`, and then put the jar package into the `/lib` directory.


```yaml
shenyu:
  sync:
    apollo:
      meta: http://localhost:8080
      appId: shenyu
      portalUrl: http://localhost:8070
      env: dev
      clusterName: test
      namespace: application
      token: 0fff5645fc74ee5e0d63a6389433c8c8afc0beea31eed0279ecc1c8961d12da9
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-apollo-yml.png" width="80%" height="70%" />


> After the data synchronization strategy of Apache ShenYu gateway and shenyu-admin is reconfigured, the microservice needs to be restarted.
> the Apache ShenYu gateway and shenyu-admin must use the same synchronization strategy.
