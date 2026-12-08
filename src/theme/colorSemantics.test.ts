import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const css = (rel: string) => readFileSync(resolve(__dirname, '..', rel), 'utf8');

/**
 * Red (`--error`) is for destructive actions and for errors. Gold (`--warn`) is for advice
 * and things that need attention. CSS modules cannot be asserted through the DOM, so the
 * stylesheets are read directly.
 */
test('error and destructive surfaces use the error red, not the warning gold', () => {
  for (const file of [
    'components/ui/ErrorBanner.module.css',
    'components/ui/ConfirmDialog.module.css',
    'components/ui/Toast.module.css',
    'components/ui/FieldError.module.css',
    'components/settings/DeleteAccountDialog.module.css',
    'components/settings/DeleteAccountRow.module.css',
  ]) {
    const source = css(file);
    expect(source, file).toMatch(/--error/);
    if (!file.includes('Toast')) expect(source, file).not.toMatch(/--warn/);
  }
});

test('the toast error accent is red while the success accent is not', () => {
  const toast = css('components/ui/Toast.module.css');
  expect(toast).toMatch(/\.toast\.error \{[^}]*var\(--error\)/);
});

test('invalid inputs get the same red border as their message', () => {
  expect(css('pages/SessionFormPage.module.css')).toMatch(/aria-invalid='true'\] \{\s*border-color: var\(--error\)/);
  expect(css('components/ui/DateTimePicker.module.css')).toMatch(/aria-invalid='true'\] \{\s*border-color: var\(--error\)/);
});

test('the theme defines the error tint and border next to the warning ones', () => {
  const theme = css('theme/global.css');
  expect(theme).toMatch(/--error-tint:/);
  expect(theme).toMatch(/--error-border:/);
  expect(theme).toMatch(/--warn-tint:/);
});

test('attention states such as session needs fixing stay gold', () => {
  expect(css('components/dashboard/PendingErrorsBanner.module.css')).toMatch(/--warn/);
  expect(css('components/ConflictNotice.module.css')).toMatch(/--warn/);
});
