# hypergpt-frontend 设计风格总结

来源项目：`/Users/dony/main/hypergpt-frontend`

调研范围：

- `package.json`
- `tailwind.config.js`
- `src/global.scss`
- `design-system.pen`
- `src/pages/flow-library/styles.ts`
- `src/pages/project/styles.ts`
- `src/components/input-box/ConvInputBox/*`
- `src/components/input-box/InputToolbar/*`
- `src/components/nodes/components/base-node-container.tsx`

## 1. 整体风格定位

`hypergpt-frontend` 的设计系统在 `design-system.pen` 中命名为 `Flowith Design System`，副标题为：

`ABC Oracle · Color Tokens · Typography · Spacing · Components`

整体不是传统后台管理系统风格，也不是 Ant Design 式的企业蓝控制台，而是偏向 AI 产品、画布产品、轻量创作工具的现代界面风格。

核心关键词：

- 轻量、克制、留白充足
- 小字号、紧凑行高、负字距
- 高级灰为主，彩色只做状态和焦点
- 细边框，常用 `0.5px` 或浅灰 `1px`
- 大圆角，常见 `10px / 12px / 16px / 20px`
- 浮层、输入框、菜单使用柔和阴影
- 交互反馈以 hover 背景色、边框变化、轻动画为主
- 暗色模式完整，且不是简单反色，而是用独立 token 管理

这个项目的视觉质感来自四个因素：

1. `ABC Oracle` 字体带来的精致感。
2. `fgm-*` 设计 token 的统一颜色体系。
3. 组件尺寸很克制，按钮、菜单、输入控制大多在 `28px - 32px` 高度。
4. 少用大面积品牌蓝，更多依赖灰阶、边框、圆角和微阴影建立层次。

## 2. 技术和 UI 体系

主要前端栈：

| 类型 | 使用情况 |
| --- | --- |
| 框架 | React 18 |
| 构建 | Vite |
| 样式 | Tailwind CSS 3.4 |
| 暗色模式 | `darkMode: "class"` |
| 基础组件 | Radix UI primitives、Radix Themes |
| 组件组合 | class-variance-authority、clsx、tailwind-merge |
| 表单 | react-hook-form、zod |
| Toast | sonner |
| 画布 | `@xyflow/react` |
| 动效 | framer-motion、animejs、gsap、tailwindcss-animate |

虽然依赖里有 `@ant-design/x`，但整体页面设计不是 antd 风格。实际视觉体系更接近 Radix + Tailwind + 自定义 design tokens。

### 2.1 图标库和图标使用规范

项目主图标库是 `@phosphor-icons/react`。

`package.json`：

```json
{
  "@phosphor-icons/react": "^2.1.10",
  "unplugin-icons": "^0.18.1"
}
```

实际代码中绝大多数图标都从 Phosphor 引入，例如：

```tsx
import { Plus, DotsThree, CaretDown, CircleNotch } from "@phosphor-icons/react"
```

项目还配置了 `unplugin-icons`，作为补充图标能力：

```ts
// vite.config.ts
icons({
  autoInstall: true,
  compiler: "jsx",
  jsx: "react",
})
```

并在 `tsconfig.json` 中声明类型：

```json
"types": [
  "unplugin-icons/types/react",
  "./src/global.d.ts"
]
```

不过从实际代码看，产品 UI 的主要图标来源仍然是 Phosphor。`unplugin-icons` 更像备用能力，不是主要视觉语言。

#### 图标风格

Phosphor 的图标气质和当前 UI 很匹配：

- 线条圆润，不像 Material Icons 那样硬。
- 图标风格轻，适合 `13px - 14px` 小字号界面。
- 支持 `regular / bold / fill / thin` 等 weight，方便区分层级。
- 和 `ABC Oracle`、浅灰边框、大圆角控件搭配比较自然。

#### 常用 weight

| Weight | 使用场景 |
| --- | --- |
| `regular` | 普通导航、次级图标、说明图标 |
| `bold` | 工具栏按钮、菜单动作、模式切换、主要操作 |
| `fill` | 已选中、点赞、Pin、强状态 |
| `thin` | 空状态大图标、弱装饰图标 |

典型写法：

```tsx
<Plus className="size-[14px]" weight="bold" />
<CheckIcon className="size-3.5" weight="bold" />
<Package size={64} weight="thin" className="text-fgm-text-caption opacity-30" />
<CircleNotch className="size-4 animate-spin" />
```

