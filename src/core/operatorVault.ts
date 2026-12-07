import type {
  OperatorVaultCategory,
  OperatorVaultItem,
  OperatorVaultState,
} from '../types/systemState';

export const ALLOWED_VAULT_CATEGORIES = new Set<OperatorVaultCategory>([
  'PROJECT',
  'IDEA',
  'OS_SYSTEM',
  'NOTE',
  'PHOTO',
]);

export const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

export const MAX_VAULT_ITEMS = 250;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024; // 6 MB

export const VAULT_CATEGORY_LABELS: Record<OperatorVaultCategory, string> = {
  PROJECT: 'Projekt',
  IDEA: 'Pomysł',
  OS_SYSTEM: 'System OS',
  NOTE: 'Notatka',
  PHOTO: 'Zdjęcie',
};

export function createDefaultOperatorVaultState(nowIso: string): OperatorVaultState {
  return {
    version: '3.0.0',
    ownerLabel: 'Mateusz Mitek',
    googleAccountReference: 'u6930438163@gmail.com',
    cloudSyncEnabled: false,
    syncNotice:
      'Tryb w 100% lokalny (połączenie chmurowe Google Drive/Docs wyłączone). Możesz dodawać wpisy ręcznie lub importować pliki, zdjęcia oraz eksporty Google Takeout / Keep (JSON, MD, TXT, PNG/JPG) bezpośrednio z dysku.',
    lastUpdatedAt: nowIso,
    items: [],
  };
}

export function normalizeVaultTags(rawTags: unknown): string[] {
  const list: string[] = [];
  if (Array.isArray(rawTags)) {
    for (const entry of rawTags) {
      if (typeof entry === 'string') {
        const cleaned = entry.replace(/\0/g, '').trim().slice(0, 32);
        if (cleaned) list.push(cleaned);
      }
    }
  } else if (typeof rawTags === 'string') {
    for (const part of rawTags.split(',')) {
      const cleaned = part.replace(/\0/g, '').trim().slice(0, 32);
      if (cleaned) list.push(cleaned);
    }
  }
  return Array.from(new Set(list)).slice(0, 12);
}

export function sanitizeVaultCategory(raw: unknown): OperatorVaultCategory | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase() as OperatorVaultCategory;
  return ALLOWED_VAULT_CATEGORIES.has(upper) ? upper : null;
}

export function inferCategoryFromText(fileName: string, content: string): OperatorVaultCategory {
  const combined = `${fileName} ${content.slice(0, 600)}`.toLowerCase();
  if (/\.(png|jpe?g|webp|gif)$/i.test(fileName)) return 'PHOTO';
  if (/(system operacyjny|distro|kernel|linux|debian|arch|ubuntu|iso|bootloader|systemd|os_system)/.test(combined)) {
    return 'OS_SYSTEM';
  }
  if (/(pomys[łl]|idea|koncepcj|burza m[óo]zg|brainstorm|wizj)/.test(combined)) {
    return 'IDEA';
  }
  if (/(projekt|project|repo|aplikacj|architektur|roadmap|kod|src\/|package\.json)/.test(combined)) {
    return 'PROJECT';
  }
  return 'NOTE';
}

export interface ParsedImportedFile {
  title: string;
  content: string;
  category: OperatorVaultCategory;
  tags: string[];
  sourceLabel: string;
}

/**
 * Parses a local uploaded text/Markdown/code/Google Keep Takeout JSON file into a Vault item.
 */
export function parseImportedTextFile(
  fileName: string,
  rawText: string,
  explicitCategory?: OperatorVaultCategory | null
): ParsedImportedFile | null {
  const cleanName = fileName.replace(/[^\p{L}\p{N}._\- ]/gu, '').trim().slice(0, 120);
  const text = rawText.replace(/\0/g, '').trim();
  if (!cleanName && !text) return null;

  const baseTitle = cleanName.replace(/\.[^.]+$/, '') || 'Zaimportowany wpis';

  // Support Google Keep Takeout JSON format: { title, textContent, listContent, labels, isTrashed }
  if (cleanName.toLowerCase().endsWith('.json')) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        (typeof parsed.textContent === 'string' || Array.isArray(parsed.listContent))
      ) {
        const keepTitle =
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim().slice(0, 140)
            : baseTitle;
        let keepBody = typeof parsed.textContent === 'string' ? parsed.textContent.trim() : '';
        if (Array.isArray(parsed.listContent)) {
          const checklist = parsed.listContent
            .map((entry) => {
              if (!entry || typeof entry !== 'object') return null;
              const rec = entry as Record<string, unknown>;
              const itemText = typeof rec.text === 'string' ? rec.text.trim() : '';
              if (!itemText) return null;
              return `${rec.isChecked ? '[x]' : '[ ]'} ${itemText}`;
            })
            .filter(Boolean)
            .join('\n');
          if (checklist) {
            keepBody = keepBody ? `${keepBody}\n\n${checklist}` : checklist;
          }
        }
        const keepTags = Array.isArray(parsed.labels)
          ? parsed.labels
              .map((l) => (l && typeof l === 'object' ? (l as Record<string, unknown>).name : l))
              .filter((x): x is string => typeof x === 'string')
          : [];
        const finalContent = (keepBody || '(Pusta notatka Google Keep)').slice(0, 16000);
        return {
          title: keepTitle,
          content: finalContent,
          category: explicitCategory || inferCategoryFromText(keepTitle, finalContent),
          tags: normalizeVaultTags(['Google Keep', ...keepTags]),
          sourceLabel: `Import Google Takeout (${cleanName})`,
        };
      }
    } catch {
      // Fall back to plain text JSON import
    }
  }

  const boundedContent = text.slice(0, 16000);
  if (!boundedContent) return null;

  return {
    title: baseTitle.slice(0, 140),
    content: boundedContent,
    category: explicitCategory || inferCategoryFromText(cleanName, boundedContent),
    tags: normalizeVaultTags([cleanName.split('.').pop()?.toUpperCase() || 'PLIK']),
    sourceLabel: `Import lokalny (${cleanName})`,
  };
}

