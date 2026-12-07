import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addVaultItemToState,
  buildVaultContextForAi,
  createDefaultOperatorVaultState,
  getVaultCategoryCounts,
  inferCategoryFromText,
  normalizeVaultTags,
  parseImportedTextFile,
  removeVaultItemFromState,
  updateVaultItemInState,
  validateBase64ImagePayload,
} from './operatorVault';

test('createDefaultOperatorVaultState initializes clean local-only v3.0.0 vault without fabricated cloud items', () => {
  const now = '2026-12-06T16:00:00.000Z';
  const vault = createDefaultOperatorVaultState(now);
  assert.equal(vault.version, '3.0.0');
  assert.equal(vault.cloudSyncEnabled, false);
  assert.equal(vault.googleAccountReference, 'u6930438163@gmail.com');
  assert.equal(vault.items.length, 0);
});

test('add, update, count, summarize, and remove vault items deterministically', () => {
  const now = '2026-12-06T16:00:00.000Z';
  let vault = createDefaultOperatorVaultState(now);

  vault = addVaultItemToState(
    vault,
    {
      id: 'v-os-1',
      category: 'OS_SYSTEM',
      title: 'NovaKernel OS',
      content: 'Autorski system operacyjny z mikrojądrem w Rust.',
      tags: ['OS', 'Rust'],
      sourceLabel: 'Wpis operatora',
      osMeta: { baseDistro: 'Custom Microkernel', versionLabel: '1.2' },
      createdAt: now,
      updatedAt: now,
    },
    now
  );
  vault = addVaultItemToState(
    vault,
    {
      id: 'v-idea-1',
      category: 'IDEA',
      title: 'Kwantowy Mesh v4',
      content: 'Pomysł na rozproszony routing bez serwera centralnego.',
      tags: ['Sieć'],
      sourceLabel: 'Wpis operatora',
      createdAt: now,
      updatedAt: now,
    },
    now
  );

  const counts = getVaultCategoryCounts(vault);
  assert.equal(counts.OS_SYSTEM, 1);
  assert.equal(counts.IDEA, 1);
  assert.equal(counts.PROJECT, 0);

  const aiCtx = buildVaultContextForAi(vault);
  assert.match(aiCtx, /NovaKernel OS/);
  assert.match(aiCtx, /Kwantowy Mesh v4/);

  const updatedRes = updateVaultItemInState(
    vault,
    'v-os-1',
    { title: 'NovaKernel OS v2', tags: ['OS', 'Rust', 'v2'] },
    '2026-12-06T16:05:00.000Z'
  );
  assert.equal(updatedRes.updated?.title, 'NovaKernel OS v2');
  assert.equal(updatedRes.nextVault.items.find((i) => i.id === 'v-os-1')?.tags.length, 3);

  const removedRes = removeVaultItemFromState(updatedRes.nextVault, 'v-idea-1', '2026-12-06T16:06:00.000Z');
  assert.equal(removedRes.removed?.id, 'v-idea-1');
  assert.equal(removedRes.nextVault.items.length, 1);
});

test('parseImportedTextFile parses Google Keep Takeout JSON and infers categories accurately', () => {
  const keepJson = JSON.stringify({
    title: 'Architektura mojego Linuxa',
    textContent: 'System operacyjny oparty o Debian i własny kernel RT.',
    listContent: [
      { text: 'Moduł sieciowy', isChecked: true },
      { text: 'Warstwa SI', isChecked: false },
    ],
    labels: [{ name: 'OS' }, { name: 'Linux' }],
  });

  const parsed = parseImportedTextFile('keep_note_1.json', keepJson);
  assert.ok(parsed);
  assert.equal(parsed.title, 'Architektura mojego Linuxa');
  assert.equal(parsed.category, 'OS_SYSTEM');
  assert.match(parsed.content, /\[x\] Moduł sieciowy/);
  assert.ok(parsed.tags.includes('Google Keep'));
  assert.ok(parsed.tags.includes('Linux'));

  assert.equal(inferCategoryFromText('pomysl_silnik.md', 'Nowy pomysł na silnik'), 'IDEA');
  assert.deepEqual(normalizeVaultTags('AI, Linux, AI,  Shadow '), ['AI', 'Linux', 'Shadow']);
});

test('validateBase64ImagePayload accepts valid PNG magic bytes and rejects spoofed payloads', () => {
  // Valid 1x1 transparent PNG
  const validPngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const ok = validateBase64ImagePayload(validPngDataUrl);
  assert.ok(ok);
  assert.equal(ok.mimeType, 'image/png');
  assert.equal(ok.ext, '.png');

  // Spoofed PNG header with plain ASCII text
  const fakePng = `data:image/png;base64,${Buffer.from('not a real png').toString('base64')}`;
  assert.equal(validateBase64ImagePayload(fakePng), null);

  // Disallowed SVG MIME type
  const svgPayload = `data:image/svg+xml;base64,${Buffer.from('<svg></svg>').toString('base64')}`;
  assert.equal(validateBase64ImagePayload(svgPayload), null);
});
