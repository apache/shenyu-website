---
sidebar_position: 3
title: Docker Deployment
keywords: ["docker", "Deployment"]
description: Docker Deployment
---

This article introduces the use of `docker` to deploy the `Apache ShenYu` gateway.

> Before you read this document, you need to complete some preparations before deploying ShenYu according to the [Deployment Prerequisites document](./deployment-before.md).

### Prepare 2.7.2 images {#prepare-images}

As of November 24, 2026, the public `apache/shenyu-admin:2.7.2` and `apache/shenyu-bootstrap:2.7.2` tags are unavailable. Build the images locally from published binary distributions and the release Dockerfiles before using the commands below. For deployment without an image build, use [binary packages](./deployment-package.md).

```bash
git clone --depth 1 --branch v2.7.2 https://github.com/apache/shenyu.git shenyu-2.7.2
cd shenyu-2.7.2
mkdir -p shenyu-dist/shenyu-admin-dist/target shenyu-dist/shenyu-bootstrap-dist/target
curl -fL https://downloads.apache.org/shenyu/2.7.2/apache-shenyu-2.7.2-admin-bin.tar.gz -o shenyu-dist/shenyu-admin-dist/target/apache-shenyu-2.7.2-admin-bin.tar.gz
curl -fL https://downloads.apache.org/shenyu/2.7.2/apache-shenyu-2.7.2-bootstrap-bin.tar.gz -o shenyu-dist/shenyu-bootstrap-dist/target/apache-shenyu-2.7.2-bootstrap-bin.tar.gz
```

Verify both archives using the signatures and checksums on the [download page](/download), then build:

```bash
docker build --build-arg APP_NAME=apache-shenyu-2.7.2-admin-bin -t apache/shenyu-admin:2.7.2 -f shenyu-dist/shenyu-admin-dist/docker/Dockerfile shenyu-dist/shenyu-admin-dist
docker build --build-arg APP_NAME=apache-shenyu-2.7.2-bootstrap-bin -t apache/shenyu-bootstrap:2.7.2 -f shenyu-dist/shenyu-bootstrap-dist/docker/Dockerfile shenyu-dist/shenyu-bootstrap-dist
```

### Runtime settings for 2.7.2 {#runtime}

