---
title: Instance diagnostics
description: Open dashboards for a ShenYu instance and collect a diagnostic bundle from one Gateway.
---

**Development builds only.** The examples use `2.7.3-SNAPSHOT` at [ShenYu `59c9f00`](https://github.com/apache/shenyu/tree/59c9f004308568f180111f105460e9a140ddfa23). Check the revision of both Admin and the Gateway before using these features.

| Question | Where to look |
| --- | --- |
| When did the client or Gateway last report in? | Check the heartbeat in [Instance Management](../user-guide/admin-usage/instance.md). A recent heartbeat alone cannot establish that a route works. |
| What happened during the incident? | Ask Admin for links to the metrics, logs and traces that your observability platforms store. |
| What can the affected Gateway report now? | Download a ZIP directly from that Gateway. It collects data on demand within the configured limits. |

## Open an instance's dashboards {#admin-links}

In Admin's `application.yml`, adapt the URLs and query parameters to your dashboards. Keep credentials out of the templates, including query strings. Admin builds links locally. Each destination stores its own telemetry and checks the viewer's access.

```yaml
shenyu:
  observability:
    metrics-url-template: 'https://metrics.example.org/d/gw?var-namespace={namespace}&var-instance={instanceIp}:{instancePort}&from={startTime}&to={endTime}'
    logs-url-template: 'https://logs.example.org/search?ip={instanceIp}&from={startTimeIso}&to={endTimeIso}'
    trace-url-template: 'https://traces.example.org/search?service={instanceType}&ip={instanceIp}&boot={bootTime}&from={startTime}&to={endTime}'
```

Use the instance record's `id` in `GET /instance/{id}/diagnostics`. The Admin account needs `system:instance:edit`. Set `ADMIN_URL` to the Admin base URL and `ADMIN_TOKEN` to its access token. Replace `instance-1` and the example window with the affected instance and incident times.

```bash
curl -fsS -H "X-Access-Token: $ADMIN_TOKEN" \
  "$ADMIN_URL/instance/instance-1/diagnostics?startTime=1700000100000&endTime=1700000200000" |
  jq '.data | {instanceKey, startTime, endTime, links}'
```

Both query parameters accept positive Unix timestamps in milliseconds. Admin treats missing or nonpositive values as omitted. `endTime` defaults to now. `startTime` defaults to 15 minutes before the resolved end or the instance's boot time, whichever is later. Admin clamps a start after the end to the end.

For a `bootstrap` instance at `10.0.0.1:9195` in namespace `prod/eu` with boot time `1700000000000`, the first element of `data.links` looks like this.

```json
{
  "type": "METRICS",
  "state": "READY",
  "url": "https://metrics.example.org/d/gw?var-namespace=prod%2Feu&var-instance=10.0.0.1:9195&from=1700000100000&to=1700000200000"
}
```

Admin URL-encodes each substituted value using UTF-8. For example, `/` becomes `%2F` and a space in a value becomes `+`. Use the placeholders as written.

| Placeholder | Value |
| --- | --- |
| `{namespace}`, `{instanceIp}`, `{instancePort}`, `{instanceType}` | Namespace ID, IP address, port and type from the instance record |
| `{bootTime}` | Reported process start time in Unix milliseconds |
| `{startTime}`, `{endTime}` | Resolved search window in Unix milliseconds |
| `{startTimeIso}`, `{endTimeIso}` | The same instants in ISO 8601 UTC, such as `2023-11-14T22:15:00Z` |

Check `METRICS`, `LOGS` and `TRACE` independently. `READY` means that Admin could construct the URL. Open it to verify access and check that the destination filters on the expected instance and time range. `TRACE` opens an instance search. To locate one request, use its actual trace ID in the tracing platform.

| State | What to check |
| --- | --- |
| `NOT_CONFIGURED` | The corresponding [Admin template](../user-guide/property-config/admin-property-config.md#observability) is blank or absent. |
| `INVALID_TEMPLATE` | Use a valid `http` or `https` URL. Check for embedded user information or unsupported placeholders. |
| `MISSING_INSTANCE_DATA` | The template requires `{bootTime}` and the instance supplied no numeric boot time. For older instances, omit that filter and check for restarts within the window. |

## Download a Gateway bundle {#gateway-bundle}

The Gateway registers `GET /actuator/diagnostics/bundle` only when explicitly enabled. First restrict the route to an operations network and require authentication at the Gateway's ingress. Block direct access around the ingress. The example assumes an HTTPS proxy that checks a bearer token and forwards requests to the affected Gateway. The deployment supplies this protection independently of Admin permissions.

Enable collection in that Gateway's `application.yml` before reproducing the issue. A restart changes the boot time and discards the previous process's in-memory observations.

```yaml
shenyu:
  diagnostics:
    enabled: true
```

Set `GATEWAY_URL` to the protected URL for that instance and `OPS_TOKEN` to a token accepted by the proxy. Confirm that anonymous requests are denied before downloading.

```bash
umask 077
curl -fsS -H "Authorization: Bearer $OPS_TOKEN" \
  "$GATEWAY_URL/actuator/diagnostics/bundle" -o diagnostics.zip
unzip -l diagnostics.zip
unzip -p diagnostics.zip manifest.json | jq .
```

### Read the manifest first

Match `instance.hostAddress`, `instance.bootTimeEpochMs` and `instance.uptimeMs` to the target process. Check `softwareVersions` for ShenYu, Java and OS details. The ShenYu version can be `unknown`, so record the deployed source SHA separately.

`generatedAtEpochMs` marks the start of collection. `atomicSnapshot` is `false`. Configuration may change while the collectors run. Compare each section's `observedAtEpochMs`, `durationMs`, `sizeBytes`, `status` and optional `reason` before correlating observations.

| Section under `sections/` | Contents |
| --- | --- |
| `runtime.json` | JVM, OS, memory and thread counts |
| `plugins.json` | Installed plugins and available execution path information |
| `config-digest.json` | Metadata count and SHA-256 digests of plugin configurations, selector handles and rule handles |
| `divide-upstream-eligibility.json` | Evidence of upstream eligibility from the Divide plugin, when available |
| `tls-certificates.json` | Certificate metadata from the TLS catalog, when available |
| `config-lifecycle.json` | Configuration events, source coverage and cache summary for this process |

The [earlier `44a7f75` snapshot](https://github.com/apache/shenyu/blob/44a7f7572dbc604931d322cd1266088bf0ed134d/shenyu-web/src/main/java/org/apache/shenyu/web/diagnostics/DiagnosticsConfiguration.java) registered only the first three sections. Use `manifest.json` to identify the set in your build. Obtain full application logs from your logging platform. Heap dumps and JFR recordings require separate collection. See [JVM and GC diagnostics](https://github.com/apache/shenyu/issues/8160).

### Interpret partial results

An HTTP success can deliver an incomplete bundle. Even an empty section can have a ZIP entry.

| Status | Interpretation |
| --- | --- |
| `OK` | The collector completed within its budget. |
| `TRUNCATED` | Some content was cut. A UTF-8 fragment may be incomplete JSON. |
| `FAILED` | The collector failed, timed out or was cancelled. Check `reason`. |
| `STALE` | The observation predates the collection window. |
| `UNSUPPORTED` | This build or configuration lacks a data source, such as the TLS catalog. |
| `SKIPPED` | Collection or storage had insufficient budget, or the Gateway was busy. |

Check the [Gateway limits](../user-guide/property-config/gateway-property-config.md#diagnostics) if the bundle is incomplete.

* **Size.** Compare `max-total-bytes` with the sum of the uncompressed lengths in `unzip -l`, including the manifest. ZIP headers can make a small archive larger than that limit.
* **Time.** Collectors run sequentially. Each gets at most the remaining collection time. After it runs out, subsequent collectors are skipped. Instance lookup, manifest generation, ZIP assembly and transfer can take additional time.
* **Concurrency.** If every section reports `concurrent collection limit reached`, wait for a running job to finish and retry.

## Hand off an incident

* Record the deployed version and source SHA, Admin instance ID and namespace, Gateway address and boot time.
* Include the incident window with time zone, the observed symptoms and any request trace ID. Distinguish the incident time from the bundle's collection time.
* Summarize the manifest's section statuses and reasons for missing data.
* Inspect the manifest and every entry before sharing. The redactor masks recognized secrets, but addresses, identifiers, certificate details and unrecognized sensitive values can remain. Remove sensitive data before posting anything publicly.
