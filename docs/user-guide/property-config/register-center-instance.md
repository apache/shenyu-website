---
title: Register Center Instance Config
keywords: ["register center"]
description: Register Instance
---

Gateway instance registration is optional in 2.7.2. The registry starter adds ZooKeeper, etcd, Nacos, Eureka and Kubernetes to Bootstrap. SDK and direct `shenyu-registry-core` consumers must select a provider separately. See the [provider matrix](../../deployment/plugin-ownership-migration.md).

### Add Maven dependency

First, introduce the following dependencies in the gateway's `pom.xml` file.

```xml
<!--shenyu registry start-->
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-registry</artifactId>
    <version>2.7.2</version>
</dependency>
<!--shenyu registry end-->
```

### Use zookeeper

> Please pay attention! From ShenYu 2.5.0, ShenYu will no longer support Zookeeper 3.4.x or below version. If you're already using Zookeeper, You need to use Zookeeper with a higher version and initialize the data.

Add the following configuration to the gateway's `yml` file:

```yaml
shenyu:
  register:
    enabled: true
    registerType: zookeeper
    serverLists: localhost:2181 #config with your zk address, used by the cluster environment, separated with (,).
    props:
      sessionTimeout: 3000 #Optional, default 3000
      connectionTimeout: 3000 #Optional, default 3000
```

### Use etcd

Add the following configuration to the gateway's `yml` file:

```yaml
shenyu:
  register:
    enabled: true
    registerType: etcd
    serverLists: http://localhost:2379 #config with your etcd address, used by the cluster environment, separated with (,).
    props:
      etcdTimeout: 3000 #Optional, default 3000
      etcdTTL: 5 #Optional, default 5
```

### Use apollo

Apollo is deprecated in 2.7.2. Add `org.apache.shenyu:shenyu-registry-apollo:2.7.2` alongside the starter and set `APOLLO_OPENAPI_TOKEN` for your portal.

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

### Use Consul

`shenyu-registry-consul` is external. Check the [Consul gateway and SDK requirements](../sdk-usage/shenyu-sdk-consul.md) before selecting this provider.
