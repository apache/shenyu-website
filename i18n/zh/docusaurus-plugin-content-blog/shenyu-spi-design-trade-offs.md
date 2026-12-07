---
title: Java SPI 是什么？ShenYu 如何用它实现可插拔扩展
description: 结合负载均衡和注册发现，讲解 ShenYu SPI 的技术取舍、实现源码和可迁移场景。
slug: /shenyu-spi-design-trade-offs
date: 2026-12-04
authors:
  - name: IT-Althusser
    url: https://github.com/IT-Althusser
tags: [SPI, Apache ShenYu]
---

在 ShenYu 中，负载均衡工厂拿到 `roundRobin` 这样的算法名，就能调用对应实现。Java SPI 提供了服务发现的思路，ShenYu 在此基础上参考 Dubbo，自行实现了按名称选择扩展的加载器。负载均衡和注册发现展示了这套设计的两种用法。

<!-- truncate -->

源码示例以 [Apache ShenYu v2.7.2](https://github.com/apache/shenyu/tree/0b69b8df886be458e55a9e1794dc8c1cdae85921) 为准。

## 一、先简单认识 Java SPI

SPI 是 Service Provider Interface 的缩写，可以理解为“由调用方定义规则、由服务提供方实现规则”的扩展方式。调用方依赖接口，服务提供方实现接口并独立交付。

Java 提供的标准实现是 ServiceLoader。以 com.demo.Codec 为服务接口为例，服务提供方在 JAR 中放置文件 META-INF/services/com.demo.Codec，文件内按行列出实现类的全限定名。调用方通过 ServiceLoader 按需发现提供者，迭代时创建并缓存实例。Java 9 引入的 stream() 还可以先检查 Provider 的类型，再实例化选中的提供者。命名模块可通过模块描述符声明 uses 和 provides。

这种方式适合把可替换实现单独打包，随应用类路径一起提供。按业务名称选择实现时，调用方需要定义名称与提供者的映射。

## 二、ShenYu SPI 是怎么实现的

ShenYu 通过插件组合网关能力，SPI 负责其中“接口稳定、实现可替换”的部分。调用方使用扩展接口，具体实现可以由各模块单独提供。对于按名称选择的扩展点，调用方根据配置查找已加入类路径的实现。

ShenYu SPI 由扩展接口、扩展实现、注册文件和 ExtensionLoader 组成。扩展接口使用 @SPI 标记，实现类使用 @Join 标记。注册文件保存“扩展名 = 实现类”的映射。ExtensionLoader 读取这些映射后，业务代码便可以根据配置名称取得相应实现。

### SPI 在 ShenYu 中的应用

- **注册与发现**包括客户端到 Admin 的 HTTP 注册，以及 ZooKeeper、Etcd、Nacos、Apollo、Eureka 和 Kubernetes 等实例注册与发现实现。
- **网关策略**包括负载均衡、缓存构建、限流算法、限流 key 解析、规则匹配和条件参数解析。
- **通用组件**包括 Basic Auth、JWT、加密、日志脱敏、Prometheus 指标、W3C 链路上下文传播、SDK HTTP 客户端和 Mock 数据生成器。

网关插件链组织请求的处理流程。需要选择具体策略时，插件可以用 ExtensionLoader 获取实现。

### 1. 定义扩展接口

负载均衡扩展接口规定每种算法都要接收上游列表和请求相关数据，并返回选中的上游。

```java
@SPI
public interface LoadBalancer {

    Upstream select(List<Upstream> upstreamList, LoadBalanceData data);
}
```

负载均衡实现位于 shenyu-loadbalancer 模块。RoundRobinLoadBalancer 和 RandomLoadBalancer 共用这个接口，各自实现轮询和随机算法，并通过 @Join 声明为扩展实现。

### 2. 注册扩展名和实现类

ShenYu 使用 META-INF/shenyu/ 作为资源目录，文件名是接口的全限定名。负载均衡注册文件使用下面的路径。

```text
META-INF/shenyu/org.apache.shenyu.loadbalancer.spi.LoadBalancer
```

文件采用 Properties 格式，等号左边是扩展名称，右边是实现类全限定名。

```properties
random=org.apache.shenyu.loadbalancer.spi.RandomLoadBalancer
roundRobin=org.apache.shenyu.loadbalancer.spi.RoundRobinLoadBalancer
hash=org.apache.shenyu.loadbalancer.spi.HashLoadBalancer
leastActive=org.apache.shenyu.loadbalancer.spi.LeastActiveLoadBalance
p2c=org.apache.shenyu.loadbalancer.spi.P2cLoadBalancer
shortestResponse=org.apache.shenyu.loadbalancer.spi.ShortestResponseLoadBalancer
```

配置用 roundRobin 表示轮询。实现类改名或移动包时，更新资源文件中的映射即可保留原来的配置名。

### 3. 业务代码按名称调用

LoadBalancerFactory 接收算法名称，通过 ExtensionLoader 取得对应实现，再调用统一接口。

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

当 algorithm 为 roundRobin 时，加载器会根据注册文件找到 RoundRobinLoadBalancer。工厂通过 LoadBalancer 接口调用算法。

在 SPI 层新增算法时，实现 LoadBalancer 并加上 @Join，再在接口对应的 META-INF/shenyu 文件中登记名称映射。

客户端向 Admin 上报接口元数据和服务 URI 时，注册仓库工厂按配置的 registerType 从 ShenyuClientRegisterRepository 获取实现。

```java
ShenyuClientRegisterRepository repository = ExtensionLoader
        .getExtensionLoader(ShenyuClientRegisterRepository.class)
        .getJoin(shenyuRegisterCenterConfig.getRegisterType());
```

配置为 http 时，工厂得到 HttpClientRegisterRepository，调用 init、设置关闭钩子并按类型缓存仓库。Admin 创建实例发现配置时，通过 ShenyuInstanceRegisterRepositoryFactory 按 discoveryType 加载 ShenyuInstanceRegisterRepository，再传入注册中心地址和属性初始化实例。

```java
ShenyuInstanceRegisterRepository discoveryService =
        ShenyuInstanceRegisterRepositoryFactory.loadRepository(type);
discoveryService.init(discoveryConfig);
```

Admin 的发现配置使用 zookeeper 时，加载器取得 ZookeeperInstanceRegisterRepository。该实现标注 @Join(isSingleton = false)，每次加载都创建一个新对象，由调用方按发现配置管理。

## 三、ShenYu 为什么要用 SPI

负载均衡工厂收到算法名，注册发现工厂收到注册类型。把这些名称交给同一个加载器，扩展模块就能随 JAR 提供新的名称映射，调用方沿用原来的接口。默认项、排序、实例复用和名称校验也由加载器统一处理。

### JDK ServiceLoader、Dubbo SPI 与 ShenYu SPI 的技术取舍

使用 JDK ServiceLoader 可以复用标准的提供者发现机制。要支持 ShenYu 的用法，还需在上层约定扩展名称、默认项、排序和实例创建方式，并处理名称冲突。以负载均衡为例，调用方希望把 roundRobin 直接交给加载器，由加载器根据名称取得算法实例。JDK 提供发现和实例化的基础 API，业务名称与实现类的映射仍由项目定义。

ShenYu 的 SPI.java 和 ExtensionLoader.java 都引用了 Dubbo 的扩展机制。ShenYu 借鉴了按扩展名注册、查找和选取默认项的做法，并用 @Join 约定扩展顺序和实例复用方式。Dubbo 的扩展体系还提供自适应选择、条件激活和依赖注入。ShenYu 的负载均衡和注册发现调用直接提供配置名，具体组件按业务需要初始化实例。

| 取舍维度 | JDK ServiceLoader | Dubbo SPI | ShenYu SPI |
| --- | --- | --- | --- |
| 类路径上的注册方式 | 接口文件逐行列出提供者类名 | 扩展名映射实现类 | 扩展名映射实现类 |
| 按配置名查找 | 调用方约定名称映射 | getExtension(name) | getJoin(name) |
| 默认项与顺序 | 调用方定义规则 | @SPI 指定默认项，@Activate 支持条件激活和排序 | @SPI 指定默认项，@Join 的 order 用于 getJoins 排序 |
| 选择实现 | 调用方检查提供者 | 支持按名称选择和自适应选择 | 调用方读取配置并传入名称 |
| 构造与复用 | 由 ServiceLoader 和 Provider API 提供 | 由 Dubbo 扩展体系管理，并支持扩展依赖注入 | 无参构造，@Join 可声明复用或每次创建新对象 |

从模块依赖看，直接复用 Dubbo SPI 会让通用扩展点采用 Dubbo 的注解、加载 API 和资源约定。ShenYu 用自己的注册格式和 API，把通用扩展点留在独立的 shenyu-spi 模块。这样，缓存、限流和注册发现都可以共用这套机制。资源扫描、名称冲突和并发缓存的维护则由 ShenYu 自己承担。

## 四、沿调用链看 ExtensionLoader 源码

ExtensionLoader 先校验扩展接口，再读取注册资源、校验实现类，最后按名称创建或复用实例。

### 1. 获取并缓存加载器

getExtensionLoader 要求传入带 @SPI 的接口。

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

LOADERS 是并发缓存，LoaderKey 由接口类型和资源查找所用的类加载器组成。同一个接口使用不同的类加载器时，各自拥有独立的加载器缓存。源码还提供清理缓存条目的入口，调用方也要释放持有的加载器和扩展实例，才能让对应的类加载器具备卸载条件。

### 2. 延迟读取扩展资源并解析注册表

第一次查询该接口的扩展时，ExtensionLoader 读取并缓存扩展定义。资源路径由固定目录和接口全限定名组成。以下节选省略 I/O 异常处理。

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

getResources 会枚举类路径下的同名资源，所以主程序和多个依赖 JAR 可以分别提供同一个扩展接口的注册文件。loadResources 使用 Properties 读取每个 名称=实现类 配置，再交给 loadClass 校验。

loadClass 通过类加载器加载实现类，并检查实现类是否实现当前接口、是否带 @Join。同名扩展指向不同实现类时，加载器会报告冲突。扫描时会加载并初始化实现类，具体扩展对象在随后获取时创建。

### 3. @SPI 和 @Join 描述扩展元数据

@SPI 可以声明默认扩展名。调用 getDefaultJoin 时，加载器根据该默认名获取实现。LoadBalancer 由工厂传入算法名，接口上的 @SPI 使用空的默认值。

@Join 提供 order 和 isSingleton 两项配置。下面的声明表示该扩展按次创建，并以 1 作为排序值。

```java
@Join(order = 1, isSingleton = false)
public class ExampleLoadBalancer implements LoadBalancer {
    // 策略实现
}
```

getJoins 按 order 升序排列扩展。isSingleton 默认为 true，实例会缓存在当前加载器中。设为 false 时，每次 getJoin(name) 都会创建新对象。

### 4. getJoin 按名称创建或取出实例

getJoin 先按名称查找 ClassEntity。空白名称和未注册名称分别触发不同的异常。非单例扩展直接创建，单例扩展通过 Holder 和同步代码在初始化后复用。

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

单例对象还会按实现类保存在 joinInstances 中，因此同一加载器里，映射到同一个实现类的多个名称可以复用实例。

加载器通过反射调用无参构造器。注册仓库所需的配置由业务工厂或 Admin 在之后调用 init 传入。

## 五、哪些设计可以迁移到其他场景

这套设计适合接口稳定、实现需要按名称替换或由独立模块提供的场景，例如策略选择、协议适配和 SDK 插件。迁移时先定义稳定的接口和配置名，再把实现与注册资源一起打包。默认项、排序和实例复用可以按照调用方的实际需求决定。

实例范围取决于状态和资源归属。轮询算法可以复用保存权重状态的实例，ZooKeeper 发现组件则需要按配置创建实例并管理各自的连接。实现 JAR 需要进入加载器可访问的类路径，扩展定义和单例实例按加载器缓存。

## 六、源码与验证入口

- [ExtensionLoader](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/main/java/org/apache/shenyu/spi/ExtensionLoader.java) 负责读取注册文件、校验类型并创建实例。
- [SPI](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/main/java/org/apache/shenyu/spi/SPI.java) 和 [Join](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/main/java/org/apache/shenyu/spi/Join.java) 定义默认扩展、顺序和实例复用规则。
- [负载均衡注册文件](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-loadbalancer/src/main/resources/META-INF/shenyu/org.apache.shenyu.loadbalancer.spi.LoadBalancer) 和 [LoadBalancerFactory](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-loadbalancer/src/main/java/org/apache/shenyu/loadbalancer/factory/LoadBalancerFactory.java) 展示了算法名如何映射到实现。
- [客户端注册工厂](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-client/shenyu-client-core/src/main/java/org/apache/shenyu/client/core/register/ShenyuClientRegisterRepositoryFactory.java) 和 [实例发现处理器](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-admin/src/main/java/org/apache/shenyu/admin/discovery/AbstractDiscoveryProcessor.java) 展示了两条注册发现链路如何取得并初始化扩展。
- [ExtensionLoaderTest](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/src/test/java/org/apache/shenyu/spi/ExtensionLoaderTest.java) 覆盖默认扩展、扩展排序、单例与非单例及无效名称等行为。可以在 ShenYu 源码仓库运行 `./mvnw -pl shenyu-spi -am test`。

## 总结

负载均衡和注册发现共用 ShenYu 的扩展器，组件仍可各自决定实例的配置与初始化时机。设计类似功能时，把扩展名当作调用方和实现方之间的契约，再根据组件状态决定实例缓存的范围。

## 参考资料

- [Java SPI 机制详解 - JavaGuide](https://javaguide.cn/java/basis/spi.html)
- [ServiceLoader (Java SE 17 API)](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/ServiceLoader.html)
- [Apache ShenYu SPI 扩展设计](https://shenyu.apache.org/zh/docs/design/spi-design)
- [Apache Dubbo SPI 扩展设计](https://dubbo.apache.org/en/overview/mannual/java-sdk/reference-manual/architecture/dubbo-spi/)
- [ShenYu SPI 设计实现源码分析](https://shenyu.apache.org/zh/blog/SPI-SourceCode-Analysis-SPI)
- [shenyu-spi 模块依赖](https://github.com/apache/shenyu/blob/0b69b8df886be458e55a9e1794dc8c1cdae85921/shenyu-spi/pom.xml)
