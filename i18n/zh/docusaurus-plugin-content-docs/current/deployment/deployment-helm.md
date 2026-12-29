---
sidebar_position: 5
title: Helm部署
keywords: ["Helm"]
description: Helm部署
---

本文介绍使用 `helm` 来部署 `Apache ShenYu` 网关。

详见 [Helm 部署](https://shenyu.apache.org/zh/helm/)

## 使用 2.7.2 镜像前检查 Chart

[Chart 0.6.3](https://github.com/apache/shenyu-helm-chart/blob/shenyu-0.6.3/charts/shenyu/README.md) 面向 ShenYu 2.5.1。[配置项](https://github.com/apache/shenyu-helm-chart/blob/shenyu-0.6.3/charts/shenyu/values.yaml) `admin.javaOpts` 和 `bootstrap.javaOpts` 分别对应 `ADMIN_JVM` 和 `BOOT_JVM`。可通过下方命令在本地渲染模板，检查修改 `version` 后的效果。

```sh
helm template shenyu shenyu --repo https://apache.github.io/shenyu-helm-chart \
  --version 0.6.3 --set-string version=2.7.2
```

渲染后的两个 Deployment 都使用了 2.7.2 镜像标签。Chart 0.6.3 尚未提供容器安全上下文、可写的 `/tmp` 卷和引用已有 Admin 签名 Secret 的配置项。需要只读根文件系统时，请使用 [2.7.2 Kubernetes 示例](./deployment-k8s.md)。Helm 支持进展见 [Chart issue #34](https://github.com/apache/shenyu-helm-chart/issues/34)。