#### 常用尺寸

| 尺寸 | Tailwind 写法 | 使用场景 |
| --- | --- | --- |
| `8px` | `size-[8px]` | 附件删除、小角标关闭 |
| `12px` | `size-3` | 菜单箭头、超小操作 |
| `14px` | `size-3.5` 或 `size-[14px]` | 最常见工具栏图标、按钮图标 |
| `16px` | `size-4` | 普通表单/列表操作图标 |
| `20px` | `size-5` | 移动端或较强操作 |
| `24px` | `size-6` | 图标按钮容器内大图标 |
| `32px` | `size-8` | 上传、空状态局部强调 |
| `64px` | `size-16` 或 `size={64}` | 空状态大图标 |

项目里最常见的是 `14px` 和 `16px`。控件容器通常是 `28px - 32px`，图标本体则保持 `12px - 16px`，这样视觉会显得精致，不会像传统后台那样粗大。

#### 图标颜色

图标颜色基本跟随文本 token：

```tsx
"text-fgm-text-heavy dark:text-fgm-text-heavy-dark"
"text-fgm-text-primary dark:text-fgm-text-primary-dark"
"text-fgm-text-secondary dark:text-fgm-text-secondary-dark"
"text-fgm-text-caption dark:text-fgm-text-caption-dark"
```

状态图标才使用彩色：

```tsx
"text-fgm-purple-60 dark:text-[#AB9BFD]"
"text-fgm-blue-60"
"text-fgm-yellow-50"
"text-red-500 dark:text-red-400"
```

设计原则：

- 默认图标不要大面积使用蓝色。
- 普通操作图标使用黑灰色。
- 选中、激活、状态、危险操作才上彩色。
- 暗色模式下优先使用 token，不要硬写纯白。

#### 图标按钮

项目常见图标按钮容器：

```tsx
"size-8 flex items-center justify-center rounded-xl transition-colors cursor-pointer outline-none"
"hover:bg-fgm-black-95 dark:hover:bg-fgm-black-15"
```

或：

```tsx
"flex items-center justify-center size-[24px] rounded-full"
"hover:bg-fgm-black-95 dark:hover:bg-fgm-black-15"
```

规律：

- 图标按钮容器常用 `24px / 32px`。
- 容器圆角常用 `10px / 12px / full`。
- hover 只给浅灰背景。
- 不使用厚边框和大阴影。

#### Loader 图标

加载态基本使用 Phosphor 的 `CircleNotch`：

```tsx
import { CircleNotch } from "@phosphor-icons/react"

<CircleNotch className="size-4 animate-spin" />
```

这和整体轻量风格一致，比粗重 loading spinner 更安静。

#### 品牌和业务自定义图标

除了 Phosphor，项目中也有少量自定义图标：

| 路径 | 用途 |
| --- | --- |
| `src/components/icon/flowith-logo.tsx` | Flowith 品牌图标 |
| `src/components/icon/agent-neo-icon.tsx` | Agent Neo 业务图标 |
| `src/components/icon/google-deepmind-logo.tsx` | 模型/品牌图标 |
| `src/components/icon/come-icon.tsx` | 特殊业务图标 |
| `src/components/icon/spinning-loader.tsx` | 基于 `CircleNotch` 封装的 loader |
| `src/assets/*.svg` | 品牌、引导、光标等静态 SVG |
| `src/canvas-bot/bot-icons.tsx` | Bot avatar/icon 动态生成 |

迁移到 SOM Platform 时建议：

- 通用 UI 图标统一用 Phosphor。
- 品牌 Logo、云厂商 Logo、Kubernetes/GitLab/Argo CD 等特定品牌图标使用自定义 SVG 或品牌资产。
- 不要在业务页面里随手手写 SVG，除非是品牌资产或 Phosphor 没有的特殊图形。
- 同一页面内 icon weight 保持一致，工具栏优先用 `bold`，普通列表优先用 `regular`。

## 3. 字体系统

### 3.1 主字体

全局主字体是 `ABC Oracle`。

`src/global.scss` 中通过 `@font-face` 加载了这些字重：

| 字重 | 名称 | 用途 |
| --- | --- | --- |
| 300 | Book | 弱信息、轻量说明 |
| 400 | Regular | 正文、默认文本 |
| 500 | Medium | 标题、按钮、重要标签 |
| 700 | Bold | 大标题、强强调 |

