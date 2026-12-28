import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

function loadPlugin() {
  let definition
  const window = { __ModuleLoader__: { load(value) { definition = value } } }
  new Function('window', source)(window)
  assert.equal(definition.id, 'dsh-area-tab-shortcuts')
  return definition.factory(() => { throw new Error('client factory must not require modules') })
}

function captureCommands(sessionId) {
  const plugin = loadPlugin()
  const commands = []
  const ctx = {
    locale: {
      register() { return () => {} },
      bind() { return (key) => key },
    },
    shortcuts: {
      register(command) { commands.push(command); return () => {} },
    },
    effect(callback) { callback(); return () => {} },
    sidebarRight: {
      mounted: { getSnapshot: () => sessionId },
      isExpanded: () => false,
      toggleExpanded() {},
    },
    layout: { toggleSidebar() {} },
    sessions: { binding: () => undefined },
    conversation: { input: { for: () => ({ focus() {} }) } },
  }
  plugin.apply(ctx)
  return commands
}

function test_plugin_module_exposes_area_tab_shortcuts_name() {
  const plugin = loadPlugin()
  assert.equal(plugin.name, 'dsh-area-tab-shortcuts')
  assert.equal(typeof plugin.apply, 'function')
  assert.deepEqual([...plugin.inject].sort(), ['conversation', 'layout', 'locale', 'sessions', 'shortcuts', 'sidebarRight'].sort())
}

test('test_plugin_module_exposes_area_tab_shortcuts_name', test_plugin_module_exposes_area_tab_shortcuts_name)

function test_apply_registers_four_global_commands_with_expected_defaults() {
  const commands = captureCommands()
  assert.deepEqual(commands.map((command) => command.id), ['area.previous', 'area.next', 'tab.previous', 'tab.next'])
  for (const command of commands) {
    assert.equal(typeof command.label(), 'string')
    assert.ok(command.label().length > 0)
    assert.deepEqual(command.modals, [])
  }

  const area = commands.filter((command) => command.id.startsWith('area.'))
  for (const command of area) assert.deepEqual(command.regions, ['page', 'editable', 'terminal'])
  for (const command of area) {
    assert.deepEqual(Object.keys(command.defaults).sort(), ['desktop:macos', 'desktop:windows'])
  }
  assert.deepEqual(commands[0].defaults['desktop:macos'], { code: 'BracketLeft', modifiers: ['primary', 'alt'] })
  assert.deepEqual(commands[1].defaults['desktop:macos'], { code: 'BracketRight', modifiers: ['primary', 'alt'] })
  assert.deepEqual(commands[0].defaults['desktop:windows'], { code: 'ArrowLeft', modifiers: ['alt'] })
  assert.deepEqual(commands[1].defaults['desktop:windows'], { code: 'ArrowRight', modifiers: ['alt'] })

  const tab = commands.filter((command) => command.id.startsWith('tab.'))
  for (const command of tab) assert.deepEqual(command.regions, ['page', 'editable', 'terminal'])
  for (const command of tab) {
    assert.equal(Object.hasOwn(command.defaults, 'web:linux'), false)
    for (const profile of ['desktop:macos', 'desktop:windows', 'desktop:linux', 'web:macos', 'web:windows']) {
      assert.deepEqual(command.defaults[profile].modifiers, ['primary', 'shift'])
    }
  }
  assert.equal(commands[2].defaults['desktop:macos'].code, 'BracketLeft')
  assert.equal(commands[3].defaults['desktop:windows'].code, 'BracketRight')
  assert.equal(commands[2].defaults['web:macos'].code, 'BracketLeft')
  assert.equal(commands[3].defaults['web:windows'].code, 'BracketRight')
}

test('test_apply_registers_four_global_commands_with_expected_defaults', test_apply_registers_four_global_commands_with_expected_defaults)

function test_area_commands_pass_on_editable_region() {
  const commands = captureCommands()
  for (const command of commands.filter((item) => item.id.startsWith('area.'))) {
    assert.deepEqual(command.resolve({ region: 'editable', target: null }), { status: 'pass' })
  }
}

test('test_area_commands_pass_on_editable_region', test_area_commands_pass_on_editable_region)

