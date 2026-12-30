---
sidebar_position: 3
title: Docker部署
keywords: ["Docker", "部署"]
description: docker部署
---

本文介绍使用 `docker` 来部署 `Apache ShenYu` 网关。

> 在阅读本文档前，你需要先阅读[部署先决条件](./deployment-before.md)文档来完成部署 `shenyu` 前的环境准备工作。

### 准备 2.7.2 镜像 {#prepare-images}

截至 2026 年 11 月 24 日，公开仓库尚未提供 `apache/shenyu-admin:2.7.2` 和 `apache/shenyu-bootstrap:2.7.2` 标签。执行下方命令前，请使用已发布的二进制包和发行版 Dockerfile 在本地构建镜像。不构建镜像时，可使用[二进制包部署](./deployment-package.md)。

```bash
git clone --depth 1 --branch v2.7.2 https://github.com/apache/shenyu.git shenyu-2.7.2
cd shenyu-2.7.2
mkdir -p shenyu-dist/shenyu-admin-dist/target shenyu-dist/shenyu-bootstrap-dist/target
curl -fL https://downloads.apache.org/shenyu/2.7.2/apache-shenyu-2.7.2-admin-bin.tar.gz -o shenyu-dist/shenyu-admin-dist/target/apache-shenyu-2.7.2-admin-bin.tar.gz
curl -fL https://downloads.apache.org/shenyu/2.7.2/apache-shenyu-2.7.2-bootstrap-bin.tar.gz -o shenyu-dist/shenyu-bootstrap-dist/target/apache-shenyu-2.7.2-bootstrap-bin.tar.gz
```

按照[下载页面](/download)的说明验证两个包的签名和校验和，然后构建镜像：

```bash
docker build --build-arg APP_NAME=apache-shenyu-2.7.2-admin-bin -t apache/shenyu-admin:2.7.2 -f shenyu-dist/shenyu-admin-dist/docker/Dockerfile shenyu-dist/shenyu-admin-dist
docker build --build-arg APP_NAME=apache-shenyu-2.7.2-bootstrap-bin -t apache/shenyu-bootstrap:2.7.2 -f shenyu-dist/shenyu-bootstrap-dist/docker/Dockerfile shenyu-dist/shenyu-bootstrap-dist
```

### 2.7.2 运行环境 {#runtime}

