const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');

const source = fs.readFileSync(path.join(__dirname, '../src/components/asset-manager/CategorySelect.tsx'), 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Exercise the dropdown callbacks with local hook state and a mocked API.
function setup(kind = 'HARDWARE', failure = null) {
  const state = [];
  let cursor = 0;
  let value = 'existing';
  let posted;
  let invalidated;
  const Dialog = () => null;
  const mocks = {
    react: { ...React, useEffect() {}, useId: () => 'test', useRef: () => ({ current: null }), useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (next) => { state[index] = next; }];
    } },
    '@tanstack/react-query': { useQueryClient: () => ({ invalidateQueries: (query) => { invalidated = query; } }) },
    '@/services/api/asset.api': { useCreateAssetCategoryMutation: () => [(body) => ({ unwrap: async () => {
      posted = body;
      if (failure) throw failure;
      return { id: 'new-category', ...body };
    } }), { isLoading: false }] },
    '@/types/systems': { apiErrorMessage: (error) => error.data.message },
    '@/simple/kit': { SELECT: 'select' },
    '@/simple/look': { sentence: (name) => name },
    '@/components/ui/button': { Button: 'button' },
    '@/components/ui/input': { Input: 'input' },
    '@/components/ui/label': { Label: 'label' },
    '@/components/ui/textarea': { Textarea: 'textarea' },
    '@/components/ui/toast': { toast: { add() {} } },
    '@/components/ui/dialog': { Dialog, DialogContent: 'div', DialogDescription: 'p', DialogFooter: 'footer', DialogHeader: 'header', DialogTitle: 'h2' },
  };
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', js)(mod.exports, (name) => mocks[name] ?? require(name), mod);
  function render() {
    cursor = 0;
    return mod.exports.CategorySelect({ kind, categories: [{ id: 'existing', name: 'Existing' }], value, onChange: (next) => { value = next; }, empty: 'Select a category' });
  }
  return { Dialog, render, value: () => value, posted: () => posted, invalidated: () => invalidated };
}

function find(node, predicate) {
  if (Array.isArray(node)) return node.map((child) => find(child, predicate)).find(Boolean);
  if (!React.isValidElement(node)) return undefined;
  return predicate(node) ? node : find(node.props.children, predicate);
}

test('add category action creates a category of the current kind, selects it and refreshes metadata', async () => {
  for (const kind of ['HARDWARE', 'SOFTWARE']) {
    const screen = setup(kind);
    let tree = screen.render();
    const select = find(tree, (node) => node.type === 'select');
    assert.ok(find(select, (node) => node.type === 'option' && node.props.children === '+ Add category'));
    select.props.onChange({ target: { value: '__add_category__' } });
    tree = screen.render();
    assert.equal(screen.value(), 'existing');
    assert.equal(find(tree, (node) => node.type === screen.Dialog).props.open, true);
    find(tree, (node) => node.type === 'input').props.onChange({ target: { value: ' New category ' } });
    tree = screen.render();
    let stopped = false;
    await find(tree, (node) => node.type === 'form').props.onSubmit({ preventDefault() {}, stopPropagation() { stopped = true; } });
    assert.equal(stopped, true);
    assert.deepEqual(screen.posted(), { name: 'New category', description: null, type: kind, isActive: true });
    assert.equal(screen.value(), 'new-category');
    assert.deepEqual(screen.invalidated(), { queryKey: ['simple', '/simple/meta'] });
    tree = screen.render();
    assert.equal(find(tree, (node) => node.type === screen.Dialog).props.open, false);
    assert.ok(find(tree, (node) => node.type === 'option' && node.props.value === 'new-category'));
  }
});

test('cancel or a failed creation leaves the selected category unchanged', async () => {
  const screen = setup('HARDWARE', { data: { message: 'Category already exists' } });
  const open = () => find(screen.render(), (node) => node.type === 'select').props.onChange({ target: { value: '__add_category__' } });
  open();
  find(screen.render(), (node) => node.type === 'button' && node.props.children === 'Cancel').props.onClick();
  assert.equal(screen.value(), 'existing');
  assert.equal(screen.posted(), undefined);
  open();
  find(screen.render(), (node) => node.type === 'input').props.onChange({ target: { value: 'Duplicate' } });
  await find(screen.render(), (node) => node.type === 'form').props.onSubmit({ preventDefault() {}, stopPropagation() {} });
  const tree = screen.render();
  assert.equal(screen.value(), 'existing');
  assert.equal(find(tree, (node) => node.type === screen.Dialog).props.open, true);
  assert.equal(find(tree, (node) => node.props.role === 'alert').props.children, 'Category already exists');
});
