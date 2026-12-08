---
title: What Is Java SPI? How ShenYu Uses It for Pluggable Extensions
description: Explore the design trade-offs, implementation, and applications of ShenYu SPI through load balancing, client registration, and instance discovery.
slug: /shenyu-spi-design-trade-offs
date: 2026-12-04
authors:
  - name: IT-Althusser
    url: https://github.com/IT-Althusser
tags: [SPI, Apache ShenYu]
---

When the load balancer factory receives an algorithm name such as `roundRobin`, it can invoke the corresponding implementation. Java SPI provides the service discovery model, and ShenYu draws on Dubbo to implement its own loader for selecting extensions by name. Load balancing and the registration and discovery paths show two ways to use the design.

<!-- truncate -->

The source examples use [Apache ShenYu v2.7.2](https://github.com/apache/shenyu/tree/0b69b8df886be458e55a9e1794dc8c1cdae85921).

## 1. A brief introduction to Java SPI

SPI stands for Service Provider Interface. The caller defines a contract, and service providers implement it. Callers depend on the interface, and providers can ship their implementations separately.

Java provides ServiceLoader as its standard implementation. For a service interface named com.demo.Codec, a provider adds a file named META-INF/services/com.demo.Codec to its JAR and lists one fully qualified implementation class name per line. ServiceLoader discovers providers lazily, creating and caching instances as callers iterate. The stream() method added in Java 9 also lets callers inspect a Provider's type before instantiating the selected provider. Named modules can declare uses and provides in their module descriptors.

This approach lets applications put separately packaged implementations on the classpath. To select an implementation by a name used in configuration, the caller needs a mapping from names to providers.

## 2. How ShenYu implements SPI

ShenYu uses plugins to assemble gateway capabilities. SPI handles the parts of those capabilities that have stable interfaces and replaceable implementations. Callers use extension interfaces, and separate modules can supply implementations. For extensions selected by name, callers use configuration to look up an implementation on the classpath.

ShenYu SPI consists of extension interfaces, implementation classes, registration files, and ExtensionLoader. The interface carries @SPI and its implementation carries @Join. The registration file maps each extension name to an implementation class. ExtensionLoader reads these mappings so that application code can look up an implementation by its configured name.

### Where ShenYu uses SPI

- **Registration and discovery** include client registration with Admin over HTTP and instance registry and discovery implementations for ZooKeeper, Etcd, Nacos, Apollo, Eureka, and Kubernetes.
- **Gateway strategies** include load balancing, cache construction, rate-limiting algorithms and key resolution, rule matching, and condition parameter resolution.
- **Common components** include Basic Auth, JWT, encryption, log masking, Prometheus metrics, W3C trace context propagation, SDK HTTP clients, and mock data generators.

The gateway plugin chain coordinates request processing. When a plugin needs a specific strategy, it can use ExtensionLoader to obtain it.

### 1. Define the extension interface

Each load-balancing algorithm receives the upstream list and request-related data and returns the selected upstream.

```java
@SPI
public interface LoadBalancer {

    Upstream select(List<Upstream> upstreamList, LoadBalanceData data);
}
```

The shenyu-loadbalancer module contains the implementations. RoundRobinLoadBalancer and RandomLoadBalancer use the same interface for round-robin and random selection, respectively. Both carry @Join.

### 2. Register extension names and implementation classes

ShenYu uses META-INF/shenyu/ as its resource directory. Each registration file takes its name from the fully qualified name of the interface. The load-balancing registration file uses the following path.

```text
META-INF/shenyu/org.apache.shenyu.loadbalancer.spi.LoadBalancer
```

The file uses the Properties format. The extension name is on the left of the equals sign, and the fully qualified implementation class name is on the right.

```properties
random=org.apache.shenyu.loadbalancer.spi.RandomLoadBalancer
roundRobin=org.apache.shenyu.loadbalancer.spi.RoundRobinLoadBalancer
hash=org.apache.shenyu.loadbalancer.spi.HashLoadBalancer
leastActive=org.apache.shenyu.loadbalancer.spi.LeastActiveLoadBalance
p2c=org.apache.shenyu.loadbalancer.spi.P2cLoadBalancer
shortestResponse=org.apache.shenyu.loadbalancer.spi.ShortestResponseLoadBalancer
```

Configuration uses roundRobin for round-robin selection. If the class is renamed or moved to another package, updating the resource file mapping preserves the existing configuration name.

### 3. Look up implementations by name

LoadBalancerFactory receives the algorithm name, gets the corresponding implementation through ExtensionLoader, and calls it through the shared interface.

```java
public static Upstream selector(final List<Upstream> upstreamList,
                                final String algorithm,
                                final LoadBalanceData data) {
    LoadBalancer loadBalance = ExtensionLoader
            .getExtensionLoader(LoadBalancer.class)
            .getJoin(algorithm);
    return loadBalance.select(upstreamList, data);
}
```

When algorithm is roundRobin, the loader uses the registration file to find RoundRobinLoadBalancer. The factory invokes the algorithm through the LoadBalancer interface.

To add an algorithm at the SPI layer, implement LoadBalancer, mark the class with @Join, and add a name mapping to the interface's file under META-INF/shenyu.

When a client reports API metadata and service URIs to Admin, the registration repository factory uses the configured registerType to find a ShenyuClientRegisterRepository implementation.

```java
ShenyuClientRegisterRepository repository = ExtensionLoader
        .getExtensionLoader(ShenyuClientRegisterRepository.class)
        .getJoin(shenyuRegisterCenterConfig.getRegisterType());
```

For http, the factory obtains HttpClientRegisterRepository, calls init, sets up a shutdown hook, and caches the repository by type. When Admin creates an instance discovery configuration, it uses ShenyuInstanceRegisterRepositoryFactory to load a ShenyuInstanceRegisterRepository by discoveryType. It then initializes the instance with the registry address and properties.

```java
ShenyuInstanceRegisterRepository discoveryService =
        ShenyuInstanceRegisterRepositoryFactory.loadRepository(type);
discoveryService.init(discoveryConfig);
```

For an Admin discovery configuration with type zookeeper, the loader obtains ZookeeperInstanceRegisterRepository. The implementation carries @Join(isSingleton = false), so the loader creates a new instance on every lookup. The caller manages the instance for its discovery configuration.

## 3. Why ShenYu uses SPI

The load balancer factory receives an algorithm name, and the registration and discovery factories receive a registry type. By passing these names to a shared loader, callers can keep using the same interfaces as extension modules ship new name mappings with their JARs. The loader also handles defaults, ordering, instance reuse, and name validation.

### Trade-offs among JDK ServiceLoader, Dubbo SPI, and ShenYu SPI

JDK ServiceLoader provides a standard mechanism for discovering providers. To support ShenYu's usage, an additional layer would define extension names, defaults, ordering, and instance creation, and handle name conflicts. In the load-balancing example, the caller wants to pass roundRobin to the loader and get the named algorithm instance. The JDK provides the APIs for discovery and instantiation, and the project defines the mapping between its configuration names and implementation classes.

ShenYu's SPI.java and ExtensionLoader.java both reference Dubbo's extension mechanism. ShenYu adopts registration and lookup by extension name and supports a named default. Its @Join annotation specifies extension ordering and instance reuse. Dubbo's extension system also supports adaptive selection, conditional activation, and dependency injection. The load-balancing, registration, and discovery code in ShenYu passes names directly from configuration. Each component initializes instances according to its needs.

| Dimension | JDK ServiceLoader | Dubbo SPI | ShenYu SPI |
| --- | --- | --- | --- |
| Classpath registration | The interface file lists one provider class per line | Extension names map to implementation classes | Extension names map to implementation classes |
| Lookup by configured name | The caller defines a name mapping | getExtension(name) | getJoin(name) |
| Defaults and ordering | The caller defines the rules | @SPI declares the default, and @Activate supports conditional activation and ordering | @SPI declares the default, and getJoins sorts by @Join order |
| Implementation selection | The caller inspects providers | Supports named and adaptive selection | The caller reads the name from configuration and passes it in |
| Construction and reuse | Provided by ServiceLoader and the Provider API | Managed by Dubbo's extension system, which supports injecting extension dependencies | Uses a no-argument constructor, and @Join controls reuse or creation on each call |

At the module level, directly using Dubbo SPI would make the shared extension points use Dubbo's annotations, loading API, and resource conventions. ShenYu uses its own registration format and API to keep those extension points in the separate shenyu-spi module. Caching, rate limiting, registration, and discovery can all use that mechanism. ShenYu maintains the code for scanning resources, handling name conflicts, and managing concurrent caches.

## 4. Following the ExtensionLoader call path

ExtensionLoader validates the extension interface, reads registration resources, and checks implementation classes. It then creates or reuses an instance by name.

### 1. Get and cache a loader

getExtensionLoader requires an interface marked with @SPI.

```java
public static <T> ExtensionLoader<T> getExtensionLoader(final Class<T> clazz,
                                                          final ClassLoader cl) {
    Objects.requireNonNull(clazz, "extension clazz is null");

    if (!clazz.isInterface()) {
        throw new IllegalArgumentException("extension clazz (" + clazz + ") is not interface!");
    }
    if (!clazz.isAnnotationPresent(SPI.class)) {
        throw new IllegalArgumentException("extension clazz (" + clazz
                + ") without @" + SPI.class + " Annotation");
    }

    LoaderKey key = new LoaderKey(clazz, cl);
    ExtensionLoader<?> extensionLoader = LOADERS.get(key);
    if (Objects.isNull(extensionLoader)) {
        ExtensionLoader<T> newExtensionLoader = new ExtensionLoader<>(clazz, cl);
        ExtensionLoader<?> previous = LOADERS.putIfAbsent(key, newExtensionLoader);
        extensionLoader = Objects.isNull(previous) ? newExtensionLoader : previous;
    }
    return (ExtensionLoader<T>) extensionLoader;
}
```

LOADERS is a concurrent cache. LoaderKey combines the interface type and the class loader used to look up resources. Lookups for the same interface with different class loaders use separate cache entries. The source also provides methods for removing entries. To make the corresponding class loader eligible for unloading, callers must also release any references to loaders and extension instances they hold.

### 2. Read and parse registration resources on demand

On the first extension lookup for an interface, ExtensionLoader reads and caches its extension definitions. The resource path combines a fixed directory and the fully qualified interface name. The excerpt omits I/O exception handling.

```java
private static final String SHENYU_DIRECTORY = "META-INF/shenyu/";

private void loadDirectory(final Map<String, ClassEntity> classes) {
    String fileName = SHENYU_DIRECTORY + clazz.getName();
    Enumeration<URL> urls = Objects.nonNull(this.classLoader)
            ? classLoader.getResources(fileName)
            : ClassLoader.getSystemResources(fileName);
    if (Objects.nonNull(urls)) {
        while (urls.hasMoreElements()) {
            loadResources(classes, urls.nextElement());
        }
    }
}
```

getResources enumerates all classpath resources with the matching name. The application and several dependency JARs can each supply a registration file for the same extension interface. loadResources reads each name-to-implementation mapping via Properties and passes it to loadClass for validation.

loadClass loads the implementation class and checks that it implements the interface and carries @Join. When two mappings use the same name for different implementation classes, the loader reports a conflict. The scan loads and initializes classes. Extension objects are created when requested.

### 3. Describe extension metadata with @SPI and @Join

@SPI can declare the default extension name. When the caller invokes getDefaultJoin, the loader uses that name to get an implementation. For LoadBalancer, the factory supplies the algorithm name and the @SPI annotation on the interface uses the empty default.

@Join provides order and isSingleton. This declaration creates an instance on each lookup and uses 1 as the sort value.

```java
@Join(order = 1, isSingleton = false)
public class ExampleLoadBalancer implements LoadBalancer {
    // 策略实现
}
```

getJoins sorts extensions by ascending order value. isSingleton defaults to true, so the loader caches the instance. Setting it to false creates a new object on every getJoin(name) call.

### 4. Create or retrieve an instance by name with getJoin

getJoin first looks up the ClassEntity by name. Blank and unregistered names trigger different exceptions. The loader directly creates non-singleton extensions. For singletons, the Holder and synchronization let the loader reuse the initialized instance.

```java
public T getJoin(final String name) {
    if (StringUtils.isBlank(name)) {
        throw new NullPointerException("get join name is null");
    }
    ClassEntity classEntity = getExtensionClassesEntity().get(name);
    if (Objects.isNull(classEntity)) {
        throw new IllegalArgumentException(name + " name is error");
    }
    if (!classEntity.isSingleton()) {
        return (T) createExtension(classEntity);
    }

    Holder<Object> objectHolder = cachedInstances.get(name);
    if (Objects.isNull(objectHolder)) {
        cachedInstances.putIfAbsent(name, new Holder<>());
        objectHolder = cachedInstances.get(name);
    }
    Object value = objectHolder.getValue();
    if (Objects.isNull(value)) {
        synchronized (objectHolder) {
            value = objectHolder.getValue();
            if (Objects.isNull(value)) {
                createExtension(name, objectHolder);
                value = objectHolder.getValue();
            }
        }
    }
    return (T) value;
}
```

The loader also stores singletons by implementation class in joinInstances. Within the same loader, multiple names that map to the same implementation class can reuse an instance.

The loader calls the no-argument constructor via reflection. The factory or Admin later supplies registration repository settings by calling init.

## 5. Where this design applies

This design suits stable interfaces whose implementations need to be replaceable by name or supplied by independent modules. Examples include strategy selection, protocol adaptation, and SDK plugins. Define a stable interface and configuration name, then package the implementation with its registration resource. Choose defaults, ordering, and instance reuse based on callers' needs.

Instance scope depends on the state and resources the instance owns. A round-robin algorithm can reuse an instance that holds weight state. ZooKeeper discovery requires instances that manage their connections separately for each configuration. Provider JARs need to be on the classpath visible to the loader. The loader caches extension definitions and singleton instances.

## 6. Source code and verification

- The loader reads registration files, validates types, and creates instances. [ExtensionLoader](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/main/java/org/apache/shenyu/spi/ExtensionLoader.java)
- The annotations define defaults, ordering, and instance reuse. [SPI](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/main/java/org/apache/shenyu/spi/SPI.java) · [Join](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/main/java/org/apache/shenyu/spi/Join.java)
- The registration file and factory show how algorithm names map to implementations. [Load-balancing registration file](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-loadbalancer/src/main/resources/META-INF/shenyu/org.apache.shenyu.loadbalancer.spi.LoadBalancer) · [LoadBalancerFactory](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/factory/LoadBalancerFactory.java)
- The two registration and discovery paths obtain and initialize their extensions. [Client registration factory](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-client/shenyu-client-core/src/main/java/org/apache/shenyu/client/core/register/ShenyuClientRegisterRepositoryFactory.java) · [Instance discovery processor](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-admin/src/main/java/org/apache/shenyu/admin/discovery/AbstractDiscoveryProcessor.java)
- Loader tests cover default extensions, ordering, singleton and non-singleton instances, and invalid names. Run `./mvnw -pl shenyu-spi -am test` from the ShenYu source repository. [ExtensionLoaderTest](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/test/java/org/apache/shenyu/spi/ExtensionLoaderTest.java)

## Summary

Load balancing, registration, and discovery share ShenYu's extension loader, while each component controls its own configuration and initialization. For similar designs, treat the extension name as a contract between the caller and provider, and use the component's state to decide the scope of its instance cache.

## References

- [A guide to Java SPI, JavaGuide](https://javaguide.cn/java/basis/spi.html)
- [ServiceLoader, Java SE 17 API](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ServiceLoader.html)
- [Apache ShenYu SPI extension design](https://shenyu.apache.org/zh/docs/design/spi-design)
- [Apache Dubbo SPI extension design](https://dubbo.apache.org/en/overview/mannual/java-sdk/reference-manual/architecture/dubbo-spi/)
- [ShenYu SPI design and implementation walkthrough](https://shenyu.apache.org/zh/blog/SPI-SourceCode-Analysis-SPI)
- [shenyu-spi module dependencies](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/pom.xml)
