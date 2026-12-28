# 输入框聚焦时 Option+Right 被吞掉的调研

> **历史记录（已完成）**：本文记录改动前的调研。此后 area 快捷键按方案 A 实装：macOS 默认键改为
> `Option+Command+[` / `Option+Command+]`，`buildAreaCommand.resolve` 仅对 conversation composer
> （`[data-composer-input]`）的 editable 放行。文中的默认值与 `client.js` 行号描述的是改动前状态。

（源码调研，未做真实按键验证。）

## 结论

当前这条链里并没有一个「输入框的 keydown handler 没收了 Option+Right」的本地拦截。
真正把它吞掉的是 **Electron 主进程的桌面快捷键优先级拦截**，再加上插件自己在
`buildAreaCommand.resolve` 里对 `editable` 的 `pass` 早退。

在 desktop macOS / Windows 上，只要一条绑定是生效的 application shortcut，主进程
就会在 `before-input-event` 里先 `event.preventDefault()`，再通过 IPC 发给渲染端。
渲染端拿到 `context.region = 'editable'` 后，插件 `client.js:225` 的
`if (context.region === 'editable') return { status: 'pass' }` 让命令直接 pass：
**原生按词移动被主进程挡掉，区域切换又不执行 → 按键被完全吞掉。**

## 事件链（desktop:macos）

1. `app.asar/lib/main.js:26151`：`priority = keys.has(key)`。`keys` 是所有生效绑定
   （`effectiveShortcuts` 的 rows，含区域的默认绑定），**没有 region 概念**。
2. `main.js:26158-26159`：`if (!priority && (main || !match)) return; event.preventDefault()`。
   `priority` 为 true 时即使主 frame 也会走到 `event.preventDefault()`，随后
   `main.js:26173-26184` 把 `{ kind: 'keyboard', code: 'ArrowRight', alt: true, ... }`
   发给渲染端。Electron 文档：`before-input-event` 里 `preventDefault()` 会阻止页面的
   keydown/keyup 事件。因此页面根本收不到这个 keydown，捕获监听也没有用。
3. `dsh-client-shortcuts/src/client/native.ts:20-31`：从 `document.activeElement` 计算
   `region`（`:26`，焦点元素匹配 `[contenteditable="true"]` → `'editable'`），并以
   `dispatch({...}, context, () => {})` 进入 `ShortcutRegistry.dispatch`（`:30`）。
4. `dsh-client-shortcuts/src/client/registry.ts:161-162`：`priority = runtime === 'desktop'
   && (platform === 'windows' || platform === 'macos')`，为 true 时 **不检查
   `command.regions`**；`:173` 调 `command.resolve(context)`。
5. 插件 `client.js:225`：`if (context.region === 'editable') return { status: 'pass' }`
   → `registry.ts:174` 直接 return pass，`:177` 的 `run()` 不会执行。`consume` 是
   `() => {}`（native.ts:30），主进程已经替它 preventDefault 了。

旁证：`dsh-client-shortcuts/src/client/dom.ts:91` 有 `if (native) return`，desktop
macOS/Windows 的可配置命令根本不走 window bubble 的 `shortcuts.dispatch`；只有 native
input 才驱动（该包 README 也写明 "All effective bindings ... take priority over native
actions, editors ..."）。`dsh-client-ui-conversation` 的 Lexical keymap 也没有
`alt + ArrowRight` 分支（`keymap.ts` 的 altKey 条件都不命中 ArrowRight，也没有
preventDefault）；`DraftEditor.tsx:59` 的 `onKeyDown` 只在 `workspaceTrigger` 时传入。

## 有没有办法「突破」

有，但要在命令的 `resolve` 层放行，不能靠 DOM capture：

- **A（推荐，最小改动）**：`buildAreaCommand.resolve` 开头改为只拦住非 composer 的
  editable，同时让非 priority 路径也能进入 resolve（把 area 的 `regions` 扩到含
  `editable`，或重新用 `ALL_REGIONS`）：

  ```js
  const target = context.target
  const inComposer = isElement(target) && target.closest('[data-composer-input]') !== null
  if (context.region === 'editable' && !inComposer) return { status: 'pass' }
  ```

  composer 的 contenteditable 根节点由 `ComposerContentEditable.tsx` 打上
  `data-composer-input`（且 `contenteditable=true`），`document.activeElement` 就是它；
  `closest` 也能覆盖 Lexical 内部的目标。desktop priority 路径本来不查 regions，
  guard 改完后 `resolve` 就能 `{status:'handled'}` → `consume()` → `switchArea`。
- **B（不推荐）**：直接删掉整个 `editable` 早退。所有输入框都会切 area，会抢文本编辑
  （上一轮 reviewer 的 major）。在没有 A 的精确范围时不要这么做。
- **C**：换一条不占用文本编辑语义的专用组合键。但只要是生效绑定，desktop main 仍然
  先拦截，只是在 composer 里不会和 Option+←/→ 的按词移动冲突。
- **D（无效）**：`window.addEventListener('keydown', ..., true)` 的 capture 监听：
  desktop macOS/Windows 上主进程已 `preventDefault`，页面 keydown 根本不发。
  只有 web 的 DOM 路径（`dom.ts:100`）才可能抢跑，但 web 没有 area 默认绑定。
  `window.dshDesktop.keyboard.subscribe` 旁路能看到 native input，但要复制匹配/设置
  逻辑并绕开冲突与自定义绑定，不推荐。

关键取舍：**desktop 的生效绑定无法和原生文本编辑共存**。同一个 chord 要么由插件
`resolve` 处理并切换 area，要么不要绑定它。A 的代价是 conversation 输入框里的
Option+←/→ 不再按词移动（当前其实已经被吞掉——README 第 14 行「仍是按词移动光标」
的说法与这条 main 路径不符，需要一并改）。若想「输入框里仍按词移动」，只能放弃
这个默认绑定（换专用键）；不能两全。
