---
title: Using Consul with Shenyu-SDK
keywords: ["Using Shenyu-Sdk", "Consul"]
description: Using Shenyu-Sdk
---

## Background explanation

Shenyu offers Shenyu-Sdk to make it easy for services to quickly integrate with the Shenyu gateway. By simply depending on the SDK and doing some simple configuration, client services can call the gateway's exposed APIs as if they were calling local interfaces.

<img src="/img/shenyu/sdk/shenyu-sdk_process.png" width="80%" height="50%" />

Consul registration requires a compatible plugin-store `shenyu-registry-consul` provider and its client libraries in **both** the gateway and the SDK application. The 2.7.2 registry starter omits Consul. No compatible store release has been verified yet. See the [provider matrix](../../deployment/plugin-ownership-migration.md).

## Environment preparation

Refer to `Deployment` guide, and choose a way to start `shenyu-admin` and `shenyu-bootstrap`.

## shenyu-bootstrap

### Maven dependency

In the gateway's `pom.xml` file, introduce the following dependencies.

The POM below covers the core starter. Add `shenyu-registry-consul` separately when a compatible release is available.

```xml
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-spring-boot-starter-registry</artifactId>
    <version>2.7.2</version>
</dependency>
```

### Edit the configuration file

Add the following configuration to the gateway's `yml` configuration file.

```yaml
shenyu:
  register:
    enabled: true
    registerType: consul
    serverLists: localhost:8500
    props:
      checkTtl: 5
      tags: test1,test2
```

## Client Application

### Maven dependency

In the `pom.xml` file of the application client, introduce the following dependencies.

- Shenyu-Sdk Core

Also add the same `shenyu-registry-consul` provider to the SDK runtime.

```xml
<dependencies>
    <dependency>
        <groupId>org.apache.shenyu</groupId>
        <artifactId>shenyu-sdk-core</artifactId>
        <version>2.7.2</version>
    </dependency>

    <dependency>
        <groupId>org.apache.shenyu</groupId>
        <artifactId>shenyu-spring-boot-starter-sdk</artifactId>
        <version>2.7.2</version>
    </dependency>
</dependencies>
```

- Shenyu-Sdk http implementation

> HTTP client implementation, offering okhttp and httpclient as implementation options. Other implementations can be created by extending the `AbstractShenyuSdkClient` class.

```xml
<!-- httpclient -->
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-sdk-httpclient</artifactId>
    <version>2.7.2</version>
</dependency>

<!-- okhttp -->
<!-- 
<dependency>
    <groupId>org.apache.shenyu</groupId>
    <artifactId>shenyu-sdk-okhttp</artifactId>
    <version>2.7.2</version>
</dependency>
-->
```

### Edit the configuration file

Add the following configuration in the application client's `yml` configuration file.

```yaml
shenyu:
  sdk:
    enabled: true
    register-type: consul
    server-lists: localhost:8500
    props:
      waitTime: 30
      watchDelay: 5
```

## Writing the local interface for the SDK

1. In the project startup class, annotate `@EnableShenyuClients(basePackages = "org.apache.shenyu.examples.sdk.http.api")`, where `basePackages` maintains the package location of Shenyu-Sdk's corresponding maintained gateway API interface.

2. Create an interface and use the `@ShenyuClient(name = "xxx", contextId = "ShenyuSdkApiName")` annotation to mark it, where `name` represents the gateway service name. If you need to define multiple beans to maintain the gateway's API, you can use `contextId` as the corresponding bean alias.

3. In the defined interface, add the methods of the interface to be mapped to the shenyu gateway, where the `value` of `@xxMapping` corresponds to the path of the corresponding request in the gateway.

**Example**

Project startup class

```java
import org.apache.shenyu.sdk.spring.EnableShenyuClients;

@SpringBootApplication
@EnableShenyuClients(basePackages = "org.apache.shenyu.examples.sdk.http.api")
public class ShenyuSdkHttpExampleApplication {

    /**
     * main.
     *
     * @param args args
     */
    public static void main(final String[] args) {
        SpringApplication.run(ShenyuSdkHttpExampleApplication.class, args);
    }
}
```

Shenyu-SDK interface

```java
import org.apache.shenyu.sdk.spring.ShenyuClient;

@ShenyuClient(name = "shenyu-gateway", contextId = "ShenyuSdkApiName")
public interface ShenyuHttpClientApi {

    /**
     * findById.
     * test Get.
     *
     * @param id id
     * @return SdkTestDto
     */
    @GetMapping("/http/shenyu/client/findById")
    SdkTestDto findById(@RequestParam("id") String id);
}
```

For more information, refer to the sample project [shenyu-examples-sdk](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-examples/shenyu-examples-sdk)