function test_area_commands_allow_composer_editable_and_pass_other_editables() {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const composerTarget = { closest: (selector) => (selector === '[data-composer-input]' ? {} : null) }
  const plainTarget = { closest: () => null }
  try {
    globalThis.document = { activeElement: null, querySelector: () => null }
    const commands = captureCommands('session-1')
    for (const command of commands.filter((item) => item.id.startsWith('area.'))) {
      assert.equal(command.resolve({ region: 'editable', target: composerTarget }).status, 'handled')
      assert.deepEqual(command.resolve({ region: 'editable', target: plainTarget }), { status: 'pass' })
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else Object.defineProperty(globalThis, 'document', previousDocument)
  }
}

test('test_area_commands_allow_composer_editable_and_pass_other_editables', test_area_commands_allow_composer_editable_and_pass_other_editables)

function test_step_index_wraps_in_both_directions() {
  const { stepIndex } = loadPlugin().testing
  assert.equal(stepIndex(0, 3, 1), 1)
  assert.equal(stepIndex(2, 3, 1), 0)
  assert.equal(stepIndex(0, 3, -1), 2)
  assert.equal(stepIndex(1, 2, -1), 0)
  assert.equal(stepIndex(-1, 3, 1), 0)
  assert.equal(stepIndex(-1, 3, -1), 2)
  assert.equal(stepIndex(0, 0, 1), -1)
}

test('test_step_index_wraps_in_both_directions', test_step_index_wraps_in_both_directions)

function test_area_of_classifies_the_three_top_level_columns() {
  const leftNode = { contains: (element) => element === leftChild }
  const centerNode = { contains: (element) => element === centerChild }
  const rightNode = { previousElementSibling: centerNode, contains: () => false }
  centerNode.previousElementSibling = leftNode
  const doc = {
    activeElement: null,
    querySelector: (selector) => (selector === '[data-rightbar-col]' ? rightNode : null),
  }
  const leftChild = { closest: () => null }
  const centerChild = { closest: () => null }
  const rightChild = { closest: () => rightNode }
  const { areaOf } = loadPlugin().testing
  assert.equal(areaOf(doc, leftChild), 'left')
  assert.equal(areaOf(doc, centerChild), 'conversation')
  assert.equal(areaOf(doc, rightChild), 'right')
  assert.equal(areaOf(doc, null), 'conversation')
}

test('test_area_of_classifies_the_three_top_level_columns', test_area_of_classifies_the_three_top_level_columns)

function test_focus_restorer_watches_rightbar_open_attribute() {
  assert.match(source, /attributeFilter: \['data-sidebar-right-open'\]/)
  assert.match(source, /wasExpanded && !expanded/)
  assert.match(source, /focusWasInRightArea/)
  assert.match(source, /ctx\.conversation\.input\.for\(binding\.ctx\)\.focus\(\)/)
}

test('test_focus_restorer_watches_rightbar_open_attribute', test_focus_restorer_watches_rightbar_open_attribute)

function test_focus_restorer_only_restores_after_right_area_focus_was_lost() {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const previousObserver = Object.getOwnPropertyDescriptor(globalThis, 'MutationObserver')
  const listeners = new Map()
  const rightElement = { closest: (selector) => (selector.includes('data-rightbar-col') ? rightElement : null) }
  const doc = {
    body: {},
    documentElement: {},
    activeElement: rightElement,
    querySelector: () => null,
    getElementById: () => null,
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: (type) => listeners.delete(type),
  }
  let observerCallback
  class FakeMutationObserver {
    constructor(callback) { observerCallback = callback }
    observe() {}
    disconnect() {}
  }
  let expanded = true
  let focusCount = 0
  const plugin = loadPlugin()
  const ctx = {
    locale: { register: () => () => {}, bind: () => (key) => key },
    shortcuts: { register: () => () => {} },
    effect: (callback) => { callback(); return () => {} },
    sidebarRight: {
      mounted: { getSnapshot: () => 'session-1' },
      isExpanded: () => expanded,
      toggleExpanded() {},
    },
    layout: { toggleSidebar() {} },
    sessions: { binding: () => ({ ctx: {} }) },
    conversation: { input: { for: () => ({ focus: () => { focusCount += 1 } }) } },
  }
  try {
    globalThis.document = doc
    globalThis.MutationObserver = FakeMutationObserver
    plugin.apply(ctx)
    listeners.get('focusin')({ target: rightElement })
    expanded = false
    doc.activeElement = doc.body
    observerCallback()
    assert.equal(focusCount, 1)

    focusCount = 0
    expanded = true
    observerCallback()
    listeners.get('focusin')({ target: doc.body })
    expanded = false
    doc.activeElement = doc.body
    observerCallback()
    assert.equal(focusCount, 0)
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else Object.defineProperty(globalThis, 'document', previousDocument)
    if (previousObserver === undefined) delete globalThis.MutationObserver
    else Object.defineProperty(globalThis, 'MutationObserver', previousObserver)
  }
}

test('test_focus_restorer_only_restores_after_right_area_focus_was_lost', test_focus_restorer_only_restores_after_right_area_focus_was_lost)
