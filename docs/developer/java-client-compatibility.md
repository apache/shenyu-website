---
title: Java client versions and compatibility
description: Choose a Java registration starter, find its source and check which client and Admin versions were tested together.
---

If your application uses `shenyu-spring-boot-starter-client-springmvc:2.7.2`, start in [apache/shenyu at v2.7.2](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-spring-boot-starter/shenyu-spring-boot-starter-client/shenyu-spring-boot-starter-client-springmvc). The registration client runs in your application's JVM. Check its JDK and Spring Boot version separately from the JDKs running Admin and the gateway.

## Choose a starter {#starter}

The [Apache download directory](https://downloads.apache.org/shenyu/) lists 2.7.2 and 2.7.0.3. The [Spring MVC starter versions on Maven Central](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu-spring-boot-starter-client-springmvc/maven-metadata.xml) below all come from `apache/shenyu`. The build versions come from the corresponding [parent POMs](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu/).

| Starter release | JDK | Spring Boot |
| --- | --- | --- |
| [2.7.2](https://repo.maven.apache.org/maven2/org/apache/shenyu/shenyu/2.7.2/shenyu-2.7.2.pom) | 17 | 3.5.16 |
| 2.7.0, 2.7.0.1 through 2.7.0.3, 2.7.1 | 17 | 3.3.1 |
| 2.6.0, 2.6.1 | 8 | 2.7.13, 2.7.17 respectively |
| 2.5.0, 2.5.1 | 8 | 2.6.8 |
| 2.4.0 through 2.4.3 | 8 | 2.2.2.RELEASE |

For Spring MVC with local discovery, add the first dependency. If you use ZooKeeper for instance discovery, add the second one too. The starter brings in the HTTP registration client and the registry API. Each discovery provider has its own implementation JAR.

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

Run `mvn dependency:tree '-Dincludes=org.apache.shenyu:*'` in your application to check the resolved versions. Both dependencies above come from the same release. `${project.version}` in your POM refers to your own application. Keep [HTTP registration](../user-guide/property-config/register-center-access.md) pointed at Admin even when you configure [ZooKeeper discovery](../user-guide/property-config/client-property-config.md#discovery).

## Where to contribute {#contribute}

As of 2026-12-30, the [ownership manifest](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/.github/coordinate-ownership.json) still says `preparation`. Check which source you built before opening a PR.

* **Fixing a released or in-tree client?** Use `apache/shenyu`. At `59c9f0043085` (2.7.3-SNAPSHOT, JDK 17, Boot 3.5.16), it still builds `shenyu-client`, `shenyu-register-client-api`, `shenyu-register-client-http` and [eight business starters](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/.github/client-migration-inventory.json). The 19 client example directories, including HTTP and several SDK providers, use in-tree clients. Check whether the migration needs the same fix.
* **Moving client code?** Coordinate annotation scanning, registration, retry, shutdown, starters and examples in [apache/shenyu-client-java #16](https://github.com/apache/shenyu-client-java/pull/16). The draft at `a37668298ede` targets JDK 17 and Boot 3.3.1, with JDK 21 verification. The `2.7.2-migration-SNAPSHOT` client’s [HTTP example](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/shenyu-examples/shenyu-examples-http/pom.xml#L79-L89) uses the foundation version `2.7.2-SNAPSHOT` for the ZooKeeper provider in its runtime checks. The [default branch at `8b93088973bf`](https://github.com/apache/shenyu-client-java/blob/8b93088973bf9f8f50d614e708bb87f662b707d5/pom.xml) still builds `2.7.0.1-jdk8-SNAPSHOT` for historical JDK 8 / Boot 2.7.18 work.
* **Changing server or shared code?** Admin, gateway, sync, protocol DTOs, shared registration and MCP libraries, registry providers and the request SDK (`shenyu-sdk`) stay in `apache/shenyu`. So do `shenyu-register-client-beat` and `shenyu-spring-boot-starter-client-beat` for gateway heartbeats. Coordinate wire changes in both repositories. See the [ownership boundary](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/java-client-repository-boundary.md) and [contribution guide](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/split-client-contribution.md).

The independent client will version its starters together and consume released main libraries. The manifest selects 2.7.2 for those libraries. Main's server code, tests and retained examples must build without the independent client. [Release the foundations first](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/shenyu-register-center/CLIENT_MIGRATION.md#release-order-and-gates), verify compatibility and assign one publisher per coordinate, then publish the client before removing the in-tree copies.

## Which clients have run against Admin? {#matrix}

The [published matrix](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/java-client-compatibility.md) lists **no supported release pair** for an independently released Java client and Admin. Even when Maven versions match, check which builds ran together.

| Independent client | Admin and gateway | What the checks established |
| --- | --- | --- |
| [Tag `v2.7.0.1-jdk8`](https://github.com/apache/shenyu-client-java/blob/22a3cca759b3592dc4a8c9fb45c144ec79d43146/pom.xml) | 2.7.0.1 (JDK 17) | Unverified. The tag declares `2.7.0.1-jdk8-SNAPSHOT`. The workflow lists JDK 8, 11 and 17. The matrix records no passing run for this tag. |
| `8b93088973bf` | 2.7.0.1 or 2.7.1 (JDK 17) | Both pairs are unverified. [Client-only CI](https://github.com/apache/shenyu-client-java/actions/runs/35421426447) passed on JDK 8, 17, 21, 23 and 25. |
| `8b93088973bf` | `297ac6f84985` (2.7.2-SNAPSHOT) | Unverified as a pair. [Admin v1 fixtures](https://github.com/apache/shenyu/actions/runs/38836735672) passed on JDK 17. The admin-sync group and JDK 21 job failed. |
| `7f3c5724403d` (built on 8, example on 21.0.11) | `7b5e23375d21` (17.0.19) | [Partial local run](https://github.com/apache/shenyu/issues/6366#issuecomment-4766908358). Spring MVC registration, heartbeat and WebSocket sync worked. Discovery required a manual `instanceInfo` patch and the client could not take over shutdown hooks. |
| `a37668298ede` (draft #16) | [`6210d4cbab53`](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/.github/migration-source.json) (2.7.2-SNAPSHOT) | [Source build and runtime checks](https://github.com/apache/shenyu-client-java/actions/runs/38396781853/attempts/2) passed on JDK 17 on 2026-11-11. Both JDK 21 jobs were skipped. The author reported local JDK 21 results. |

### What the source checks covered {#checks}

* **Protocol and login.** [Admin 2.7.2](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/java/org/apache/shenyu/admin/config/RegistrationProtocolInterceptor.java) treats a missing `X-Shenyu-Register-Protocol-Version` or `1` as v1. An empty, repeated or unsupported version returns HTTP 400. The client logs in with [`POST /platform/login`](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-register-center/shenyu-register-protocol/README.md) and sends the returned token on registration requests. Check `X-Shenyu-Register-Capabilities` before relying on a feature. An older Admin may omit the header, leaving support unknown. `X-Shenyu-Client-Version` identifies the client build.
* **Registration and shutdown.** The [JDK 17 runner](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/script/verify-runtime.py) checked `X-Access-Token`, v1, plain `success`, metadata, URI registration and a proxied request. It observed two scheduled `HEARTBEAT` events on `/shenyu-client/register-uri` and an advancing `lastHeartBeatTime` in Admin. On graceful shutdown it checked `/shenyu-client/offline` and upstream removal in Admin and the gateway. It also exercised ZooKeeper updates, gRPC and MCP.
* **Retry.** [Mock HTTP tests](https://github.com/apache/shenyu-client-java/blob/a37668298edef5c501e8b56a0595ed50ef895656/shenyu-register-client-http/src/test/java/org/apache/shenyu/register/client/http/HttpClientRegisterRepositoryTest.java#L395-L465) queued a failed URI registration and cleared it after a successful retry. A failed heartbeat propagated to the caller without entering that queue.

For a new pair, record the exact client release, server images, JDKs and provider. Repeat the [deployment checks](https://github.com/apache/shenyu/blob/59c9f004308568f180111f105460e9a140ddfa23/docs/cross-repo-compatibility-testing.md) with those releases, including upgrade, rollback and an abrupt stop. If Admin lacks a required capability, the pair cannot support that feature.