export function validateBase64ImagePayload(
  dataUrl: string
): { mimeType: string; ext: string; buffer: Buffer } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1];
  const ext = ALLOWED_IMAGE_MIME_TYPES[mimeType];
  if (!ext) return null;

  const base64Data = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) return null;

  // Magic-byte verification so non-image payloads cannot spoof MIME headers
  const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isGif = buffer.length >= 4 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (mimeType === 'image/png' && !isPng) ||
    (mimeType === 'image/jpeg' && !isJpeg) ||
    (mimeType === 'image/gif' && !isGif) ||
    (mimeType === 'image/webp' && !isWebp)
  ) {
    return null;
  }

  return { mimeType, ext, buffer };
}

export function addVaultItemToState(
  vault: OperatorVaultState | undefined,
  item: OperatorVaultItem,
  nowIso: string
): OperatorVaultState {
  const base = vault ? { ...vault, items: [...vault.items] } : createDefaultOperatorVaultState(nowIso);
  const nextItems = [item, ...base.items].slice(0, MAX_VAULT_ITEMS);
  return {
    ...base,
    version: '3.0.0',
    lastUpdatedAt: nowIso,
    items: nextItems,
  };
}

export function updateVaultItemInState(
  vault: OperatorVaultState | undefined,
  id: string,
  patch: Partial<Pick<OperatorVaultItem, 'title' | 'content' | 'category' | 'tags' | 'osMeta'>>,
  nowIso: string
): { nextVault: OperatorVaultState; updated: OperatorVaultItem | null } {
  const base = vault ? { ...vault, items: [...vault.items] } : createDefaultOperatorVaultState(nowIso);
  let updated: OperatorVaultItem | null = null;
  const nextItems = base.items.map((item) => {
    if (item.id !== id) return item;
    updated = {
      ...item,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
      ...(patch.osMeta !== undefined ? { osMeta: patch.osMeta } : {}),
      updatedAt: nowIso,
    };
    return updated;
  });
  return {
    nextVault: {
      ...base,
      version: '3.0.0',
      lastUpdatedAt: updated ? nowIso : base.lastUpdatedAt,
      items: nextItems,
    },
    updated,
  };
}

export function removeVaultItemFromState(
  vault: OperatorVaultState | undefined,
  id: string,
  nowIso: string
): { nextVault: OperatorVaultState; removed: OperatorVaultItem | null } {
  const base = vault ? { ...vault, items: [...vault.items] } : createDefaultOperatorVaultState(nowIso);
  const removed = base.items.find((item) => item.id === id) || null;
  const nextItems = base.items.filter((item) => item.id !== id);
  return {
    nextVault: {
      ...base,
      version: '3.0.0',
      lastUpdatedAt: removed ? nowIso : base.lastUpdatedAt,
      items: nextItems,
    },
    removed,
  };
}

export function getVaultCategoryCounts(vault: OperatorVaultState | undefined): Record<OperatorVaultCategory, number> {
  const counts: Record<OperatorVaultCategory, number> = {
    PROJECT: 0,
    IDEA: 0,
    OS_SYSTEM: 0,
    NOTE: 0,
    PHOTO: 0,
  };
  for (const item of vault?.items || []) {
    if (item.category in counts) {
      counts[item.category] += 1;
    }
  }
  return counts;
}

export function buildVaultContextForAi(vault: OperatorVaultState | undefined): string {
  if (!vault || vault.items.length === 0) {
    return (
      `Skarbiec Operatora v3.0.0 (${vault?.ownerLabel || 'Mateusz Mitek'} · ref: ${vault?.googleAccountReference || 'u6930438163@gmail.com'}): ` +
      '0 wpisów (połączenie chmurowe Google Drive/Docs wyłączone przez użytkownika; operator może dodać lub zaimportować własne projekty, pomysły, systemy operacyjne, notatki i zdjęcia w zakładce „Skarbiec v4”).'
    );
  }

  const counts = getVaultCategoryCounts(vault);
  const header =
    `Skarbiec Operatora v3.0.0 (${vault.items.length} wpisów: ` +
    `${counts.PROJECT} projektów, ${counts.IDEA} pomysłów, ${counts.OS_SYSTEM} systemów OS, ${counts.NOTE} notatek, ${counts.PHOTO} zdjęć):`;

  const lines = vault.items.slice(0, 18).map((item) => {
    const label = VAULT_CATEGORY_LABELS[item.category];
    const tagsStr = item.tags.length > 0 ? ` [${item.tags.slice(0, 4).join(', ')}]` : '';
    const osStr = item.osMeta?.baseDistro ? ` (OS: ${item.osMeta.baseDistro}${item.osMeta.versionLabel ? ` ${item.osMeta.versionLabel}` : ''})` : '';
    const snippet = item.content.replace(/\s+/g, ' ').trim().slice(0, 180);
    return `- [${label}] ${item.title}${osStr}${tagsStr}: ${snippet}${item.content.length > 180 ? '…' : ''}`;
  });

  return [header, ...lines].join('\n');
}
