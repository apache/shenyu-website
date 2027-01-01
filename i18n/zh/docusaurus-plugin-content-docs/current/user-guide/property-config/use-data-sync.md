---
title: 数据同步配置
description: 使用不同的数据同步策略
---

2.7.2 的 Admin 与 Bootstrap 随包提供 WebSocket（默认）、HTTP 长轮询、ZooKeeper、Nacos 和 etcd 同步。Apollo 是已弃用的主仓库可选组件。Consul 和 Polaris 已外置。切换前请核对[版本和回滚步骤](../../deployment/plugin-ownership-migration.md)。

<img src="/img/shenyu/dataSync/data-sync-config-dir-zh.png" width="60%" height="50%" />


数据同步原理请参考设计文档中的  [数据同步原理](../../design/data-sync)  。

### WebSocket同步配置（默认方式，推荐）

* `Apache ShenYu`网关配置

  首先在 `pom.xml` 文件中引入以下依赖：

```xml
    <!-- apache shenyu data sync start use websocket-->
    <dependency>
        <groupId>org.apache.shenyu</groupId>
        <artifactId>shenyu-spring-boot-starter-sync-data-websocket</artifactId>
        <version>2.7.2</version>
    </dependency>
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-websocket-pom.png" width="80%" height="70%" />

在 2.7.2 中，通过密钥管理系统向 Admin 和每台网关注入相同的 `SHENYU_SYNC_WEBSOCKET_TOKEN`。这个令牌只用于节点同步，与用户登录 JWT 分开。下面的地址仅适用于本机。跨主机使用私网 WSS 地址，多个地址以逗号分隔。

**Bootstrap（网关）**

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

凭证一致时，网关收到首批配置。若握手被拒，检查两侧是否注入了相同版本的非空令牌，以及代理是否转发了 `X-Shenyu-Sync-Token`。在隔离环境用缺失或错误的值验证拒绝路径，再恢复并重启。不要输出令牌。参见[安全模型](../../help/security-model/security-model.md)。

当建立连接以后会全量获取一次数据，以后的数据都是增量的更新与新增，性能好。而且也支持断线重连 （默认`30`秒）。推荐使用此方式进行数据同步，也是`Apache ShenYu`默认的数据同步策略。

### Zookeeper同步配置

> 请注意，从 ShenYu 2.5.0 起将不再支持 Zookeeper 3.4.x 或更低版本。如果您已经使用了 Zookeeper 3.4.x 或更低的版本，您需要使用更高的 Zookeeper 版本并重新初始化数据。

* `Apache ShenYu`网关配置

  首先在 `pom.xml` 文件中引入以下依赖：

 ```xml
        <!-- apache shenyu data sync start use zookeeper-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-zookeeper</artifactId>
            <version>2.7.2</version>
        </dependency>
 ```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-zk-pom.png" width="80%" height="70%" />


然后在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    zookeeper:
      url: localhost:2181
      # url: 配置成你的 zookeeper 地址，集群环境请使用（,）分隔
      sessionTimeout: 5000
      connectionTimeout: 2000
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-zk-yml.png" width="80%" height="70%" />


* `shenyu-admin` 配置

在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    zookeeper:
      url: localhost:2181
      # url: 配置成你的 zookeeper 地址，集群环境请使用（,）分隔
      sessionTimeout: 5000
      connectionTimeout: 2000
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-zk-yml.png" width="80%" height="70%" />


使用`zookeeper`同步机制也是非常好的，时效性也高，但是要处理`zookeeper`环境不稳定，集群脑裂等问题。



### Http长轮询同步配置

* `Apache ShenYu`网关配置

首先在 `pom.xml` 文件中引入以下依赖：

```xml
        <!-- apache shenyu data sync start use http-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-http</artifactId>
            <version>2.7.2</version>
        </dependency>
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-http-pom.png" width="80%" height="70%" />


然后在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    http:
      url: http://localhost:9095
      # url: 配置成你的 shenyu-admin 的 ip 与端口地址，多个admin集群环境请使用（,）分隔。
```

   <img src="/img/shenyu/dataSync/shenyu-data-sync-http-yml.png" width="80%" height="70%" />


* `shenyu-admin` 配置

在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    http:
      enabled: true
```

   <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-http-yml.png" width="80%" height="70%" />


