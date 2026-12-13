// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { activeFormDraft, trackMaintenanceDrafts } from './maintenance';
let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  document.body.replaceChildren();
});
test('unsubmitted parameters block maintenance; submission and failed submission have distinct states', () => {
  document.body.innerHTML = '<form><input /><button>Submit</button></form>';
  dispose = trackMaintenanceDrafts(document);
  const form = document.querySelector('form')!,
    input = document.querySelector('input')!;
  input.focus();
  input.value = 'pending';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  expect(form.dataset.cinnaDirty).toBe('true');
  const failed = activeFormDraft();
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  expect(form.dataset.cinnaDirty).toBeUndefined();
  failed();
  expect(form.dataset.cinnaDirty).toBe('true');
  form.reset();
  expect(form.dataset.cinnaDirty).toBeUndefined();
});
test('a failure after navigation does not revive a disconnected draft', () => {
  document.body.innerHTML = '<form><input /></form>';
  const input = document.querySelector('input')!;
  input.focus();
  const failed = activeFormDraft();
  document.body.replaceChildren();
  failed();
  expect(document.querySelector('[data-cinna-dirty]')).toBeNull();
});
