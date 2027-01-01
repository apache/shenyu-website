---
title: Admin属性配置
keywords: ["配置"]
description: Admin属性配置
---

本篇主要讲解如何在 `admin`端配置 `ShenYu` 的相关属性。


<img src="/img/shenyu/config/shenyu_admin_application_config.png" width="80%" height="70%" />


### 属性配置

```yaml
shenyu:
  register:
    registerType: http #http #zookeeper #etcd #nacos #consul
    serverLists: #localhost:2181 #http://localhost:2379 #localhost:8848
    props:
      sessionTimeout: 5000
      connectionTimeout: 2000
      checked: true
      zombieCheckTimes: 5
      scheduledTime: 10
      nacosNameSpace: ShenyuRegisterCenter
  sync:
    websocket:
      enabled: true
      token: ${SHENYU_SYNC_WEBSOCKET_TOKEN}
      messageMaxSize: 10240
      allowOrigins: ws://localhost:9095;ws://localhost:9195;
#      zookeeper:
#        url: localhost:2181
#        sessionTimeout: 5000
#        connectionTimeout: 2000
#      http:
#        enabled: true
#      nacos:
#        url: localhost:8848
#        namespace: 1c10d748-af86-43b9-8265-75f487d20c6c
#        username:
#        password:
#        acm:
#          enabled: false
#          endpoint: acm.aliyun.com
#          namespace:
#          accessKey:
#          secretKey:
#    etcd:
#      url: http://localhost:2379
#    consul:
#      url: http://localhost:8500
  aes:
    secret:
      key: 2095132720951327
      iv: 6075877187097700
  ldap:
    enabled: false
    url: ldap://xxxx:xxx
    bind-dn: cn=xxx,dc=xxx,dc=xxx
    password: xxxx
    base-dn: ou=xxx,dc=xxx,dc=xxx
    object-class: person
    login-field: cn
  jwt:
    secret-key: ${SHENYU_JWT_SECRETKEY}
    expired-seconds: 86400000
  shiro:
    white-list:
      - /
      - /favicon.*
      - /static/**
      - /index**
      - /plugin
      - /platform/**
      - /websocket
      - /configs/**
      - /shenyu-client/**
      - /error
      - /actuator/health
      - /swagger-ui.html
      - /webjars/**
      - /swagger-resources/**
      - /v2/api-docs
      - /csrf
  swagger:
    enable: true
```


### 属性详解

##### shenyu.register 配置

这是客户端接入的相关配置，客户端接入原理请参考：[客户端接入原理](../../design/register-center-design) ，客户端接入配置请参考： [客户端接入配置](register-center-access.md) 。

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|registerType                   |String |  http      | 必填     |使用哪种方式进行服务注册，当前支持 `http`、`zookeeper`、`etcd`、`consul`和`nacos` 。|
|serverLists                |String |  无    |  非必填  |配置中心的地址。使用`http`方式时，不需要填写，其他类型需要填写。集群时，多个地址用 `,` 分开 。|
|props    | | |   | 使用不同注册类型时，属性取值不同。|




- `props`配置

使用不同的注册类型时，属性取值不同。

当注册类型为`http`时，支持的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|checked                   |boolean |  false      | 否     |是否开启检测|
|zombieCheckTimes                |int |  5    |  否  |失败几次后剔除服务|
|scheduledTime    |int | 10 | 否  | 定时检测间隔时间 （秒）|

当注册类型为`zookeeper`时，支持的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|sessionTimeout                   | int |  30000      | 否     |session超时时间（毫秒）|
|connectionTimeout                | int |  3000    |  否  |连接超时时间（毫秒）|

当注册类型为`etcd`时，暂时没有属性配置。

当注册类型为`nacos`时，支持的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|nacosNameSpace            | String |  无      | 是     |命名空间|
|username                | String | 空字符串   |  否  |用户名|
|password                | String |  空字符串    |  否  |密码|
|accessKey                | String |  空字符串    |  否  |accessKey|
|secretKey                | String |  空字符串    |  否  |secretKey|

当注册类型为`consul`时，支持的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|delay            | int |  1      | 否     |对`Metadata`的监控每次轮询的间隔时长，单位为秒，默认`1`秒。|
|wait-time                | int | 55   |  否  |对`Metadata`的监控单次请求的等待时间（长轮询机制），单位为秒，默认`55`秒。|
|metadata-path                | String |  `shenyu/register`    |  否  |`Metadata`路径名称，默认是`shenyu/register`。|



##### shenyu.sync 配置

`Admin`端和网关使用数据同步的相关配置。

使用`websocket`进行数据同步的属性配置如下：


