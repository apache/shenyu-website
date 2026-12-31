---
sidebar_position: 5
title: Helm Deployment
keywords: ["Helm"]
description: Helm Deployment
---

This article introduces the use of `helm` to deploy the `Apache ShenYu` gateway.

Please refer to [Helm Deployment](https://shenyu.apache.org/helm/) for details.

## Check the chart before using 2.7.2 images

[Chart 0.6.3](https://github.com/apache/shenyu-helm-chart/blob/shenyu-0.6.3/charts/shenyu/README.md) targets ShenYu 2.5.1. Its [values](https://github.com/apache/shenyu-helm-chart/blob/shenyu-0.6.3/charts/shenyu/values.yaml) map `admin.javaOpts` to `ADMIN_JVM` and `bootstrap.javaOpts` to `BOOT_JVM`. To see what changing `version` does, render the chart locally.

```sh
helm template shenyu shenyu --repo https://apache.github.io/shenyu-helm-chart \
  --version 0.6.3 --set-string version=2.7.2
```

The rendered Deployments use the 2.7.2 image tags. Chart 0.6.3 lacks settings for the container security context, a writable `/tmp` volume and an existing Admin signing Secret. For a read-only root, use the [2.7.2 Kubernetes examples](./deployment-k8s.md). Follow [chart issue #34](https://github.com/apache/shenyu-helm-chart/issues/34) for support in Helm.