使用`Http长轮询`进行数据同步，会让网关很轻量，但时效性略低。它是根据分组`key`来拉取，如果数据量过大，过多，会有一定的影响。原因是一个组下面的一个小地方更改，都会拉取整个组的数据。


### Nacos同步配置

* `Apache ShenYu`网关配置

首先在 `pom.xml` 文件中引入以下依赖：

```xml
        <!-- apache shenyu data sync start use nacos-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-nacos</artifactId>
            <version>2.7.2</version>
        </dependency>
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-nacos-pom.png" width="80%" height="70%" />


然后在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    nacos:
      url: localhost:8848
      # url: 配置成你的 nacos地址，集群环境请使用（,）分隔。
      namespace: 1c10d748-af86-43b9-8265-75f487d20c6c
      username:
      password:
      acm:
        enabled: false
        endpoint: acm.aliyun.com
        namespace:
        accessKey:
        secretKey:
      # 其他参数配置，请参考 naocs官网。
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-nacos-yml.png" width="80%" height="70%" />


* `shenyu-admin` 配置

在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    nacos:
      url: localhost:8848
      # url: 配置成你的 nacos地址，集群环境请使用（,）分隔。
      namespace: 1c10d748-af86-43b9-8265-75f487d20c6c
      username:
      password:
      acm:
        enabled: false
        endpoint: acm.aliyun.com
        namespace:
        accessKey:
        secretKey:
      # 其他参数配置，请参考 naocs官网。
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-nacos-yml.png" width="80%" height="70%" />


### Etcd 同步配置

* `Apache ShenYu`网关配置

首先在 `pom.xml` 文件中引入以下依赖：

```xml
        <!-- apache shenyu data sync start use etcd-->
        <dependency>
            <groupId>org.apache.shenyu</groupId>
            <artifactId>shenyu-spring-boot-starter-sync-data-etcd</artifactId>
            <version>2.7.2</version>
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


然后在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    etcd:
      url: http://localhost:2379
      # url: 配置成你的 etcd，集群环境请使用（,）分隔。
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-etcd-yml.png" width="80%" height="70%" />


* `shenyu-admin` 配置

在 `yml` 文件中进行如下配置:

```yaml
shenyu:
  sync:
    etcd:
      url: http://localhost:2379
      # url: 配置成你的 etcd，集群环境请使用（,）分隔。
```

  <img src="/img/shenyu/dataSync/shenyu-data-sync-admin-etcd-yml.png" width="80%" height="70%" />

### Consul 同步配置

Consul 需要从兼容的 plugin-store 发行版中为 Admin 引入 `shenyu-admin-listener-consul`，为网关引入 `shenyu-spring-boot-starter-sync-data-consul`。保留已有的 KV 数据。网关使用以下配置读取变更。

```yaml
shenyu:
  sync:
    consul:
      url: http://localhost:8500
      waitTime: 1000
      watchDelay: 1000
```

Admin 使用同一地址。

```yaml
shenyu:
  sync:
    consul:
      url: http://localhost:8500
```

### Polaris 同步配置

需要从兼容的 plugin-store 发行版中为 Admin 安装 `shenyu-admin-listener-polaris`，为网关安装 `shenyu-spring-boot-starter-sync-data-polaris`。两端的 `shenyu.sync.polaris.url`、`namespace` 和 `fileGroup` 应保持一致。注册中心实现需另行安装。

### Apollo同步配置

2.7.2 使用主仓库发布的 [Admin 监听器](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu-admin-listener-apollo/2.7.2/)和[网关 Starter](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu-spring-boot-starter-sync-data-apollo/2.7.2/)。Starter 已包含 `shenyu-sync-data-apollo`。保留已有的 Apollo 键，网关从同一应用和集群读取配置。

```yaml
shenyu:
  sync:
    apollo:
      appId: shenyu
      meta: http://localhost:8080
      clusterName: default
      namespace: application
```

在 Admin 设置 `APOLLO_OPENAPI_TOKEN`，通过 Apollo Portal 发布配置。

```yaml
shenyu:
  sync:
    apollo:
      appId: shenyu
      meta: http://localhost:8080
      portalUrl: http://localhost:8070
      env: DEV
      clusterName: default
      namespace: application
      token: ${APOLLO_OPENAPI_TOKEN}
```

停用两端旧的同步通道。重启 Admin 和各网关，确认规则变更能够同步到网关。