全局字体栈：

```css
"ABC Oracle", "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif
```

Tailwind 中的核心字体族：

```js
fontFamily: {
  sans: ["ABC Oracle", "Helvetica Neue", "Arial", "PingFang SC", "Microsoft YaHei", "system-ui", "sans-serif"],
  oracle: ["ABC Oracle", "Helvetica Neue", "Arial", "PingFang SC", "Microsoft YaHei", "system-ui", "sans-serif"],
  "abc-oracle": ["ABC Oracle", "Helvetica Neue", "Arial", "PingFang SC", "Microsoft YaHei", "system-ui", "sans-serif"],
  inter: ["ABC Oracle", "Inter", "Helvetica Neue", "Microsoft YaHei", "system-ui", "sans-serif"]
}
```

### 3.2 字号和行高

项目常用字号非常克制，大部分 UI 文本集中在 `11px - 14px`。

| 层级 | 字号 / 行高 / 字距 | 字重 | 使用场景 |
| --- | --- | --- | --- |
| 页面主标题 | `20px / 28px / -0.4px` | 500 | 页面标题、模块大标题 |
| 区块标题 | `16px / 24px / -0.32px` | 500 | Section title、卡片区标题 |
| 正文 / 输入 | `14px / 22px / -0.28px` | 400 或 500 | 搜索框、正文、普通表单输入 |
| 按钮 / 卡片标题 | `13px / 20px / -0.26px` | 400 或 500 | 工具栏按钮、菜单项、卡片标题 |
| 元信息 | `12px / 16px / -0.24px` | 400 | 日期、状态、辅助信息 |
| 极弱信息 | `11px / 14px / -0.22px` | 400 | 卡片 meta、副标题 |
| 微型标签 | `10px / 12px / -0.2px` | 400 | 缩略图、局部小标签 |

设计要点：

- 不用过大的后台系统字号。
- 字距普遍为负值，例如 `tracking-[-0.26px]`、`tracking-[-0.28px]`。
- 标题也不厚重，通常 `font-medium` 足够。
- 中文场景建议保留 `PingFang SC`、`Microsoft YaHei` fallback。

## 4. 颜色系统

项目颜色体系以 `fgm-*` tokens 为核心。整体是黑白灰为底，紫色、蓝色、红色、绿色、黄色、粉色用于状态、焦点和业务语义。

### 4.1 文本颜色

| Token | Light | Dark | 用途 |
| --- | --- | --- | --- |
| `fgm-text-heavy` | `#000000` | `#FFFFFF` | 强标题、重要按钮文字 |
| `fgm-text-primary` | `#2D3139` | `#C6CAD2` | 主文本 |
| `fgm-text-secondary` | `#5A6272` | `#8D95A5` | 次级文本 |
| `fgm-text-caption` | `#8D95A5` | `#5A6272` | 辅助说明、占位、meta |
| `fgm-text-light` | `#C6CAD2` | `#2D3139` | 极弱信息、装饰文本 |
| `fgm-text-white` | `#FFFFFF` | `#000000` | 反色文本 |

### 4.2 灰阶

| Token | Light 值 | 常见用途 |
| --- | --- | --- |
| `fgm-black-0` | `#000000` | 最强文本 |
| `fgm-black-5` | `#0B0C0E` | 暗色页面背景 |
| `fgm-black-10` | `#17191D` | 暗色浮层背景 |
| `fgm-black-15` | `#22252B` | 暗色 hover 背景 |
| `fgm-black-20` | `#2D3139` | 深色边框、主文本 |
| `fgm-black-40` | `#5A6272` | 次级文本 |
| `fgm-black-60` | `#8D95A5` | 弱文本、hover 边框 |
| `fgm-black-80` | `#C6CAD2` | 浅边界 |
| `fgm-black-90` | `#E2E4E8` | 输入框边框、分割线 |
| `fgm-black-95` | `#F1F2F4` | hover 背景、浅容器 |
| `fgm-black-white` | `#FFFFFF` | 白色背景 |

### 4.3 品牌和状态色

