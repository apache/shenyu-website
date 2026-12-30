---
title: Trusted identities and tool permissions
sidebar_label: Tool permissions
sidebar_position: 2
description: Choose an identity source for Agent Gateway and verify which tools a service can list and call.
---

This guide covers the [2.7.3-SNAPSHOT development source](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23). Start with the [local ping tool](./quick-start) to try these checks.

## Choose one source

Agent Gateway consumes a successful authentication. All built-in adapters are opt-in. Choose one adapter or supply one custom `AgentMcpSecurityResolver` bean that verifies the caller through your trusted service. Multiple resolvers fail startup even with `@Primary`. Without a trusted identity, a request passing transport checks gets HTTP 401.

Caller-supplied tenant headers, forwarded claims, `_meta` and tool arguments carry no authority. Agent Gateway provides no OAuth authorization server. The application owns authentication and credential lifecycle.

### Bind a keyAuth Rule

The [quick start](./quick-start) configures `shenyu.plugins.agent.gateway.security.key-auth`. Each binding maps the exact `(namespace-id, selector-id, rule-id)` of a successful `keyAuth` check to a service. The namespace identifies ShenYu configuration. `tenant` identifies the service's business tenant. Keep the key itself in the keyAuth Rule only. Use separate Rules and credentials for different identities.

Try this entry in `bindings` with the original IDs and restart the gateway.

```yaml
- namespace-id: "<namespace-id>"
  selector-id: "<key-auth-selector-id>"
  rule-id: "<key-auth-rule-id>"
  tenant: demo
  subject: probe
  tool-grants: [ping]
  tool-denials: [ping]
```

`tools/list` now returns an empty list and `tools/call` for `ping` returns 403. Remove the denial and restart to restore access. Rotating a key on the same Rule preserves its identity. Recreating that Rule with a new ID requires a new binding. An unbound authenticated Rule or a simultaneous application principal fails identity resolution.

### Use an application principal

If you followed the quick start, disable the demo `keyAuth` Rule for `/demo/tools` before switching to the application's identity. Otherwise `keyAuth` may reject the request first or supply a second identity.

Replace the key-auth adapter with the following configuration. Install the matching Spring Security dependencies and route requests through your application's `SecurityWebFilterChain`.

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

For example, an authenticated `JwtAuthenticationToken` named `probe` with the following verified attributes grants `ping` through the mapping.

```json
{
  "iss": "https://identity.example.com",
  "aud": ["demo-tools"],
  "sub": "probe",
  "tenant_id": "demo",
  "scope": "probe:read"
}
```

| `security.principal.source` | Authenticated principal | Application setup |
| --- | --- | --- |
| `jwt` | `JwtAuthenticationToken` | Resource Server and JOSE. Validate signatures, algorithms, issuer, audience and lifetime, and rotate keys. |
| `opaque-token` | `BearerTokenAuthentication` | Resource Server and a trusted introspector. Check active status, expiry and revocation over TLS. |
| `oauth2-login` | `OAuth2AuthenticationToken` | OAuth2 Client. Configure `registration-id` in place of issuer and audience. Validate login state and user info, protect sessions and send the application's CSRF token on POST. |

For the first two sources, `iss` must be a string matching the configured issuer and `aud` must be a collection of strings containing the configured audience. `sub` must equal the principal name. Set `default-tenant` only if an absent `tenant_id` has an explicit deployment-wide meaning. An invalid tenant always fails. Only explicit scope mappings grant tools. Direct `tool_grants` and `tool_denies` arrays can add grants and denials.

The older `security.jwt` adapter is a separate JWT-only option. It also accepts a single string for `aud`. It expects `issuer`, `audience` and a tenant policy (`tenant-claim-required: true`, or `false` with `default-tenant`). Use it alone. The `source` and `scope-mappings` options belong to `security.principal`.

## Check effective access

Both `tools/list` and `tools/call` use `(trusted grants − denials) ∩ Rule.allowedTools`. A denial wins even if another mapping grants the tool. Names are exact and case-sensitive, including the `server.tool` prefix for remote tools. Empty grants or an empty Rule allowlist give no access.

To check isolation, give a second caller a different keyAuth Rule, path and tenant, bind it with empty grants and match that path in Agent Gateway too. The first caller can still call `ping`. The second sees no tools and receives 403 on the same call. In a business tool, check the verified tenant and subject against each requested record in the provider.

Restart after changing deployment bindings or mappings. Synced Rules affect new requests. In-flight calls keep their original identity and permissions, and revocation cannot undo side effects.

## Related Agent Gateway guides

The same identity boundary applies to [remote aggregation](./aggregation), [configured HTTP tools](./http-tools), [structured result filtering](./result-filtering) and [resources](./resources). Read those pages before enabling an optional feature.
