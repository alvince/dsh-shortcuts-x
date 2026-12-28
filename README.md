# dsh-area-tab-shortcuts

为 DeepSeek Harness（DSH）增加顶层区域切换与区域内标签页切换的键盘快捷键，并在右侧边栏收起后把焦点还给对话输入框。

## 快捷键

| 命令 | 默认快捷键 | 默认启用的 profile |
| --- | --- | --- |
| 上一个区域 `area.previous` | macOS：`Option+Command+[`；Windows：`Alt+←` | `desktop:macos`、`desktop:windows` |
| 下一个区域 `area.next` | macOS：`Option+Command+]`；Windows：`Alt+→` | `desktop:macos`、`desktop:windows` |
| 上一个标签页 `tab.previous` | macOS：`Command+Shift+[`；Windows / Linux：`Ctrl+Shift+[` | `desktop:macos`、`desktop:windows`、`desktop:linux`、`web:macos`、`web:windows` |
| 下一个标签页 `tab.next` | macOS：`Command+Shift+]`；Windows / Linux：`Ctrl+Shift+]` | 与上一行相同 |

区域按 **左侧边栏 → 对话 → 右侧边栏** 的顺序排列，首尾循环：从右侧边栏按「下一个区域」回到左侧边栏，从左侧边栏按「上一个区域」到右侧边栏。区域快捷键在页面、终端与对话输入框（conversation composer）生效，其它可编辑输入框不接管。焦点落在目标区域里可继续操作的位置：

- 对话：当前会话的输入框（带上次的光标位置）；
- 左侧边栏：当前选中的导航项，没有时落在侧边栏开关上（侧边栏折叠时先展开）；
- 右侧边栏：当前活动的 dock 面板（右侧边栏折叠时先展开）。

标签页快捷键只处理当前区域里实际可见的标签页，首尾循环。对话区的标签页是标题栏下的 Chat / Trajectory / Git 等页签，右侧边栏的标签页是面板顶部的 tab 条。左侧边栏没有标签页；当前区域不足两个标签页时会在页面底部短暂提示。

## 焦点恢复

右侧边栏本来处于展开状态、随后被收起时（包括 DSH 自带的 `sidebar.right.toggle` 快捷键），面板的 `useLayoutEffect` 会把其中的焦点清掉，焦点落到 `document.body`。插件观察 `[data-sidebar-right-open]` 的变化，只在「展开 → 收起」、收起前焦点位于右侧边栏内、且焦点确实丢失时，调用当前会话的 `SessionInput.focus()`，把键盘交回对话输入框并恢复它上次的光标位置。其它来源的收起或焦点还在别处时不会抢占。

## 平台限制

DSH 的快捷键校验器在非桌面 macOS / Windows profile 上把方向键列为保留键，Web 的 Linux profile 又不接受方括号组合，所以：

- 区域切换默认只在 `desktop:macos`、`desktop:windows` 注册（macOS 用 `Option+Command+[` / `Option+Command+]`，Windows 用 `Alt+←` / `Alt+→`）；
- 标签页切换在 `desktop:linux` 有默认值，但不给 `web:linux` 注册默认值。

这些是 DSH 自身的绑定规则，设置的默认值在启用时就会校验，不能绕过。

## 设置

在 DSH 的快捷键设置页可以搜索 `Switch to previous area`、`Switch to next area`、`Switch to previous tab`、`Switch to next tab`（中文界面为「切换到上一个区域」「切换到下一个区域」「切换到上一个标签页」「切换到下一个标签页」），也可以搜索 `sidebar`、`panel`、`conversation`，或按上面的命令 ID 修改或清除当前 profile 的绑定。

## 安装

在 DSH 的插件管理器中把本目录作为本地 bundle 安装即可。安装后 client 模块会立即加载并注册四条命令；卸载插件会同时撤掉四条命令和焦点观察器。

## 开发

```bash
node --test test/*.test.mjs
```