Both [2.7.2 images](https://github.com/apache/shenyu/blob/v2.7.2/docs/container-runtime.md) use `amazoncorretto:17.0.21-alpine3.24` and support `linux/amd64` and `linux/arm64`. Check the local image IDs, platform and user before deploying. When pushing to a registry, record the resulting digest so the deployment uses the build you tested.

```sh
docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}} {{.Config.User}}' \
  apache/shenyu-admin:2.7.2 apache/shenyu-bootstrap:2.7.2
```

* Both images run as `10001:10001`. Grant this user read access to configuration, Secrets and optional `ext-lib` JARs, plus search access on their parent directories. Mount these inputs read-only.
* With the default stdout logging and in-memory H2, only `/tmp` needs write access. The example makes `/tmp` private to UID `10001` and allows `exec` so Netty and JNA can load native libraries there. For file logging or file-backed storage, mount a separate volume writable by `10001:10001` at each configured output path. Keep persistent data outside `/tmp`.
* Mount overrides in `conf-ext` next to `conf`. At startup the entrypoint copies the files into `conf` when writable. If `conf` is read-only or the copy fails partway, `conf-ext` comes first on the classpath. Supply a complete replacement for each matching file. The examples use `banner.txt` so you can check the override in `docker logs`.
* A nonempty `ADMIN_JVM` or `BOOT_JVM` replaces the entire default JVM option string. Kubernetes `args` and Compose `command` pass application arguments after the Java main class. The heap sizes below are for a smoke test. See [GC and memory diagnostics](https://github.com/apache/shenyu/blob/v2.7.2/docs/bootstrap-gc-memory.md) and [the JVM tuning task](https://github.com/apache/shenyu/issues/8160) for sizing.

Set `SHENYU_JWT_SECRETKEY` in the shell before running the Admin commands. Generate a private value, for example with `openssl rand -base64 48`, and use the same value across Admin instances. See [deployment prerequisites](./deployment-before.md#admin-signing-key). Existing installations must first follow the [upgrade guide](./upgrade-2.7.2.md).

Both services need the same `SHENYU_SYNC_WEBSOCKET_TOKEN` for WebSocket sync. Generate it separately from the signing key. For a fresh local test, run these commands in the same shell.

```sh
export SHENYU_JWT_SECRETKEY="$(openssl rand -base64 48)"
export SHENYU_SYNC_WEBSOCKET_TOKEN="$(openssl rand -base64 48)"
```

### Create Docker Network

```
docker network create shenyu
mkdir -p overrides
printf 'runtime-check\n' > overrides/banner.txt
```

### Start Apache ShenYu Admin

Choose one database. To try in-memory H2, start Admin with a read-only root.

```sh
docker run -d --name shenyu-admin --network shenyu -p 9095:9095 \
  --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges \
  --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=128m,mode=0700,uid=10001,gid=10001 \
  -v "$PWD/overrides:/opt/shenyu-admin/conf-ext:ro" \
  -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN -e ADMIN_JVM='-Xms256m -Xmx768m' \
  apache/shenyu-admin:2.7.2
```

For MySQL, PostgreSQL, Oracle or openGauss, set `your_work_dir` to an absolute path on the host. Copy the [JDBC driver](./deployment-before.md) JAR for your database into `${your_work_dir}/ext-lib`. Both command variants mount this directory read-only.

Set `your_ip_port` to the database host and port reachable from the Admin container. For a database on the same `shenyu` network, use its container name and internal port, such as `oracle:1521` or `opengauss:5432`. `localhost` points to the Admin container itself. If you mount `application-*.yml`, use the same host and port in `spring.datasource.url`.

* use `MySQL` to store data, follow the [guide document](./deployment-before.md#mysql) to initialize the database, copy [mysql-connector.jar](https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.3.0/mysql-connector-j-8.3.0.jar) to `${your_work_dir}/ext-lib`:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=mysql" -e "spring.datasource.url=jdbc:mysql://${your_ip_port}/shenyu?useUnicode=true&characterEncoding=utf-8&useSSL=false&serverTimezone=Asia/Shanghai&zeroDateTimeBehavior=convertToNull" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

another way is to put the `application.yml`,`application-mysql.yml` configuration in  $\{your_work_dir}/conf from [Configure address](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/) , modify the configuration `spring.profiles.active = mysql` in `application.yml`, and then execute the following statement:

```          
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

* use `PostgreSql` to store data, follow the [guide document](./deployment-before.md#postgresql) to initialize the database, execute the following statement:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=pg" -e "spring.datasource.url=jdbc:postgresql://${your_ip_port}/shenyu?useUnicode=true&characterEncoding=utf-8&useSSL=false" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

another way is to put the `application.yml`,`application-pg.yml` configuration in $\{your_work_dir}/conf, modify the configuration `spring.profiles.active = pg` in `application.yml`,and then execute the following statement:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

* use `Oracle` to store data, follow the [guide document](./deployment-before.md#oracle) to initialize the database, execute the following statement:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=oracle" -e "spring.datasource.url=jdbc:oracle:thin:@${your_ip_port}/shenyu" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

another way is to put the `application.yml`,`application-oracle.yml` configuration in $\{your_work_dir}/conf, modify the configuration `spring.profiles.active = oracle` in `application.yml`, and then execute the following statement:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

* use `OpenGauss` to store data, follow the [guide document](./deployment-before.md#opengauss) to initialize the database, execute the following statement:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=og" -e "spring.datasource.url=jdbc:opengauss://${your_ip_port}/shenyu" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

another way is to put the `application.yml`,`application-og.yml` configuration in $\{your_work_dir}/conf, modify the configuration `spring.profiles.active = og` in `application.yml`, and then execute the following statement:

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

### Start Apache ShenYu Bootstrap

Start Bootstrap once Admin is healthy. `SHENYU_SYNC_WEBSOCKET_URLS` points to Admin on the Docker network. To customize Bootstrap, add the [configuration files](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-bootstrap/src/main/resources) to a separate override directory and change the source of its bind mount.

```sh
docker run -d --name shenyu-bootstrap --network shenyu -p 9195:9195 \
  --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges \
  --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=128m,mode=0700,uid=10001,gid=10001 \
  -v "$PWD/overrides:/opt/shenyu-bootstrap/conf-ext:ro" \
  -e SHENYU_SYNC_WEBSOCKET_TOKEN \
  -e SHENYU_SYNC_WEBSOCKET_URLS=ws://shenyu-admin:9095/websocket \
  -e SHENYU_SYNC_WEBSOCKET_INITIALSYNCREADINESS=true \
  -e BOOT_JVM='-Xms256m -Xmx768m' \
  -e MANAGEMENT_ENDPOINT_HEALTH_PROBES_ENABLED=true \
  apache/shenyu-bootstrap:2.7.2
```

### Check health and stop the containers

Both Docker health checks use `/actuator/health`, which can report `UP` before Bootstrap receives its initial configuration over WebSocket. Check `/actuator/health/readiness` separately before sending traffic to Bootstrap. Look for `runtime-check` in the logs and `UP` in the probe responses.

```sh
docker logs shenyu-admin 2>&1 | grep runtime-check
docker logs shenyu-bootstrap 2>&1 | grep runtime-check
docker exec shenyu-admin wget -qO- http://127.0.0.1:9095/actuator/health
docker exec shenyu-bootstrap wget -qO- http://127.0.0.1:9195/actuator/health/readiness
docker exec shenyu-bootstrap wget -qO- http://127.0.0.1:9195/actuator/health/liveness
```

The POSIX `sh` entrypoint uses `exec` so Java runs as PID 1 and receives `SIGTERM` directly. When stopping the services, give the shutdown hooks at least 30 seconds for Bootstrap and 60 seconds for Admin.

```sh
docker stop -t 30 shenyu-bootstrap
docker stop -t 60 shenyu-admin
```

### Migration checklist

* Bootstrap moved from CentOS (glibc) to Alpine (musl). Test JNI plugins on each target architecture and rebuild glibc-only native libraries for musl.
* Both images lack Bash. Keep the image entrypoint, use POSIX `sh` for scripts and reserve the Bash launchers in the binary packages for hosts with Bash.
* Replace Bootstrap scripts that call `curl` with `wget` equivalents. Both images include `wget`, and Admin also includes `curl`.
* Check bind mount permissions for `10001:10001` and provide writable `/tmp` before enabling a read-only root.
