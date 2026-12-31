---
sidebar_position: 2
title: Binary Packages Deployment
keywords: ["Deployment"] 
description: Binary Packages Deployment
---

This article introduces the deployment of the `Apache ShenYu` gateway using the binary packages.

> Complete the [deployment prerequisites](./deployment-before.md). For an existing installation, follow [Upgrade to 2.7.2](./upgrade-2.7.2.md) before replacing packages. The database initialization steps below are for new installations only.

### Start Apache ShenYu Admin

* download [apache-shenyu-2.7.2-admin-bin.tar.gz](https://www.apache.org/dyn/closer.lua/shenyu/2.7.2/apache-shenyu-2.7.2-admin-bin.tar.gz)

* unzip `apache-shenyu-2.7.2-admin-bin.tar.gz`。 go to the `bin` directory.

> After version 2.5.1, `start.sh` started to support custom JVM startup parameters through the environment variable `ADMIN_JVM`.

* use `h2` to store data:

```
> windows: start.bat

> linux: ./start.sh
```

* use `MySQL` to store data, follow the [guide document](./deployment-before.md#mysql) to initialize the database, copy [mysql-connector.jar](https://repo1.maven.org/maven2/com/mysql/mysql-connector-j/8.3.0/mysql-connector-j-8.3.0.jar) to /$(your_work_dir)/ext-lib, go to the `/conf` directory, and modify the `JDBC` configuration in `application-mysql.yml`.

* Modify `spring.profiles.active` in `conf/application.yml` to `mysql`

```
> windows: start.bat

> linux: ./start.sh
```

* use `PostgreSql` to store data, follow the [guide document](./deployment-before.md#postgresql) to initialize the database, go to the `/conf` directory, and modify the `JDBC` configuration in `application-pg.yml`.

* Modify `spring.profiles.active` in `conf/application.yml` to `pg`

```
> windows: start.bat

> linux: ./start.sh --spring.profiles.active = pg
```

* use `Oracle` to store data, follow the [guide document](./deployment-before.md#oracle) to initialize the database, go to the `/conf` directory, and modify the `JDBC` configuration in `application-oracle.yml`.

* Modify `spring.profiles.active` in `conf/application.yml` to `oracle`

```
> windows: start.bat

> linux: ./start.sh
```

* use `OpenGauss` to store data, follow the [guide document](./deployment-before.md#opengauss) to initialize the database, go to the `/conf` directory, and modify the `JDBC` configuration in `application-og.yml`.

* Modify `spring.profiles.active` in `conf/application.yml` to `og`

```
> windows: start.bat

> linux: ./start.sh
```

### Start Apache ShenYu Bootstrap

* download [apache-shenyu-2.7.2-bootstrap-bin.tar.gz](https://www.apache.org/dyn/closer.lua/shenyu/2.7.2/apache-shenyu-2.7.2-bootstrap-bin.tar.gz)

* unzip `apache-shenyu-2.7.2-bootstrap-bin.tar.gz`。 go to the `bin` directory.

> After version 2.5.1, `start.sh` started to support custom JVM startup parameters through the environment variable `BOOT_JVM`.

```
> windwos : start.bat 

> linux : ./start.sh 
```
