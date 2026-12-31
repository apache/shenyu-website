---
sidebar_position: 2
title: 二进制包部署
keywords: ["二进制", "部署"]
description: 二进制包部署
---

本文介绍使用二进制包部署 `Apache ShenYu` 网关。

> 请先完成[部署先决条件](./deployment-before.md)中的准备工作。已有部署请在替换二进制包前按[升级到 2.7.2](./upgrade-2.7.2.md)操作。下文的数据库初始化步骤仅适用于全新安装。

### 启动 Apache ShenYu Admin

* 下载 [apache-shenyu-2.7.2-admin-bin.tar.gz](https://www.apache.org/dyn/closer.lua/shenyu/2.7.2/apache-shenyu-2.7.2-admin-bin.tar.gz)

* 解压缩 `apache-shenyu-2.7.2-admin-bin.tar.gz`。 进入 `bin` 目录。

> 2.5.1版本后，`start.sh` 开始支持通过环境变量 `ADMIN_JVM` 自定义 JVM 启动参数。

* 使用 `h2` 来存储后台数据：

```
> windows: start.bat

> linux: ./start.sh
```

* 使用 `MySQL` 来存储后台数据，需按照 [指引文档](./deployment-before.md#mysql) 初始化数据库，将 [mysql-connector.jar](https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.3.0/mysql-connector-j-8.3.0.jar) 拷贝到 `/${your_work_dir}/ext-lib`， 进入 `/conf` 目录修改 `application-mysql.yaml` 中 `jdbc` 的配置。

* 将 `conf/application.yml` 中的 `spring.profiles.active` 修改成 `mysql`

```
> windows: start.bat

> linux: ./start.sh
```

* 使用 `PostgreSql` 来存储后台数据，需按照 [指引文档](./deployment-before.md#postgresql) 初始化数据库， 进入 `/conf` 目录修改 `application-pg.yaml` 中 `jdbc` 的配置。

* 将 `conf/application.yml` 中的 `spring.profiles.active` 修改成 `pg`

```
> windows: start.bat

> linux: ./start.sh
```

* 使用 `Oracle` 来存储后台数据，需按照 [指引文档](./deployment-before.md#oracle) 初始化数据库， 进入 `/conf` 目录修改 `application-oracle.yaml` 中 `jdbc` 的配置。

* 将 `conf/application.yml` 中的 `spring.profiles.active` 修改成 `oracle`

```
> windows: start.bat

> linux: ./start.sh
```

* 使用 `OpenGauss` 来存储后台数据，需按照 [指引文档](./deployment-before.md#opengauss) 初始化数据库， 进入 `/conf` 目录修改 `application-og.yaml` 中 `jdbc` 的配置。

* 将 `conf/application.yml` 中的 `spring.profiles.active` 修改成 `og`

```
> windows: start.bat

> linux: ./start.sh
```

### 启动 Apache ShenYu Bootstrap

* 下载 [`apache-shenyu-2.7.2-bootstrap-bin.tar.gz`](https://www.apache.org/dyn/closer.lua/shenyu/2.7.2/apache-shenyu-2.7.2-bootstrap-bin.tar.gz)

* 解压缩 `apache-shenyu-2.7.2-bootstrap-bin.tar.gz`。 进入 bin 目录。

> 2.5.1版本后，`start.sh` 开始支持通过环境变量 `BOOT_JVM` 自定义 JVM 启动参数。

```
> windwos : start.bat 

> linux : ./start.sh 
```