| 色系 | 关键值 | 用途 |
| --- | --- | --- |
| Purple | `#5837FB`、`#AB9BFD` | 选中、焦点、知识库勾选、节点高亮 |
| Blue | `#0F80F0`、`#3F99F3` | 开关状态、网络、链接、信息状态 |
| Red | `#ED1912` | 危险操作、删除、错误 |
| Green | `#0FF04B`、`#16A34A` | 成功、运行正常 |
| Yellow | `#FFBF00`、`#CC9900` | 警告、Agent 类强调 |
| Pink | `#ED1271` | 特殊业务状态 |

重点：

- 不要把蓝色作为全局主视觉大面积使用。
- 默认按钮、卡片、表单更多使用黑白灰。
- 紫色是最明显的焦点色，但用量很克制。
- 状态色更适合小面积 badge、icon、边框、focus ring。

### 4.4 shadcn/Radix 变量

项目也定义了类似 shadcn 的 CSS variables：

Light：

```css
--background: 0 0% 100%;
--foreground: 0 0% 3.9%;
--card: 0 0% 100%;
--popover: 0 0% 100%;
--primary: 0 0% 9%;
--secondary: 0 0% 96.1%;
--muted: 0 0% 96.1%;
--border: 0 0% 89.8%;
--input: 0 0% 89.8%;
--radius: 0.5rem;
```

Dark：

```css
--background: 0 0% 3.9%;
--foreground: 0 0% 98%;
--popover: 220 11.5% 10.2%;
--secondary: 0 0% 14.9%;
--muted: 0 0% 14.9%;
--border: 0 0% 14.9%;
--input: 0 0% 14.9%;
```

如果迁移到 shadcn/ui，可以把这些变量作为基础，再叠加 `fgm-*` 语义 token。

## 5. 布局、间距和断点

### 5.1 断点

`tailwind.config.js` 中断点：

| 名称 | 宽度 | 典型布局 |
| --- | --- | --- |
| `sm` | `640px` | 2 列 |
| `md` | `810px` | 3 列 |
| `lg` | `1200px` | 4 列 |
| `xl` | `1600px` | 5 列 |
| `2xl` | `1800px` | 超宽 |
| `3xl` | `1920px` | 超宽 |

### 5.2 页面级间距

Flow Library 页面示例：

```ts
container: "w-full h-full overflow-y-auto scrollbar-nice px-[158px] py-[64px] bg-white dark:bg-fgm-black-5"
header: "flex items-center gap-[8px] px-[158px] pt-[64px] pb-[12px]"
toolbar: "flex items-center justify-between mb-[12px]"
grid: "grid gap-[12px] grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
list: "flex flex-col gap-[6px]"
```

规律：

- 页面左右留白很大，桌面端常用 `158px`。
- 页面顶部留白常用 `64px`。
- 标题和工具栏间距较小，常见 `12px`。
- 区块之间常见 `24px`。
- 卡片网格 gap 常见 `12px`。
- 列表 item gap 常见 `6px`。

后台系统迁移时不一定照搬 `158px`，但可以保留这个原则：

- 内容不要贴边。
- 表单和列表保留安静的外围留白。
- 控件内部保持紧凑。

### 5.3 圆角体系

| 圆角 | 使用场景 |
| --- | --- |
| `4px` | 小 checkbox、微型选择点 |
| `8px` | 视图切换小按钮、微控件 |
| `10px` | 菜单项、小图标容器、小按钮 |
| `12px` | toolbar button、搜索框、普通按钮 |
| `16px` | 下拉菜单、列表项、普通卡片 |
| `20px` | 输入大容器、新建卡片、媒体卡 |
| `56px` | group node |
| `92px` | canvas node squircle |

项目还定义了 `.squircle`：

```css
.squircle {
  corner-shape: squircle;
}
```

这个会让节点、卡片更像 iOS 风格的连续圆角。

## 6. 阴影和边框

整体避免厚重阴影。常见阴影非常淡：

```css
0px 2px 20px 0px rgba(41, 37, 100, 0.06)
0px 6px 20px 0px rgba(41, 37, 100, 0.08)
0px 6px 24px 0px rgba(101, 97, 159, 0.08)
```

焦点 ring：

```css
0px 0px 0px 6px rgba(88, 55, 251, 0.2)
```

边框规律：

- 普通输入、浮层：`border-[0.5px]` 或 `border`
- Light 边框：`#E2E4E8`、`#F1F2F4`
- Dark 边框：`#2D3139`
- Hover 边框：从 `fgm-black-90` 提升到 `fgm-black-60`
- Focus/Selected：紫色 `#5837FB`