[2.7.2 的两个镜像](https://github.com/apache/shenyu/blob/v2.7.2/docs/container-runtime.md)都基于 `amazoncorretto:17.0.21-alpine3.24`，支持 `linux/amd64` 和 `linux/arm64`。部署前先确认本地镜像 ID、平台和运行用户。推送到镜像仓库后，记录并使用对应的摘要部署已验证的镜像。

```sh
docker image inspect --format '{{.Id}} {{.Os}}/{{.Architecture}} {{.Config.User}}' \
  apache/shenyu-admin:2.7.2 apache/shenyu-bootstrap:2.7.2
```

* 两个镜像都使用 `10001:10001` 运行。配置、Secret 和可选的 `ext-lib` 下的 JAR 文件应只读挂载，确保该用户可以读取文件并进入各级父目录。
* 默认日志写到标准输出。使用内存 H2 时，只有 `/tmp` 需要可写。示例中的 `/tmp` 仅允许 UID `10001` 访问，启用 `exec` 便于 Netty 和 JNA 加载本地库。启用文件日志或文件存储时，在相应的输出路径单独挂载允许 `10001:10001` 写入的卷。需持久化的数据应放在 `/tmp` 以外。
* 将覆盖文件挂载到 `conf` 同级的 `conf-ext` 目录。启动时，入口脚本会把文件复制到可写的 `conf` 中。如果 `conf` 只读或复制未完全成功，脚本会把 `conf-ext` 放到类路径中 `conf` 的前面。同名文件会被整体替换。下方示例使用 `banner.txt`，便于在 `docker logs` 中确认覆盖是否生效。
* 非空的 `ADMIN_JVM` 或 `BOOT_JVM` 会替换整组默认 JVM 参数。Kubernetes 的 `args` 和 Compose 的 `command` 会作为应用参数传给 Java 主类。下方的堆大小仅用于启动验证。容量规划和调优请参阅 [GC 与内存诊断](https://github.com/apache/shenyu/blob/v2.7.2/docs/bootstrap-gc-memory-zh.md)和 [JVM 调优任务](https://github.com/apache/shenyu/issues/8160)。

运行 Admin 命令前，在当前 shell 中设置 `SHENYU_JWT_SECRETKEY`。可使用 `openssl rand -base64 48` 生成私有密钥，并在所有 Admin 实例间使用同一个值。详见[部署先决条件](./deployment-before.md#admin-signing-key)。已有部署需先完成[升级指南](./upgrade-2.7.2.md)中的迁移。

两个服务需使用同一个 `SHENYU_SYNC_WEBSOCKET_TOKEN` 进行 WebSocket 同步。为它单独生成一个值。首次本地测试时，在同一个 shell 中运行以下命令。

```sh
export SHENYU_JWT_SECRETKEY="$(openssl rand -base64 48)"
export SHENYU_SYNC_WEBSOCKET_TOKEN="$(openssl rand -base64 48)"
```

### 创建 Docker Network

```
docker network create shenyu
mkdir -p overrides
printf 'runtime-check\n' > overrides/banner.txt
```

### 启动 Apache ShenYu Admin

请选择一种数据库。以下示例使用内存 H2，以只读根文件系统启动 Admin。

```sh
docker run -d --name shenyu-admin --network shenyu -p 9095:9095 \
  --user 10001:10001 --cap-drop ALL --security-opt no-new-privileges \
  --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=128m,mode=0700,uid=10001,gid=10001 \
  -v "$PWD/overrides:/opt/shenyu-admin/conf-ext:ro" \
  -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN -e ADMIN_JVM='-Xms256m -Xmx768m' \
  apache/shenyu-admin:2.7.2
```

使用 MySQL、PostgreSQL、Oracle 或 openGauss 时，将 `your_work_dir` 设为宿主机上的绝对路径，把对应数据库的 [JDBC 驱动](./deployment-before.md) JAR 文件放入 `${your_work_dir}/ext-lib`。两种启动方式都会只读挂载该目录。

将 `your_ip_port` 设为 Admin 容器可访问的数据库主机名和端口。如果数据库容器也接入了 `shenyu` 网络，可使用其容器名和内部端口，例如 `oracle:1521` 或 `opengauss:5432`。`localhost` 指向 Admin 容器自身。如果挂载 `application-*.yml`，请在 `spring.datasource.url` 中使用相同的主机名和端口。

* 使用 `MySQL` 来存储后台数据, 按照 [指引文档](./deployment-before.md#mysql) 初始化数据库, 将 [mysql-connector.jar](https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.3.0/mysql-connector-j-8.3.0.jar) 拷贝到 `${your_work_dir}/ext-lib`：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=mysql" -e "spring.datasource.url=jdbc:mysql://${your_ip_port}/shenyu?useUnicode=true&characterEncoding=utf-8&useSSL=false&serverTimezone=Asia/Shanghai&zeroDateTimeBehavior=convertToNull" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

另外一种方式, 从 [配置文件地址](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/) 中把 `application.yml`、`application-mysql.yml`配置放到`${your_work_dir}/conf` ， 调整`application.yml`中的配置`spring.profiles.active = mysql`，然后执行以下语句：

```          
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

* 使用 `PostgreSql` 来存储后台数据, 按照 [指引文档](./deployment-before.md#postgresql) 初始化数据库, 执行以下语句：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=pg" -e "spring.datasource.url=jdbc:postgresql://${your_ip_port}/shenyu?useUnicode=true&characterEncoding=utf-8&useSSL=false" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

另外一种方式, 从 [配置文件地址](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/) 中把 `application.yml`、`application-pg.yml`配置放到`${your_work_dir}/conf`， 调整`application.yml`中的配置`spring.profiles.active = pg`，然后执行以下语句：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

* 使用 `Oracle` 来存储后台数据, 按照 [指引文档](./deployment-before.md#oracle) 初始化数据库, 执行以下语句：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=oracle" -e "spring.datasource.url=jdbc:oracle:thin:@${your_ip_port}/shenyu" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

另外一种方式, 从 [配置文件地址](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/) 中把 `application.yml`、`application-oracle.yml` 配置放到`${your_work_dir}/conf`， 调整`application.yml`中的配置`spring.profiles.active = oracle`，然后执行以下语句：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

* 使用 `OpenGauss` 来存储后台数据, 按照 [指引文档](./deployment-before.md#opengauss) 初始化数据库, 执行以下语句：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -e "SPRING_PROFILES_ACTIVE=og" -e "spring.datasource.url=jdbc:opengauss://${your_ip_port}/shenyu" -e "spring.datasource.username=${your_username}" -e "spring.datasource.password=${your_password}" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

另外一种方式, 从 [配置文件地址](https://github.com/apache/shenyu/blob/v2.7.2/shenyu-admin/src/main/resources/) 中把 `application.yml`、`application-og.yml` 配置放到`${your_work_dir}/conf`， 调整`application.yml`中的配置`spring.profiles.active = og`，然后执行以下语句：

```
docker run -e SHENYU_JWT_SECRETKEY -e SHENYU_SYNC_WEBSOCKET_TOKEN --name shenyu-admin -v "${your_work_dir}/conf:/opt/shenyu-admin/conf-ext:ro" -v "${your_work_dir}/ext-lib:/opt/shenyu-admin/ext-lib:ro" -d -p 9095:9095 --net shenyu apache/shenyu-admin:2.7.2
```

### 启动Apache ShenYu Bootstrap

Admin 健康检查通过后再启动 Bootstrap。`SHENYU_SYNC_WEBSOCKET_URLS` 指向 Docker 网络内的 Admin。如需定制 Bootstrap，请将[配置文件](https://github.com/apache/shenyu/tree/v2.7.2/shenyu-bootstrap/src/main/resources)放在单独的覆盖目录中，并修改下方挂载的源路径。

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

### 检查健康状态和停止容器

两个镜像的 Docker 健康检查都使用 `/actuator/health`。在 Bootstrap 通过 WebSocket 收到首批配置前，该端点就可能返回 `UP`。向 Bootstrap 发送流量前，请单独检查 `/actuator/health/readiness`。确认日志中出现 `runtime-check`，且探针返回 `UP`。

```sh
docker logs shenyu-admin 2>&1 | grep runtime-check
docker logs shenyu-bootstrap 2>&1 | grep runtime-check
docker exec shenyu-admin wget -qO- http://127.0.0.1:9095/actuator/health
docker exec shenyu-bootstrap wget -qO- http://127.0.0.1:9195/actuator/health/readiness
docker exec shenyu-bootstrap wget -qO- http://127.0.0.1:9195/actuator/health/liveness
```

POSIX `sh` 入口脚本通过 `exec` 让 Java 成为 PID 1，直接接收 `SIGTERM`。停止服务时，为 Bootstrap 的关闭钩子至少预留 30 秒，为 Admin 至少预留 60 秒。

```sh
docker stop -t 30 shenyu-bootstrap
docker stop -t 60 shenyu-admin
```

### 迁移检查清单

* Bootstrap 从 CentOS（glibc）迁移到了 Alpine（musl）。在各目标架构上验证 JNI 插件，并为 musl 重新编译仅支持 glibc 的本地库。
* 两个镜像均未安装 Bash。保留镜像入口，脚本使用 POSIX `sh`，二进制包中的 Bash 启动脚本仅适用于装有 Bash 的主机。
* 将 Bootstrap 脚本中的 `curl` 命令改为对应的 `wget` 命令。两个镜像都有 `wget`，Admin 还保留了 `curl`。
* 启用只读根文件系统前，检查挂载目录对 `10001:10001` 的权限，并为 `/tmp` 提供可写卷。
