---
title: 可信身份与工具授权
sidebar_label: 工具授权
sidebar_position: 2
description: 为智能体网关选择身份来源，验证服务可以查看和调用哪些工具。
---

本文基于 [2.7.3-SNAPSHOT 开发版源码](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23)。可以使用[快速入门中的本地 ping 工具](./quick-start)验证下面的配置。

## 选择一个身份来源

智能体网关使用已经通过认证的身份。内置适配器默认全部关闭。可以启用其中一个，或提供一个自定义 `AgentMcpSecurityResolver` Bean，通过可信服务验证调用方。注册多个解析器会导致启动失败，即使其中一个标有 `@Primary`。请求通过传输层检查后，若缺少可信身份，网关返回 HTTP 401。

客户端提供的租户请求头、转发的声明、`_meta` 和工具参数都不能授予权限。智能体网关不提供 OAuth 授权服务器。应用负责认证和凭据的生命周期管理。

### 绑定 keyAuth 规则

[快速入门](./quick-start)配置了 `shenyu.plugins.agent.gateway.security.key-auth`。每项绑定都使用认证通过的 `keyAuth` 规则的 `(namespace-id, selector-id, rule-id)` 精确定位服务身份。命名空间标识 ShenYu 配置，`tenant` 标识服务所属的业务租户。密钥只需在 keyAuth 规则中设置。不同身份应使用独立的规则和凭据。

在 `bindings` 中用原有的三个 ID 替换成以下配置，然后重启网关。

```yaml
- namespace-id: "<namespace-id>"
  selector-id: "<key-auth-selector-id>"
  rule-id: "<key-auth-rule-id>"
  tenant: demo
  subject: probe
  tool-grants: [ping]
  tool-denials: [ping]
```

此时 `tools/list` 返回空列表，通过 `tools/call` 调用 `ping` 返回 403。删除拒绝项并重启即可恢复访问。同一规则轮换密钥后仍对应原身份。重建规则导致 ID 改变时，需要重新绑定。已通过认证的规则缺少绑定，或请求中同时存在应用主体，都会导致身份解析失败。

### 使用应用已认证的主体

如果已经完成快速入门，请先停用 `/demo/tools` 对应的示例 `keyAuth` 规则，再切换到应用身份。否则 `keyAuth` 可能提前拒绝请求，或让同一请求携带两个身份。

用以下配置替换 key-auth 适配器，在应用中引入对应的 Spring Security 依赖，让请求经过应用的 `SecurityWebFilterChain`。

```yaml
shenyu:
  plugins:
    agent:
      gateway:
        enabled: true
        security:
          principal:
            enabled: true
            source: jwt
            issuer: https://identity.example.com
            audience: demo-tools
            scope-mappings:
              - scope: probe:read
                tool-grants: [ping]
```

例如，名称为 `probe` 的已认证 `JwtAuthenticationToken` 携带以下经过验证的属性时，可通过上述映射获得 `ping` 权限。

```json
{
  "iss": "https://identity.example.com",
  "aud": ["demo-tools"],
  "sub": "probe",
  "tenant_id": "demo",
  "scope": "probe:read"
}
```

| `security.principal.source` | 已认证主体 | 应用配置 |
| --- | --- | --- |
| `jwt` | `JwtAuthenticationToken` | 引入 Resource Server 和 JOSE，校验签名、算法、签发者、受众和有效期，并管理密钥轮换。 |
| `opaque-token` | `BearerTokenAuthentication` | 引入 Resource Server 和可信的令牌内省组件，通过 TLS 检查令牌是否有效、过期或被撤销。 |
| `oauth2-login` | `OAuth2AuthenticationToken` | 引入 OAuth2 Client，用 `registration-id` 替代签发者和受众配置。验证登录状态及用户信息，保护会话，POST 时发送应用的 CSRF 令牌。 |

前两种来源要求 `iss` 是与配置的签发者相同的字符串，`aud` 是包含所配置受众的字符串集合。`sub` 必须等于主体名称。只有当整个部署对缺少 `tenant_id` 有明确约定时，才设置 `default-tenant`。租户字段值无效时始终拒绝。作用域只有经过显式映射才会产生工具权限，也可通过 `tool_grants` 和 `tool_denies` 数组直接添加授权和拒绝项。

较早的 `security.jwt` 是独立的 JWT 专用适配器，`aud` 也可以是单个字符串。它需要 `issuer`、`audience` 和租户策略（`tenant-claim-required: true`，或设为 `false` 并提供 `default-tenant`）。使用时只启用这一个适配器。`source` 和 `scope-mappings` 属于 `security.principal`。

## 验证实际权限

`tools/list` 和 `tools/call` 均使用 `(可信授权集合 − 拒绝集合) ∩ Rule.allowedTools`。即使其他映射授予了同一工具，拒绝项仍优先。工具名精确匹配且区分大小写，远程工具名须包含 `server.tool` 前缀。授权集合或规则允许列表为空都不会授予访问权限。

要验证隔离效果，为第二个调用方配置不同的 keyAuth 规则、路径和租户，绑定空授权集合，并让智能体网关也匹配该路径。第一个调用方仍然能调用 `ping`。第二个调用方看到空工具列表，发起相同调用时收到 403。业务工具还应在提供方根据已验证的租户和主体逐条检查数据访问权限。

修改部署侧绑定或权限映射后需要重启。同步的规则对新请求生效。执行中的请求保留原来的身份和权限，撤销权限无法回滚已经产生的业务影响。

## 相关智能体网关指南

[远程工具聚合](./aggregation)、[配置 HTTP 工具](./http-tools)、[结构化结果过滤](./result-filtering)和[资源](./resources)都使用相同的身份边界。启用可选能力前请先阅读对应页面。
