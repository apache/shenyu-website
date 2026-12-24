---
title: Apache ShenYu Nginx 模块
description: 在 OpenResty 中通过注册中心发现 ShenYu 网关实例，动态选择上游节点。
---

## 工作原理

集群中的网关实例可能随时上线或下线。`shenyu-nginx` 模块从注册中心获取可用的 ShenYu 实例，并监听实例列表的变化。请求到达 OpenResty 后，模块从列表中选择一个实例作为上游。

先让 ShenYu Bootstrap 在注册中心注册实例，再根据部署环境选择下列一种配置。

* [etcd](#greeting-etcd)
* [Nacos](#greeting-nacos)
* [ZooKeeper](#greeting-zookeeper)
* [Consul](#greeting-consul)

## 准备环境 {#getting-started}

### 从源码安装 {#build-from-source}

安装 OpenResty 和 LuaRocks 后，拉取源码并构建模块。

```shell
git clone https://github.com/apache/shenyu-nginx
cd shenyu-nginx
luarocks make rockspec/shenyu-nginx-1.0.0-1.rockspec
```

### 配置共享内存和上游

在 `nginx.conf` 的 `http` 块中声明共享内存。下面的示例分配了 10 MB，用于保存实例信息。

```nginx
lua_shared_dict shenyu_storage 10m;
```

以下各节的 `init_worker_by_lua_block` 和 `upstream` 也放在 `http` 块中。前者在工作进程启动时连接注册中心，后者在收到请求时调用 `pick_and_set_peer()` 选择上游。可通过 `balancer_type` 配置一致性哈希（`chash`）或轮询（`roundrobin`）。

## 接入 etcd {#greeting-etcd}

`etcd_base_url` 指定 etcd 地址。模块通过长轮询监听集群内的 ShenYu 实例变化。此示例使用未开启认证的 etcd。参见 [etcd 完整配置](https://github.com/apache/shenyu-nginx/blob/main/example/etcd/nginx.conf)。

```nginx
init_worker_by_lua_block {
    local register = require("shenyu.register.etcd")
    register.init({
        shenyu_storage = ngx.shared.shenyu_storage,
        balancer_type = "chash",
        etcd_base_url = "http://127.0.0.1:2379",
    })
}

upstream shenyu {
    server 0.0.0.1;
    balancer_by_lua_block {
        require("shenyu.register.etcd").pick_and_set_peer()
    }
}
```

## 接入 Nacos {#greeting-nacos}

`nacos_base_url` 指定 Nacos 地址。开启认证时，请将 `username` 和 `password` 替换为实际凭据。参见 [Nacos 完整配置](https://github.com/apache/shenyu-nginx/blob/main/example/nacos/nginx.conf)。

```nginx
init_worker_by_lua_block {
    local register = require("shenyu.register.nacos")
    register.init({
        shenyu_storage = ngx.shared.shenyu_storage,
        balancer_type = "chash",
        nacos_base_url = "http://127.0.0.1:8848",
        username = "your-username",
        password = "your-password",
    })
}

upstream shenyu {
    server 0.0.0.1;
    balancer_by_lua_block {
        require("shenyu.register.nacos").pick_and_set_peer()
    }
}
```

## 接入 ZooKeeper {#greeting-zookeeper}

`servers` 指定 ZooKeeper 集群地址。模块通过 Watch 事件监听节点变化。参见 [ZooKeeper 完整配置](https://github.com/apache/shenyu-nginx/blob/main/example/zookeeper/nginx.conf)。

```nginx
init_worker_by_lua_block {
    local register = require("shenyu.register.zookeeper")
    register.init({
        servers = {"127.0.0.1:2181", "127.0.0.1:2182"},
        shenyu_storage = ngx.shared.shenyu_storage,
        balancer_type = "roundrobin",
    })
}

upstream shenyu {
    server 0.0.0.1;
    balancer_by_lua_block {
        require("shenyu.register.zookeeper").pick_and_set_peer()
    }
}
```

## 接入 Consul {#greeting-consul}

`uri` 指定 Consul 地址。`path` 指定要监听的服务路径。请将示例中的 `demo` 替换为实际服务名。参见 [Consul 完整配置](https://github.com/apache/shenyu-nginx/blob/main/example/consul/nginx.conf)。

```nginx
init_worker_by_lua_block {
    local register = require("shenyu.register.consul")
    register.init({
        uri = "http://127.0.0.1:8500",
        path = "/v1/catalog/service/demo",
        shenyu_storage = ngx.shared.shenyu_storage,
        balancer_type = "chash",
    })
}

upstream shenyu {
    server 0.0.0.1 down;
    balancer_by_lua_block {
        require("shenyu.register.consul").pick_and_set_peer()
    }
}
```

## 加载配置 {#finally}

在需要代理的 `location` 块中设置 `proxy_pass http://shenyu;`。检查配置后，重新加载 OpenResty。

```shell
openresty -t && openresty -s reload
```

## 参与贡献和获取帮助 {#contributor-and-support}

* [配置示例](https://github.com/apache/shenyu-nginx/tree/main/example)
* [贡献指南](https://shenyu.apache.org/zh/community/contributor-guide)
* [开发者邮件列表](mailto:dev@shenyu.apache.org)

## 许可证 {#license}

[Apache License 2.0](https://apache.org/licenses/LICENSE-2.0)