不要使用重阴影、深蓝投影、厚边框，否则会偏离这个项目的轻盈感。

## 7. 组件风格

### 7.1 搜索框 / 输入框

Flow Library 搜索框：

```ts
"w-[240px]",
"border border-fgm-black-90 dark:border-fgm-black-20",
"rounded-[12px]",
"px-[12px] py-[5px]",
"text-[14px] leading-[22px] tracking-[-0.28px]",
"font-oracle",
"text-fgm-text-primary dark:text-fgm-text-primary-dark",
"placeholder:text-fgm-text-caption dark:placeholder:text-fgm-text-caption-dark",
"bg-transparent",
"outline-none",
"focus:border-fgm-black-60 dark:focus:border-fgm-black-40",
"transition-colors"
```

设计规律：

- 高度不要太高，视觉高度约 `32px`。
- 背景常常透明或白色。
- 边框很浅，focus 不用强蓝色大光圈。
- placeholder 使用 caption 色。

### 7.2 按钮

常见按钮形态：

```ts
"flex items-center gap-[6px]",
"px-[8px] py-[6px]",
"rounded-[12px]",
"text-[13px] leading-[20px] tracking-[-0.26px]",
"font-oracle",
"hover:bg-fgm-black-95 dark:hover:bg-fgm-black-15",
"transition-colors cursor-pointer"
```

按钮设计规律：

- 高度常见 `28px - 32px`。
- 默认按钮不一定有实体背景，很多是 ghost button。
- hover 只出现浅灰背景。
- icon 大多 `14px - 16px`。
- 文字 `13px` 很常见。

### 7.3 Toggle / Segmented Control

视图切换示例：

```ts
viewToggle: "flex items-center gap-[2px] bg-fgm-black-95 dark:bg-fgm-black-15 rounded-[12px] p-[4px] h-[32px]"
viewToggleButton: "flex items-center justify-center size-[24px] rounded-[8px] transition-colors cursor-pointer"
viewToggleButtonActive: "bg-white dark:bg-fgm-black-5"
```

规律：

- 外层浅灰底，内层 active 白底。
- 高度 `32px`。
- active 不用大阴影，靠背景区分。

### 7.4 下拉菜单 / Popover

菜单容器：

```ts
"z-50 min-w-[120px]",
"p-2 rounded-2xl",
"bg-white dark:bg-fgm-black-10",
"border border-[#f1f2f4] dark:border-fgm-black-20",
"shadow-[0px_2px_20px_0px_rgba(41,37,100,0.06)]",
"data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.92]",
"data-[state=open]:duration-200",
"data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.92]",
"data-[state=closed]:duration-150"
```

菜单项：

```ts
"flex items-center gap-1.5",
"h-7 px-2 py-0.5 rounded-[10px]",
"text-[13px] leading-5 tracking-[-0.26px] font-oracle",
"text-[#2d3139] dark:text-[#c6cad2]",
"hover:bg-[#f1f2f4] dark:hover:bg-fgm-black-15"
```

规律：

- 菜单圆角比按钮大，常用 `16px` 或 `rounded-2xl`。
- 菜单项高度 `28px`。
- 动画是轻微 fade + zoom，缩放起点约 `0.92`。
- 阴影极淡，避免漂浮得太重。

### 7.5 卡片

Project Composer 卡片：

```ts
"bg-white dark:bg-fgm-black-5",
"border border-fgm-black-95 dark:border-fgm-black-15",
"rounded-[16px]",
"hover:border-fgm-black-60 dark:hover:border-fgm-black-40",
"transition-colors"
```

卡片内容：

```ts
"flex items-center gap-[12px]",
"p-[12px]"
```

卡片图标：

```ts
"size-[32px] rounded-[10px]",
"bg-fgm-black-95 dark:bg-fgm-black-15"
```

卡片文字：

```ts
title: "text-[13px] leading-[20px] tracking-[-0.26px]"
meta: "text-[11px] leading-[14px] tracking-[-0.22px]"
```

规律：

- 卡片不是厚重阴影卡，更多是浅边框卡。
- 内容密度较高，但依靠圆角和留白保持舒服。
- meta 信息非常小，颜色非常弱。

### 7.6 新建卡片 / 空状态入口