|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|enabled                | boolean |  true    |  否  |是否启用`websocket`进行数据同步|
| token | string | 无 | 是 | 使用 WebSocket 同步时，两端注入相同的专用令牌。参见[同步配置](./use-data-sync.md)。 |
|messageMaxSize | int | 0 | 否 |设置`websocket`缓冲区大小，单位为bytes|
|allowOrigins | String | 空字符串 | 否 |设置允许的 `origins`, 多个参数以`;`分隔|

使用`zookeeper`进行数据同步的属性配置如下：/


|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|url                | String |  无    |  是  |`zookeeper`的连接地址|
|sessionTimeout                | int |  无    |  是  |`session`的超时时间（毫秒）|
|connectionTimeout                | int |  无    |  是  |连接超时时间（毫秒）|


使用`http长轮询`进行数据同步的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|enabled                | boolean |  true    |  否 |是否启用|
|refreshInterval                | int |  5 （分钟）    |  否  |定时从数据库获取数据并加载到内存|
|notifyBatchSize                | int |  100    |  否  |批量通知客户端|


使用`nacos`进行数据同步的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|url                | String |  无    | 是 |`nacos`连接地址|
|namespace                | String |  无    |  是  |命名空间|
|username                | String |  无    |  否  |用户名|
|password                | String |  无    |  否  |密码|
|acm                |    |        |  否  |阿里云ACM服务配置|

- `acm`配置

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|enabled                | boolean |  false    |  否 |是否启用|
|endpoint                | String |  无    |  是  |ACM服务地址|
|namespace                | String |  无    |  否  |namespace|
|accessKey                | String |  无    |  否  |accessKey|
|secretKey                | String |  无    |  否  |secretKey|


使用`etcd`进行数据同步的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|url                | String |  无    | 是 |`etcd`连接地址|



使用`consul`进行数据同步的属性配置如下：

|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|url                | String |  无    | 是 |`consul`连接地址|


##### shenyu.aes.secret 配置

`aes`加密算法的相关配置。


|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|key | String |  `2095132720951327`    |  否  |key|
|iv | String |  无    |  否  |初始向量|


##### shenyu.ldap 配置

`Spring`中`ldap`的相关配置。


|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
|enabled | boolean |  true    |  否  |是否启用|
|url | String |  无    |  是  |`ldap`连接地址|
|bind-dn | String |  无    |  否  | UserDn |
|password | String |  无    |  否  |密码|
|base-dn | String |  无    |  否  | searchBase |
|object-class | String |  `person`    |  否  | filter |
|login-field | String |  `cn`    |  否  | searchBase|
|connectTimeout | int |  3000   |  否  |连接超时时间（毫秒）|
|readTimeout | int |  3000     |  否  |读取操作超时时间（毫秒）|


##### shenyu.jwt 配置

`jwt`的相关配置如下：


|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
| expired-seconds | long |  24 *60* 60 * 1000L    |  否  |过期时间（毫秒）|
| secret-key | string | 无 | 是 | JWT 签名密钥；必须显式设置，所有 Admin 实例使用同一个私有值。旧版公开密钥和默认密钥不可用。 |

###### Admin 登录与签名密钥（2.7.2）

通过密钥管理系统向每台 Admin 注入相同的 `SHENYU_JWT_SECRETKEY`。密钥缺失、为空或沿用被禁用的公开值时，Admin 无法正常启动。先检查注入是否生效，切勿打印密钥。升级或回滚导致签名方式变化时，请重新登录。`expired-seconds` 的单位仍是毫秒。

通过 HTTPS 向 `POST /platform/login` 发送以下 JSON，替换占位符。`clientId` 可省略。GET 仅为兼容旧客户端保留，密码放进 URL 会进入访问日志。

```json
{"userName":"<user>","password":"<password>","clientId":"<client-id>"}
```

[多 Admin 事件凭证](../../deployment/deployment-cluster.md)


##### shenyu.shiro 配置

`shiro`的相关配置如下：


|名称                      | 类型  |  默认值   | 是否必填  | 说明                        |
|:------------------------ |:----- |:-------: |:-------:|:----------------------------|
| white-list | List |  无  |  否  |白名单列表|

##### shenyu.observability（2.7.3-SNAPSHOT） {#observability}

Admin 使用以下可选 URL 模板生成[实例的外部监控链接](../../operations/diagnostics.md#admin-links)。模板为空时，对应链接的状态为 `NOT_CONFIGURED`。请勿将凭据写入 URL。

| 名称 | 类型 | 默认值 | 目标页面 |
| --- | --- | --- | --- |
| `metrics-url-template` | String | 未配置 | 指标看板 |
| `logs-url-template` | String | 未配置 | 日志查询 |
| `trace-url-template` | String | 未配置 | 按实例和时间范围查询调用链 |
