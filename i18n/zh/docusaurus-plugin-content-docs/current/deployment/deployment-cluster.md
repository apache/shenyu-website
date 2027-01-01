---
sidebar_position: 7
title: 集群部署
keywords: ["网关集群", "集群部署"]
description: 集群部署
---

> 在阅读本文档前，你需要先阅读[部署先决条件](./deployment-before.md)文档来完成部署 `shenyu` 前的环境准备工作。

本文是介绍在集群环境中快速部署`ShenYu`网关。

> 在阅读本文档时，你可以先阅读[二进制包部署](./deployment-package.md)。

### 环境准备

* 至少准备两台已经安装了 JDK17+ 的服务器用于部署网关启动器。
* 准备一台已经安装了 mysql、pgsql、h2 和 JDK17+ 的服务器用于部署网关管理端。
* 准备一台服务器用于部署Nginx。

### 多个网关与多台 Admin（2.7.2）

下面的部署只需一台 Admin。通过密钥管理系统向 Admin 注入 [JWT 签名密钥](../user-guide/property-config/admin-property-config.md)，并为它和所有网关配置同一份 [WebSocket 同步令牌](../user-guide/property-config/use-data-sync.md)。增加网关副本无需开启 Admin 集群模式。

仅当多台 Admin 启用集群事件转发时，才在每台 Admin 上额外注入独立且一致的 `SHENYU_CLUSTER_EVENT_SECRET`。将下列配置合并到已有的 `shenyu` 节点。

```yaml
shenyu:
  cluster:
    enabled: true
    event-secret: ${SHENYU_CLUSTER_EVENT_SECRET}
```

通过 HTTPS（已启用 TLS 的节点配置 `shenyu.cluster.schema: https`）或可信的 TLS 服务网格保护事件传输。

#### 验证集群事件转发

只看规则更新成功，无法判断集群事件密钥是否匹配。默认情况下，`ClusterForwardFilter` 会把 `/rule/**` 下的写请求（例如 `POST /rule/batchEnabled`）转发给主节点。主节点在本机生成事件，所以即使两台 Admin 使用不同的事件密钥，规则也能更新成功。

在隔离的测试集群中确认当前主节点。使用有权查看和同步插件的账号登录，将下面两个请求直接发给同一台非主节点。保留默认转发规则，选择一个没有选择器的测试插件。

1. 调用 `GET /namespace-plugin?namespaceId=<namespaceId>&currentPage=1&pageSize=10`。在 `data.dataList` 中找到测试插件，取命名空间与插件关联记录的 `id`。注意与 `pluginId` 区分。
2. 用这个 ID 调用 `PUT /namespace-plugin/syncPluginData?id=<id>`。非主节点在本机生成 `PLUGIN` / `UPDATE` 事件，再通过 `POST /cluster/data-change-event` 将事件发给主节点。Admin 会自动带上 `X-Shenyu-Cluster-Event-Secret` 请求头。
3. 在发送端日志中找到 `outcome=delivered`，再确认主节点访问日志中对应的 POST 返回 HTTP 2xx。即使事件转发失败，最初的 PUT 也可能返回 HTTP 200。

发送端未配置密钥时不会发出请求。接收端未开启集群模式、事件凭证缺失或不匹配时，接收端返回 HTTP 403。检查集群模式、密钥版本和代理转发，切勿记录请求头内容或事件载荷。

### 启动 Apache ShenYu Admin