New Flow card：

```ts
"bg-[#f9fafb] dark:bg-fgm-black-10",
"border border-dashed border-fgm-black-90 dark:border-fgm-black-30",
"h-[136px] rounded-[20px]",
"flex items-center justify-center gap-[8px]",
"hover:bg-fgm-black-95 dark:hover:bg-fgm-black-15"
```

规律：

- 空状态入口常用虚线边框。
- 背景比页面略深一点。
- 圆角更大，常见 `20px`。
- hover 只轻微变灰。

### 7.7 画布节点

节点风格是这个项目最有辨识度的部分：

- 字体仍然使用 `font-oracle`。
- 节点使用 `squircle` 或大圆角。
- 常规边框 `0.5px`。
- 选中或高亮时边框变为 `2.5px`。
- 选中时使用紫色边框和 `6px` 柔和 ring。
- Chrome/Edge 中节点圆角可达 `92px`，其他浏览器 fallback `20px`。

选中状态示例：

```ts
"!border-group-node-border-focused dark:!border-fgm-purple-80 border-solid shadow-group-node-focused"
"dark:shadow-[0px_0px_0px_6px_rgba(171,155,253,0.2)]"
```

节点操作按钮：

```ts
"border-[0.5px] border-fgm-black-90 bg-white",
"dark:border-fgm-black-20 dark:bg-fgm-black-5",
"size-8 rounded-[12px]",
"hover:bg-fgm-black-90 dark:hover:bg-fgm-black-15"
```

### 7.8 输入工具栏

InputToolbar 中大量控件有统一尺寸：

- Trigger 高度：`32px`
- Trigger 圆角：`10px / 12px`
- Popover 圆角：`16px`
- Popover 边框：`0.5px #e2e4e8`
- Item 高度：`28px`
- Item 圆角：`10px`
- 字号：`13px / 20px / -0.26px`

典型 selector：

```ts
"h-[32px] px-[8px] rounded-[10px]"
"bg-white dark:bg-fgm-black-10"
"border-[0.5px] border-[#e2e4e8] dark:border-[#2D3139]"
"rounded-[16px]"
"flex items-center justify-center h-[28px] px-[8px] rounded-[10px]"
```

这套规则非常适合迁移到后台系统的筛选器、表格工具栏、表单弹窗控件。

## 8. 滚动条和全局细节

项目定义了 `scrollbar-nice`：

```css
@apply scrollbar-thin scrollbar-track-transparent scrollbar-thumb-fgm-black-90 dark:scrollbar-thumb-fgm-black-20 hover:scrollbar-thumb-fgm-black-90 dark:hover:scrollbar-thumb-fgm-black-20 scrollbar-thumb-rounded-full;
```

全局细节：

- `text-rendering: optimizeLegibility`
- `-webkit-font-smoothing: antialiased`
- `-moz-osx-font-smoothing: grayscale`
- `-webkit-tap-highlight-color: transparent`
- `button { cursor: pointer; }`
- `input / textarea / select` focus 时不使用浏览器默认 outline

## 9. 动效风格

常见动效：

- hover/focus 使用 `transition-colors`
- 工具栏控件使用 `duration-200`
- 菜单打开：`fade-in + zoom-in-[0.92] + duration-200`
- 菜单关闭：`fade-out + zoom-out-[0.92] + duration-150`
- 节点、画布相关使用 flash、fade、shimmer、pulse 等，但局部使用

动效原则：

- 快、轻、短。
- 不做大幅位移。
- 不用弹跳感很强的动画。
- Hover 反馈主要来自颜色和边框，不靠大阴影。

## 10. 暗色模式

暗色模式不是简单反色，而是使用独立 token：

```css
html.dark {
  --flowith-floating-surface: #17191d;
  --flowith-floating-surface-border: #2d3139;
  --flowith-floating-surface-hover: #22252b;
  --flowith-floating-surface-fg: #c6cad2;
}
```

暗色浮层统一覆盖：

- Dialog
- DropdownMenu
- HoverCard
- Popover
- Select
- Menu
- Listbox

暗色设计规律：

- 页面背景：`#0B0C0E`
- 浮层背景：`#17191D`
- Hover 背景：`#22252B`
- 边框：`#2D3139`
- 主文字：`#C6CAD2`
- 强文字：`#FFFFFF`

## 11. 迁移到 SOM Platform 的建议

