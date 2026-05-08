---
status: resolved
trigger: "k8s-cluster-add-500-error: kubernetes集群管理添加集群判断链接成功,但点击确定时报错添加失败,console有500报错"
created: 2026-05-06T10:00:00Z
updated: 2026-05-06T15:40:00Z
---

## Root Causes

1. **AES key 缺失** - config.yaml 缺少 security.aesKey 配置，导致加密失败
2. **kubeconfig 存储格式问题** - AES-GCM 加密后的二进制字节包含非 UTF-8 字符，MySQL TEXT 列无法存储
3. **ValidateKubeconfig 验证逻辑不一致** - TestKubeconfig 用 BuildRESTConfig，ValidateKubeconfig 用 clientcmd.Load，行为不同
4. **API 返回格式不一致** - 后端返回 `{items: [...]}` 但前端期望直接返回数组
5. **namespace 验证逻辑** - 控制器拒绝空 namespace，但 service 支持 NamespaceAll

## Fixes Applied

1. **config.yaml** - 添加有效的 AES key:
   ```yaml
   security:
     aesKey: "30c517c6b780f148322fe9920a07ac529e301283862feb18625ef5b8ac8b572f"
   ```

2. **services/cluster_service.go** - 存储时 base64 编码:
   ```go
   Kubeconfig: base64.StdEncoding.EncodeToString(encrypted),
   ```

3. **services/cluster_registry.go** - 读取时 base64 解码:
   ```go
   encrypted, err := base64.StdEncoding.DecodeString(cluster.Kubeconfig)
   decrypted, err := crypto.Decrypt(encrypted, aesKey)
   ```

4. **services/kubeconfig_parser.go** - 统一验证逻辑:
   ```go
   func ValidateKubeconfig(kubeconfigContent string) error {
       _, err := kube.BuildRESTConfig([]byte(kubeconfigContent))
       return err
   }
   ```

5. **controllers/workload_controller.go** - 修复所有列表 API 返回格式，直接返回数组

6. **frontend** - K8sLayout 路由重组，集群管理和总览移出 Workloads

7. **后端 namespace 支持** - 空 namespace 时使用 metav1.NamespaceAll 查询所有命名空间

## Files Changed

- config.yaml
- services/cluster_service.go
- services/cluster_registry.go
- services/kubeconfig_parser.go
- controllers/workload_controller.go
- controllers/hpa_controller.go
- frontend/src/App.tsx
- frontend/src/layouts/MainLayout.tsx
- frontend/src/layouts/K8sLayout.tsx
- frontend/src/pages/Kubernetes/*.tsx
- frontend/src/api/kubernetes.ts

## Verification

- 添加集群功能正常
- 集群总览有集群选择器，无 namespace 下拉框
- Workloads 子菜单有 namespace 下拉框
- "全部命名空间"选项显示所有命名空间数据
