---
status: complete
slug: execution-output-terminal-style
description: 将执行详情的输出改为终端风格界面
---

## 完成内容
- 修改 `OutputViewer.tsx` 为终端风格界面

## 实现效果
- 深色终端背景 (#1e1e1e)
- 仿 macOS 终端窗口标题栏 (红黄绿点 + root@主机名)
- 状态指示点和退出码显示
- 等宽字体 (font-mono) + 绿色文字 (#10b981)
- 错误信息红色高亮显示
- 最大高度 320px 带滚动支持

## 改动文件
- `frontend/src/components/operations/OutputViewer.tsx`
