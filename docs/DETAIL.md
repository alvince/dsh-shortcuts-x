# X Shortcuts

这个插件给 DSH 的 Web 界面加了两组命令，并在右侧边栏收起时恢复对话输入框焦点。

## 切换区域

`area.previous` / `area.next` 按「左侧边栏 → 对话 → 右侧边栏」的顺序移动焦点并首尾循环。目标区域折叠时会先展开；对话区落到当前会话的输入框，左侧边栏落到当前导航项，右侧边栏落到当前活动的面板。它们在 page、terminal 与对话输入框（`[data-composer-input]`）生效，其它可编辑输入框不接管。

默认绑定：桌面 macOS 的 `Option+Command+[` / `Option+Command+]`，桌面 Windows 的 `Alt+←` / `Alt+→`。其它 profile 没有默认绑定。

## 切换当前区域的标签页

`tab.previous` / `tab.next` 在当前区域内循环切换可见标签页：对话区是标题栏下的页签（Chat、Trajectory、Git 等），右侧边栏是面板顶部的 tab 条。没有标签页或不足两个时命令会被阻止，并在页面底部短暂显示提示。

默认绑定：macOS 的 `Command+Shift+[` / `Command+Shift+]`，Windows 和 Linux 的 `Ctrl+Shift+[` / `Ctrl+Shift+]`。它适用于桌面 macOS、Windows、Linux 和 Web 的 macOS、Windows；Web 的 Linux profile 不允许方括号组合，不提供默认值。

## 右侧边栏收起后的焦点

右侧边栏展开后被收起（包括 DSH 自带的 `sidebar.right.toggle`）时，原来位于侧栏内的焦点会被清到 `document.body`。插件观察到 `[data-sidebar-right-open]` 的「展开 → 收起」、收起前焦点位于右侧边栏内且焦点确实丢失时，会把当前会话的输入框重新聚焦，并恢复上次的光标位置；其它来源的收起或焦点在别处时不会打扰。
