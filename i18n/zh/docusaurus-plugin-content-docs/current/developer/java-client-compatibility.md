---
title: Java 客户端版本与兼容性
description: 选择 Java 注册客户端的 starter，找到对应源码，查看哪些客户端与 Admin 版本做过联调。
---

如果项目里用的是 `shenyu-spring-boot-starter-client-springmvc:2.7.2`，可以直接从 [apache/shenyu 的 v2.7.2 源码](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-spring-boot-starter/shenyu-spring-boot-starter-client/shenyu-spring-boot-starter-client-springmvc)看起。注册客户端跑在业务应用的 JVM 里。选版本时，先看应用的 JDK 和 Spring Boot 版本，再分别核对 Admin 和网关的 JDK。

## 怎么选 starter {#starter}

[Apache 下载目录](https://downloads.apache.org/shenyu/)列出了 2.7.2 和 2.7.0.3。下表中的 [Spring MVC starter](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu-spring-boot-starter-client-springmvc/maven-metadata.xml) 都由 `apache/shenyu` 发布到 Maven Central。构建版本取自各版本的[父 POM](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu/)。

| starter 发布版本 | JDK | Spring Boot |
| --- | --- | --- |
| [2.7.2](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu/2.7.2/shenyu-2.7.2.pom) | 17 | 3.5.16 |
| 2.7.0、2.7.0.1 至 2.7.0.3、2.7.1 | 17 | 3.3.1 |
| 2.6.0、2.6.1 | 8 | 分别为 2.7.13、2.7.17 |
| 2.5.0、2.5.1 | 8 | 2.6.8 |
| 2.4.0 至 2.4.3 | 8 | 2.2.2.RELEASE |

Spring MVC 应用使用本地发现时，只需引入第一项依赖。用 ZooKeeper 发现实例时，再加上第二项。starter 会引入 HTTP 注册客户端和注册中心 API，各个服务发现实现需要单独引入。

```xml
<dependency>
  <groupId>org.apache.shenyu</groupId>
  <artifactId>shenyu-spring-boot-starter-client-springmvc</artifactId>
  <version>2.7.2</version>
</dependency>
<dependency>
  <groupId>org.apache.shenyu</groupId>
  <artifactId>shenyu-registry-zookeeper</artifactId>
  <version>2.7.2</version>
</dependency>
```

在应用目录运行 `mvn dependency:tree '-Dincludes=org.apache.shenyu:*'`，看看实际引入了哪些版本。这里两项依赖都来自同一次发布。业务项目 POM 中的 `${project.version}` 指的是应用自身的版本。即使用了 [ZooKeeper 服务发现](../user-guide/property-config/client-property-config.md#discovery)，[HTTP 注册](../user-guide/property-config/register-center-access.md)仍然要填 Admin 的地址。

## 改代码该去哪个仓库 {#contribute}

截至 2026-12-30，[制品归属清单](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/.github/coordinate-ownership.json)中的交接状态仍是 `preparation`。发 PR 前，先确认你用的是哪份源码。

* **修复已发布或主仓里的客户端？** 去 `apache/shenyu`。主仓 `59c9f0043085`（2.7.3-SNAPSHOT，JDK 17，Boot 3.5.16）仍在构建 `shenyu-client`、`shenyu-register-client-api`、`shenyu-register-client-http` 和[八个业务 starter](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/.github/client-migration-inventory.json)。迁移清单里的 19 个示例目录仍使用主仓客户端，其中包括 HTTP 示例和部分 SDK 的服务提供方示例。修复时也要看看迁移分支是否有同样的问题。
* **参与客户端迁移？** 注解扫描、注册、重试、停机处理、starter 和示例的迁移请跟进 [apache/shenyu-client-java #16](https://github.com/apache/shenyu-client-java/pull/16)。草稿 `a37668298ede` 以 JDK 17 和 Boot 3.3.1 为基线，另做 JDK 21 验证。候选客户端 `2.7.2-migration-SNAPSHOT` 的 [HTTP 示例](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/shenyu-examples/shenyu-examples-http/pom.xml#L79-L89)在联调时用基础库版本 `2.7.2-SNAPSHOT` 引入 ZooKeeper 实现。[默认分支 `8b93088973bf`](https://github.com/apache/shenyu-client-java/blob/8b93088973bf9f8f50d614e708bb87f662b707d5/pom.xml) 仍在构建 `2.7.0.1-jdk8-SNAPSHOT`，供维护 JDK 8 / Boot 2.7.18 历史版本时使用。
* **修改服务端或共享代码？** Admin、网关、数据同步、协议 DTO、共享注册库和 MCP 库、注册中心实现、请求 SDK（`shenyu-sdk`）都留在 `apache/shenyu`。负责网关心跳的 `shenyu-register-client-beat` 和 `shenyu-spring-boot-starter-client-beat` 也留在主仓。改动通信协议时，需要两边一起评审。详见[职责边界](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/java-client-repository-boundary.md)和[贡献指南](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/split-client-contribution.md)。

独立客户端和它的 starter 将使用同一套版本号，依赖主仓已发布的基础库。清单选定的基础库版本为 2.7.2。主仓的服务端、测试和保留的示例都要能在没有独立客户端依赖的情况下构建。按[发布顺序](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/shenyu-register-center/CLIENT_MIGRATION.md#release-order-and-gates)，先发布基础库，通过兼容性验证并为每个 Maven 坐标确定唯一发布方，再发布独立客户端，最后移除主仓中对应的源码。

## 哪些客户端和 Admin 做过联调 {#matrix}

[主仓兼容性矩阵](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/java-client-compatibility.md)里，**还没有正式支持的独立客户端与 Admin 发布版组合**。即使 Maven 版本号相同，也要看测试实际用了哪两份构建产物。

| 独立客户端 | Admin 和网关 | 验证结果 |
| --- | --- | --- |
| [标签 `v2.7.0.1-jdk8`](https://github.com/apache/shenyu-client-java/blob/22a3cca759b3592dc4a8c9fb45c144ec79d43146/pom.xml) | 2.7.0.1（JDK 17） | 组合未验证。标签中的版本是 `2.7.0.1-jdk8-SNAPSHOT`。工作流配置了 JDK 8、11 和 17，矩阵里没有该标签的通过记录。 |
| `8b93088973bf` | 2.7.0.1 或 2.7.1（JDK 17） | 两个组合都未验证。[客户端自身的 CI](https://github.com/apache/shenyu-client-java/actions/runs/35421426447) 在 JDK 8、17、21、23、25 上通过。 |
| `8b93088973bf` | `297ac6f84985`（2.7.2-SNAPSHOT） | 组合未验证。[Admin 的 v1 请求样例测试](https://github.com/apache/shenyu/actions/runs/38836735672)在 JDK 17 上通过，admin-sync 测试组和 JDK 21 任务失败。 |
| `7f3c5724403d`（用 8 构建，示例运行在 21.0.11） | `7b5e23375d21`（17.0.19） | [本地联调部分通过](https://github.com/apache/shenyu/issues/6366#issuecomment-4766908358)。Spring MVC 注册、心跳和 WebSocket 同步正常。手动补上 `instanceInfo` 后服务发现才成功，客户端未能接管停机钩子。 |
| `a37668298ede`（草稿 #16） | [`6210d4cbab53`](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/.github/migration-source.json)（2.7.2-SNAPSHOT） | 2026-11-11 的[源码构建和联调](https://github.com/apache/shenyu-client-java/actions/runs/38396781853/attempts/2)在 JDK 17 上通过。两项 JDK 21 任务均跳过，作者另行报告了本地 JDK 21 结果。 |

### 源码测试覆盖了什么 {#checks}

* **协议和登录。** [Admin 2.7.2](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/java/org/apache/shenyu/admin/config/RegistrationProtocolInterceptor.java) 在请求省略 `X-Shenyu-Register-Protocol-Version` 或值为 `1` 时按 v1 处理。空值、重复的版本头或不支持的版本会返回 HTTP 400。客户端通过 [`POST /platform/login`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-register-center/shenyu-register-protocol/README.md) 登录，注册时带上返回的令牌。使用某项能力前先看 `X-Shenyu-Register-Capabilities`。旧版 Admin 可能省略这个响应头，此时需要单独验证。`X-Shenyu-Client-Version` 标识客户端版本。
* **注册和停机。** [JDK 17 联调脚本](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/script/verify-runtime.py)检查了 `X-Access-Token`、v1、纯文本 `success`、元数据和 URI 注册以及网关转发。脚本在 `/shenyu-client/register-uri` 上观察到两次定时 `HEARTBEAT`，并确认 Admin 的 `lastHeartBeatTime` 更新。应用正常停机时，脚本检查了 `/shenyu-client/offline` 请求以及 Admin 和网关中的上游移除情况，还验证了 ZooKeeper 更新、gRPC 和 MCP。
* **重试。** [模拟 HTTP 测试](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/shenyu-register-client-http/src/test/java/org/apache/shenyu/register/client/http/HttpClientRegisterRepositoryTest.java#L395-L465)验证了 URI 注册失败后进入重试队列，重试成功后清除对应记录。心跳失败会向调用方抛出异常，跳过注册重试队列。

验证新组合时，记下客户端发布版本、服务端镜像、各自的 JDK 和服务发现实现。用这些发布版重跑[部署测试](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/cross-repo-compatibility-testing.md)，包括升级、回滚和异常退出。如果 Admin 缺少某项功能必需的能力，该组合就无法使用这项功能。
