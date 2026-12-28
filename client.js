/**
 * dsh-area-tab-shortcuts web client: keyboard commands for switching top-level
 * areas and the tabs inside the current area, plus conversation input focus
 * restoration after the right sidebar collapses.
 */

window.__ModuleLoader__.load({
  id: 'dsh-area-tab-shortcuts',
  factory() {
    'use strict'

    const NAME = 'dsh-area-tab-shortcuts'
    const NS = 'dshAreaTabShortcuts'
    const AREA_ORDER = ['left', 'conversation', 'right']
    const ALL_REGIONS = ['page', 'editable', 'terminal']
    const AREA_REGIONS = ALL_REGIONS
    const NOTICE_ID = 'dsh-area-tab-shortcuts-notice'
    let noticeTimer = null

    const EN = {
      'command.areaPrevious': 'Switch to previous area',
      'command.areaNext': 'Switch to next area',
      'command.tabPrevious': 'Switch to previous tab',
      'command.tabNext': 'Switch to next tab',
      'reason.noSession': 'No active session',
      'reason.noTabs': 'No other tab to switch to',
    }

    const ZH = {
      'command.areaPrevious': '切换到上一个区域',
      'command.areaNext': '切换到下一个区域',
      'command.tabPrevious': '切换到上一个标签页',
      'command.tabNext': '切换到下一个标签页',
      'reason.noSession': '当前没有活动会话',
      'reason.noTabs': '没有其他标签页可切换',
    }

    function isElement(value) {
      return value !== null && typeof value === 'object' && typeof value.closest === 'function'
    }

    /** Show a short-lived status notice for a blocked shortcut; the framework discards `reason`. */
    function showNotice(doc, message) {
      if (doc === undefined || doc === null || typeof doc.createElement !== 'function' || doc.body === null) return
      let notice = doc.getElementById(NOTICE_ID)
      if (notice === null) {
        notice = doc.createElement('div')
        notice.id = NOTICE_ID
        notice.setAttribute('role', 'status')
        notice.setAttribute('aria-live', 'polite')
        notice.style.cssText = 'position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:2147483647;'
          + 'padding:8px 14px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);'
          + 'background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:12px;'
          + 'line-height:18px;pointer-events:none;transition:opacity 150ms;opacity:0;'
        doc.body.appendChild(notice)
      }
      notice.textContent = message
      notice.style.opacity = '1'
      clearTimeout(noticeTimer)
      noticeTimer = setTimeout(() => {
        notice.style.opacity = '0'
        noticeTimer = setTimeout(() => { notice.remove() }, 150)
      }, 2200)
    }

    /** Locate the three top-level column elements from the rightbar anchor. */
    function columnElements(doc) {
      const right = doc.querySelector('[data-rightbar-col]')
      const center = right === null ? null : right.previousElementSibling
      const left = center === null ? null : center.previousElementSibling
      return { left, center, right }
    }

    /** Classify the focused element as one of the three top-level areas. */
    function areaOf(doc, target) {
      const element = isElement(target) ? target : doc.activeElement
      if (isElement(element)) {
        if (element.closest('[data-rightbar-col], [data-sidebar-right-session], [data-dockkit-pane], [data-dockkit-float]') !== null) {
          return 'right'
        }
        const columns = columnElements(doc)
        if (columns.left !== null && columns.left.contains(element)) return 'left'
      }
      return 'conversation'
    }

    /** Return the wrapped index after moving delta steps from index. */
    function stepIndex(index, length, delta) {
      if (length <= 0) return -1
      if (index < 0) return delta < 0 ? length - 1 : 0
      return (index + delta + length) % length
    }

    function conversationTabs(doc) {
      const roots = [...doc.querySelectorAll('[data-conversation-tabs]')]
      for (const root of roots) {
        if (root.closest('[hidden], [aria-hidden="true"]') !== null) continue
        const tabs = [...root.querySelectorAll('[role="tab"]')]
        if (tabs.length > 0) return tabs
      }
      return []
    }

    /** Pick the visible pane of one Session, preferring the target's pane then the active pane. */
    function visibleRightPane(doc, sessionId, target) {
      const panes = [...doc.querySelectorAll('[data-dockkit-pane], [data-dockkit-float]')].filter((pane) => {
        const owner = pane.closest('[data-sidebar-right-session]')
        return owner !== null && owner.dataset.sidebarRightSession === sessionId
          && pane.closest('[hidden], [aria-hidden="true"]') === null
          && (pane.hasAttribute('data-dockkit-float') || owner.hasAttribute('data-sidebar-right-open'))
      })
      const requested = isElement(target) ? target.closest('[data-dockkit-pane], [data-dockkit-float]') : null
      if (requested !== null && panes.includes(requested)) return requested
      return panes.find((pane) => pane.hasAttribute('data-dockkit-pane-active') || pane.hasAttribute('data-dockkit-float-active'))
        ?? panes[0] ?? null
    }

    function rightSidebarTabs(doc, ctx, target) {
      const sessionId = ctx.sidebarRight.mounted.getSnapshot()
      if (sessionId === undefined) return []
      const pane = visibleRightPane(doc, sessionId, target)
      if (pane === null) return []
      return [...pane.querySelectorAll('[role="tab"][data-dockkit-tab]')]
    }

    /** Return the keyboard focus to the current Session's composer with its previous caret. */
    function focusConversationInput(ctx) {
      const sessionId = ctx.sidebarRight.mounted.getSnapshot()
      if (sessionId === undefined) return false
      const binding = ctx.sessions.binding(sessionId)
      if (binding === undefined) return false
      try {
        ctx.conversation.input.for(binding.ctx).focus()
        return true
      } catch (error) {
        console.warn(NAME + ': could not focus the conversation input', error)
        return false
      }
    }

    function focusRightArea(ctx) {
      const doc = document
      const sessionId = ctx.sidebarRight.mounted.getSnapshot()
      if (sessionId === undefined) return false
      if (!ctx.sidebarRight.isExpanded()) ctx.sidebarRight.toggleExpanded()
      const pane = visibleRightPane(doc, sessionId, null)
      if (pane !== null) {
        pane.focus({ preventScroll: true })
        return true
      }
      const toggle = doc.querySelector('[data-sidebar-right-toggle]')
      if (toggle !== null && typeof toggle.focus === 'function') {
        toggle.focus({ preventScroll: true })
        return true
      }
      return false
    }

    function focusSidebarColumn(doc) {
      const column = columnElements(doc).left
      if (!isElement(column)) return false
      const candidate = column.querySelector('[aria-current="page"]')
        ?? column.querySelector('[data-sidebar-toggle]')
        ?? column.querySelector('button:not([disabled]), [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')
      if (candidate === null || candidate === undefined || typeof candidate.focus !== 'function') return false
      candidate.focus({ preventScroll: true })
      return true
    }

    function focusLeftArea(ctx) {
      const doc = document
      const frame = doc.querySelector('[data-sidebar-collapsed]')
      if (frame === null) return focusSidebarColumn(doc)
      ctx.layout.toggleSidebar()
      setTimeout(() => { focusSidebarColumn(doc) }, 0)
      return true
    }

    function switchArea(ctx, destination) {
      if (destination === 'left') return focusLeftArea(ctx)
      if (destination === 'right') return focusRightArea(ctx)
      return focusConversationInput(ctx)
    }

    function scheduleSelectedTabFocus(doc, area, ctx) {
      setTimeout(() => {
        const tabs = area === 'conversation' ? conversationTabs(doc) : rightSidebarTabs(doc, ctx, null)
        const selected = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true')
        if (selected !== undefined && typeof selected.focus === 'function') selected.focus({ preventScroll: true })
      }, 0)
    }

    function areaDefaults(direction) {
      const arrowCode = direction < 0 ? 'ArrowLeft' : 'ArrowRight'
      const bracketCode = direction < 0 ? 'BracketLeft' : 'BracketRight'
      return {
        'desktop:macos': { code: bracketCode, modifiers: ['primary', 'alt'] },
        'desktop:windows': { code: arrowCode, modifiers: ['alt'] },
      }
    }

    function tabDefaults(direction) {
      const code = direction < 0 ? 'BracketLeft' : 'BracketRight'
      return {
        'desktop:macos': { code, modifiers: ['primary', 'shift'] },
        'desktop:windows': { code, modifiers: ['primary', 'shift'] },
        'desktop:linux': { code, modifiers: ['primary', 'shift'] },
        'web:macos': { code, modifiers: ['primary', 'shift'] },
        'web:windows': { code, modifiers: ['primary', 'shift'] },
      }
    }

    function buildAreaCommand(ctx, t, direction) {
      const previous = direction < 0
      return {
        id: previous ? 'area.previous' : 'area.next',
        label: () => t(previous ? 'command.areaPrevious' : 'command.areaNext'),
        aliases: previous
          ? ['area', 'previous area', 'focus previous area', 'sidebar', 'panel', 'conversation', 'left sidebar', 'right sidebar']
          : ['area', 'next area', 'focus next area', 'sidebar', 'panel', 'conversation', 'left sidebar', 'right sidebar'],
        defaults: areaDefaults(direction),
        regions: AREA_REGIONS,
        modals: [],
        resolve(context) {
          // Desktop macOS/Windows priority bypasses the regions filter; only the conversation composer opts in.
          const inComposer = isElement(context.target) && context.target.closest('[data-composer-input]') !== null
          if (context.region === 'editable' && !inComposer) return { status: 'pass' }
          const doc = document
          const current = areaOf(doc, context.target)
          const destination = AREA_ORDER[(AREA_ORDER.indexOf(current) + direction + AREA_ORDER.length) % AREA_ORDER.length]
          if (destination === 'right' && ctx.sidebarRight.mounted.getSnapshot() === undefined) {
            showNotice(doc, t('reason.noSession'))
            return { status: 'blocked', reason: t('reason.noSession') }
          }
          return { status: 'handled', run: () => { switchArea(ctx, destination) } }
        },
      }
    }

    function buildTabCommand(ctx, t, direction) {
      const previous = direction < 0
      return {
        id: previous ? 'tab.previous' : 'tab.next',
        label: () => t(previous ? 'command.tabPrevious' : 'command.tabNext'),
        aliases: previous
          ? ['tab', 'previous tab', 'switch tab', 'switch to previous tab', 'previous view', 'previous conversation tab', 'previous sidebar tab']
          : ['tab', 'next tab', 'switch tab', 'switch to next tab', 'next view', 'next conversation tab', 'next sidebar tab'],
        defaults: tabDefaults(direction),
        regions: ALL_REGIONS,
        modals: [],
        resolve(context) {
          const doc = document
          const area = areaOf(doc, context.target)
          if (area === 'left') {
            showNotice(doc, t('reason.noTabs'))
            return { status: 'blocked', reason: t('reason.noTabs') }
          }
          const tabs = area === 'conversation' ? conversationTabs(doc) : rightSidebarTabs(doc, ctx, context.target)
          if (tabs.length < 2) {
            showNotice(doc, t('reason.noTabs'))
            return { status: 'blocked', reason: t('reason.noTabs') }
          }
          const currentIndex = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true')
          const target = tabs[stepIndex(currentIndex, tabs.length, direction)]
          if (target === undefined) {
            showNotice(doc, t('reason.noTabs'))
            return { status: 'blocked', reason: t('reason.noTabs') }
          }
          return {
            status: 'handled',
            run: () => {
              target.focus({ preventScroll: true })
              target.click()
              scheduleSelectedTabFocus(doc, area, ctx)
            },
          }
        },
      }
    }

    /**
     * Restore composer focus when an expanded right sidebar becomes collapsed:
     * the sidebar's own keyboard path returns no focus target for that direction.
     */
    function installFocusRestorer(ctx) {
      if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {}
      const doc = document
      let wasExpanded = ctx.sidebarRight.isExpanded()
      let wasSession = ctx.sidebarRight.mounted.getSnapshot()
      let focusWasInRightArea = areaOf(doc, doc.activeElement) === 'right'
      const onFocusIn = (event) => {
        focusWasInRightArea = areaOf(doc, event.target) === 'right'
      }
      const observer = new MutationObserver(() => {
        const expanded = ctx.sidebarRight.isExpanded()
        const session = ctx.sidebarRight.mounted.getSnapshot()
        if (wasExpanded && !expanded && focusWasInRightArea && session === wasSession) {
          const active = doc.activeElement
          const lost = active === null || active === doc.body || active === doc.documentElement || active.isConnected === false
          if (lost) focusConversationInput(ctx)
        }
        wasExpanded = expanded
        wasSession = session
        if (!expanded) focusWasInRightArea = false
      })
      observer.observe(doc.documentElement, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-sidebar-right-open'],
      })
      doc.addEventListener('focusin', onFocusIn, true)
      return () => {
        observer.disconnect()
        doc.removeEventListener('focusin', onFocusIn, true)
      }
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), NAME + ': locale')
      ctx.effect(() => ctx.shortcuts.register(buildAreaCommand(ctx, t, -1)), NAME + ': area previous')
      ctx.effect(() => ctx.shortcuts.register(buildAreaCommand(ctx, t, 1)), NAME + ': area next')
      ctx.effect(() => ctx.shortcuts.register(buildTabCommand(ctx, t, -1)), NAME + ': tab previous')
      ctx.effect(() => ctx.shortcuts.register(buildTabCommand(ctx, t, 1)), NAME + ': tab next')
      ctx.effect(() => installFocusRestorer(ctx), NAME + ': focus restoration')
    }

    return {
      name: NAME,
      inject: ['shortcuts', 'locale', 'layout', 'sessions', 'conversation', 'sidebarRight'],
      apply,
      testing: { AREA_ORDER, areaOf, stepIndex, conversationTabs },
    }
  },
})
