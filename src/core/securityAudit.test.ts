import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import {
  ALLOWED_ALERT_LEVELS,
  ALLOWED_VESSEL_STATUSES,
  isPathConfinedToBase,
  sanitizeBoundedString,
  scanSourceTextForBackdoors,
} from './securityAudit';

test('sanitizeBoundedString rejects non-strings, strips null bytes, and caps length', () => {
  assert.equal(sanitizeBoundedString(null, 50), null);
  assert.equal(sanitizeBoundedString(12345, 50), null);
  assert.equal(sanitizeBoundedString('   ', 50), null);
  assert.equal(sanitizeBoundedString('hello\0world', 50), 'helloworld');
  assert.equal(sanitizeBoundedString('abcdef', 3), 'abc');
});

test('isPathConfinedToBase blocks directory traversal attempts', () => {
  const base = path.resolve('/app/workspace/data');
  assert.equal(isPathConfinedToBase(base, path.join(base, 'state.json')), true);
  assert.equal(isPathConfinedToBase(base, path.resolve(base, '../../etc/passwd')), false);
  assert.equal(isPathConfinedToBase(base, '/app/workspace/data-evil/state.json'), false);
});

test('scanSourceTextForBackdoors detects forbidden patterns and clears clean code', () => {
  const cleanCode = `export function hello(name: string) { return 'Hi ' + name; }`;
  assert.equal(scanSourceTextForBackdoors('clean.ts', cleanCode).length, 0);

  const suspiciousCode = [
    'const x = eval(userInput);',
    'const y = new Function("return 1");',
    'import { execSync } from "child_process";',
    '<div dangerouslySetInnerHTML={{ __html: bad }} />',
    'const key = "AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ123456";',
  ].join('\n');

  const findings = scanSourceTextForBackdoors('bad.ts', suspiciousCode);
  assert.equal(findings.length >= 5, true);
});

test('allowlists only permit valid alert levels and vessel statuses', () => {
  assert.equal(ALLOWED_ALERT_LEVELS.has('PEŁNA_MOBILIZACJA'), true);
  assert.equal(ALLOWED_ALERT_LEVELS.has('INVALID' as never), false);
  assert.equal(ALLOWED_VESSEL_STATUSES.has('AKTYWNY_W_MISJI'), true);
  assert.equal(ALLOWED_VESSEL_STATUSES.has('HACKED' as never), false);
});