* 在你的网关管理端服务器下载并解压 [apache-shenyu-2.7.2-admin-bin.tar.gz](https://www.apache.org/dyn/closer.lua/shenyu/2.7.2/apache-shenyu-2.7.2-admin-bin.tar.gz) 。

* 配置你的数据库，进入`/conf`目录，在`application.yaml`文件中修改`spring.profiles.active`节点为`mysql`, `pg` or `h2`。

* 配置你的数据同步方式，进入`/conf`目录，在`application.yaml`文件中修改`shenyu.sync`节点为`websocket`, `http`, `zookeeper`, `etcd`, `consul` 或者 `nacos`。

* 进入`bin`目录，启动ShenYu Admin。

```
> windows: start.bat 

> linux: ./start.sh 
```

### 启动 Apache ShenYu Boostrap

* 在你的网关启动器服务器下载并解压 [apache-shenyu-2.7.2-bootstrap-bin.tar.gz](https://www.apache.org/dyn/closer.lua/shenyu/2.7.2/apache-shenyu-2.7.2-bootstrap-bin.tar.gz) 。

* 配置你的数据同步方式，进入`/conf`目录，在`application.yaml`文件中修改`shenyu.sync`节点为`websocket`, `http`, `zookeeper`, `etcd`, `consul` 或者 `nacos`，这个配置必须与`ShenyYu Admin`的配置保持相同。

* 进入`bin`目录，启动ShenYu Bootstrap。

```
> windwos : start.bat 

> linux : ./start.sh 
```

> 在完成这些操作后，你将成功部署`ShenYu Boostrap`集群。
>
> 假如你`10.1.1.1`和`10.1.1.2`两台服务器在将部署`ShenYu Bootstrap`，并且在`10.1.1.3`部署nginx。

### 启动 Nginx

* 下载并安装nginx。

* 在`nginx.conf`文件中修改`upstream`和`server`节点的配置。

```nginx
upstream shenyu_gateway_cluster {
  ip_hash;
  server 10.1.1.1:9195 max_fails=3 fail_timeout=10s weight=50;
  server 10.1.1.2:9195 max_fails=3 fail_timeout=10s weight=50;
}

server {
  listen 9195;
  location / {
		proxy_pass http://shenyu_gateway_cluster;
		proxy_set_header HOST $host;
		proxy_read_timeout 10s;
		proxy_connect_timeout 10s;
  }
}
```

* 启动 nginx.

```
> windows: ./nginx.exe

> linux: /usr/local/nginx/sbin/nginx 
```

* 验证nginx配置是否生效，在`ShenYu Bootstrap`或者`Nginx`的日志文件中查看请求被分发到那台服务器上。


### Apache Shenyu-nginx模块实现集群

> 该模块提供SDK，用于通过注册中心为OpenResty自动监听Apache Shenyu可用的实例节点。
>在集群模式下，Apache Shenyu支持部署多个Shenyu实例，随时可能有新的实例上线或下线。因此，Apache Shenyu引入了服务发现
> OpenResty 模块来帮助客户端检测可用Shenyu实例。目前Apache Shenyu已经支持Zookeeper、Nacos、Etcd和Consul。Client或LoadBalancer
> 可以通过这些Service注册中心获取可用的Shenyu实例。
1. [Etcd](#greeting-etcd)(支持)
2. [Nacos](#greeting-nacos)(支持)
3. [Zookeeper](#greeting-zookeeper)(支持)
4. Consul(进行中)

#### 入门

* 先决条件
1. Luarocks
2. OpenResty

#### 从源码构建

首先，从GitHub clone源码。

```
git clone https://github.com/apache/shenyu-nginx
```

然后，从源代码构建并安装。

```
cd shenyu-nginx
luarocks make rockspec/shenyu-nginx-main-0.rockspec
```

#### Etcd 开始 {#greeting-etcd}

修改Nginx配置，创建并初始化Shenyu register模块,连接至目标注册中心。该模块将获取在同一个集群中注册到Etcd的
所有Shenyu实例。它与Etcd客户端一样监视(基于长轮询)Shenyu实例列表。
*Etcd示例：*

```
init_worker_by_lua_block {
    local register = require("shenyu.register.etcd")
    register.init({
        balancer_type = "chash",
        etcd_base_url = "http://127.0.0.1:2379",
    })
}
```

1. `balancer_type`指定负载均衡模式。它支持`chash`和`round` `robin`。
2. `etcd_base_url`指定 `Etcd` 服务器。（目前不支持身份验证）。

最后，重启OpenResty。

```
openresty -s reload
```

这就是一个完整的Etcd的使用[示例](https://github.com/apache/shenyu-nginx/blob/main/example/etcd/nginx.conf) 。

#### Nacos 开始 {#greeting-nacos}

修改Nginx配置，创建并初始化Shenyu register模块，连接至目标注册中心。以下是Nacos的示例：

**Nacos示例:**

```
init_worker_by_lua_block {
    local register = require("shenyu.register.nacos")
    register.init({
        shenyu_storage = ngx.shared.shenyu_storage,
        balancer_type = "chash",
        nacos_base_url = "http://127.0.0.1:8848",
        username = "nacos",
        password = "naocs",
    })
}
```

1. `balancer_type`指定负载均衡模式。它支持`chash`和`round` `robin`。
2. `nacos_base_url`指定 `Nacos` 服务器地址。
3. `username`指定登录 `Nacos` 的用户名。（仅在启用 Nacos auth 时才需要）
4. `password`指定登录 `Nacos` 的密码。

修改`upstream`启用动态更新shenyu实例列表。本案例将Shenyu实例列表与注册中心同步。

```
upstream shenyu {
    server 0.0.0.1; -- bad 
    
    balancer_by_lua_block {
        require("shenyu.register.nacos").pick_and_set_peer()
    }
}
```

最后，重启OpenResty。

```
openresty -s reload
```

这就是一个完整的Nacos的使用[example](https://github.com/apache/shenyu-nginx/blob/main/example/nacos/nginx.conf) 。

#### Zookeeper 开始 {#greeting-zookeeper}

修改Nginx配置，创建并初始化Shenyu register模块，连接目标注册中心。
通过 zookeeper watch 事件监听Shenyu实例列表的变化。下面是 zookeeper 配置的示例。

**Zookeeper示例:**

```
init_worker_by_lua_block {
        local register = require("shenyu.register.zookeeper")
        register.init({
           servers = {"127.0.0.1:2181","127.0.0.1:2182"},
           shenyu_storage = ngx.shared.shenyu_storage,
           balancer_type = "roundrobin"
        });
    }
```

1. `servers` zookeeper 集群地址。
2. `balancer_type`指定负载均衡模式。它支持chash和round robin。

修改`upstream`启用动态更新Shenyu实例列表。本案例将Shenyu实例列表与注册中心同步。

```
upstream shenyu {
        server 0.0.0.1;
        balancer_by_lua_block {
            require("shenyu.register.zookeeper").pick_and_set_peer()
        }
    }
```

最后，重启 OpenResty。

```
openresty -s reload
```

这是一个使用 Zookeeper的完整[示例](https://github.com/apache/shenyu-nginx/blob/main/example/zookeeper/nginx.conf) 。
