---
slug: execution-output-terminal-style
description: 将执行详情的输出改为终端风格界面
---

## 目标
将运维-执行历史页面中执行详情的输出组件 (OutputViewer) 改为类似真实终端的效果，参考 K8s Pod 日志查看界面风格。

## 修改文件
- `frontend/src/components/operations/OutputViewer.tsx`

## 修改内容

### 1. 终端样式容器
- 深色背景 (#1e1e1e 或类似 monokai/terminal 风格)
- 圆角边框带终端风格阴影
- 顶部标题栏显示主机名 + 状态指示灯

### 2. 终端头部
- 仿终端窗口标题栏，显示 "root@主机名"
- 状态指示点 (绿色=成功, 红色=失败, 黄色=运行中)
- 退出码显示

### 3. 输出区域
- 等宽字体 (JetBrains Mono / Fira Code / monospace)
- 保留换行和空格
- 滚动支持 (max-height)
- 可能需要处理 ANSI 颜色代码

### 4. 时间信息
- 保持显示开始/结束时间

## 技术方案
- 使用 TailwindCSS 实现终端样式
- 使用 `<pre>` 标签显示输出内容
- 添加 CSS 处理滚动和等宽字体