如果要把 SOM Platform 改成类似风格，建议遵循以下规则。

### 11.1 字体

推荐：

```css
font-family: "ABC Oracle", "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
```

如果不能使用 `ABC Oracle`，可替代为：

```css
font-family: "Inter", "Helvetica Neue", Arial, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
```

后台系统中建议字号：

| 场景 | 建议 |
| --- | --- |
| 页面标题 | `20px / 28px / 500` |
| 卡片标题 | `16px / 24px / 500` |
| 表单 label | `13px / 20px / 500` |
| 表单输入 | `14px / 22px / 400` |
| 表格正文 | `13px / 20px / 400` |
| 表格辅助 | `12px / 16px / 400` |
| Badge | `12px / 16px / 500` |

### 11.2 颜色

SOM 后台可以采用：

```css
--background: #ffffff;
--surface: #ffffff;
--surface-muted: #f9fafb;
--surface-hover: #f1f2f4;
--border: #e2e4e8;
--border-soft: #f1f2f4;
--text-strong: #000000;
--text-primary: #2d3139;
--text-secondary: #5a6272;
--text-muted: #8d95a5;
--focus: #5837fb;
--danger: #ed1912;
--success: #16a34a;
--warning: #cc9900;
```

### 11.3 表单

表单不要做成 antd 默认大蓝框，可以这样：

- Label：`13px / 20px / 500`，颜色 `#2D3139`
- Description：`12px / 16px`，颜色 `#8D95A5`
- Input：高度 `36px` 或 `40px`
- Input radius：`12px`
- Input border：`#E2E4E8`
- Focus border：`#8D95A5` 或 `#5837FB`
- Error border：`#ED1912`
- Form section 间距：`24px`
- Field gap：`8px`
- Field group gap：`16px`
- 弹窗内表单最大宽度：`520px - 720px`

### 11.4 弹窗

推荐弹窗风格：

- 宽度：小表单 `480px`，中型表单 `640px`，复杂表单 `760px`
- 圆角：`20px`
- 边框：`1px #F1F2F4`
- 阴影：`0 20px 60px rgba(41, 37, 100, 0.12)`
- Header padding：`20px 24px 12px`
- Body padding：`0 24px 24px`
- Footer padding：`16px 24px 24px`
- 标题：`16px / 24px / 500`
- 说明：`13px / 20px / #8D95A5`

### 11.5 表格

表格建议：

- Header 背景：`transparent` 或 `#F9FAFB`
- Header 字号：`12px / 16px / 500`
- Body 字号：`13px / 20px`
- 行高：`44px - 48px`
- 分割线：`#F1F2F4`
- Hover：`#F9FAFB` 或 `#F1F2F4`
- 操作按钮：ghost button，`13px`，hover 浅灰背景

### 11.6 Button

推荐三类按钮：

Primary：

```css
height: 36px;
padding: 0 14px;
border-radius: 12px;
background: #17191d;
color: #ffffff;
font-size: 13px;
line-height: 20px;
letter-spacing: -0.26px;
```

Secondary：

```css
height: 36px;
padding: 0 14px;
border-radius: 12px;
background: #ffffff;
border: 1px solid #e2e4e8;
color: #2d3139;
```

Ghost：

```css
height: 32px;
padding: 0 8px;
border-radius: 12px;
background: transparent;
color: #2d3139;
```

Ghost hover：

```css
background: #f1f2f4;
```

## 12. 需要避免的风格

为了保持 `hypergpt-frontend` 的视觉气质，迁移时应避免：

- 大面积 Ant Design 蓝色主按钮。
- 很厚的卡片阴影。
- 过大的字号，例如表单里大量 `16px` 正文。
- 圆角过小的硬边后台风。
- 每个模块都包成很重的卡片。
- 高饱和渐变背景滥用。
- 表格头部深色底。
- 弹窗里密集堆控件且没有说明层级。
- focus 时出现很重的默认 outline。
- 左侧导航、表单、弹窗、表格各用一套不同规则。

## 13. 一句话总结

`hypergpt-frontend` 的设计风格可以概括为：

> 以 `ABC Oracle` 字体和 `fgm-*` token 为基础，用小字号、负字距、浅灰边框、大圆角、轻浮层和克制状态色，构建一种更像 AI 创作工具而不是传统后台系统的高级、安静、轻量界面。
