import React, { useMemo, useRef, useState } from 'react';
import type {
  OperatorVaultCategory,
  OperatorVaultItem,
  OperatorVaultState,
} from '../types/systemState';

interface OperatorVaultPanelProps {
  vault?: OperatorVaultState;
  onVaultStateChange: () => Promise<void>;
  onAskNikolaAboutItem: (item: OperatorVaultItem) => void;
}

const CATEGORY_META: Record<
  OperatorVaultCategory,
  { label: string; plural: string; accent: string; badge: string }
> = {
  PROJECT: {
    label: 'Projekt',
    plural: 'Projekty',
    accent: 'text-cyan-300',
    badge: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200',
  },
  IDEA: {
    label: 'Pomysł',
    plural: 'Pomysły',
    accent: 'text-amber-300',
    badge: 'bg-amber-500/15 border-amber-500/40 text-amber-200',
  },
  OS_SYSTEM: {
    label: 'System OS',
    plural: 'Systemy OS',
    accent: 'text-emerald-300',
    badge: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200',
  },
  NOTE: {
    label: 'Notatka',
    plural: 'Notatki',
    accent: 'text-sky-300',
    badge: 'bg-sky-500/15 border-sky-500/40 text-sky-200',
  },
  PHOTO: {
    label: 'Zdjęcie',
    plural: 'Zdjęcia',
    accent: 'text-violet-300',
    badge: 'bg-violet-500/15 border-violet-500/40 text-violet-200',
  },
};

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Nie udało się odczytać pliku ${file.name}`));
    reader.readAsText(file, 'utf-8');
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Nie udało się odczytać zdjęcia ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const OperatorVaultPanel: React.FC<OperatorVaultPanelProps> = ({
  vault,
  onVaultStateChange,
  onAskNikolaAboutItem,
}) => {
  const [filterCategory, setFilterCategory] = useState<'ALL' | OperatorVaultCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [newCategory, setNewCategory] = useState<Exclude<OperatorVaultCategory, 'PHOTO'>>('PROJECT');
  const [newTitle, setNewTitle] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newContent, setNewContent] = useState('');
  const [osBaseDistro, setOsBaseDistro] = useState('');
  const [osKernelOrArch, setOsKernelOrArch] = useState('');
  const [osVersionLabel, setOsVersionLabel] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<OperatorVaultItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const items = vault?.items || [];

  const counts = useMemo(() => {
    const c: Record<OperatorVaultCategory, number> = {
      PROJECT: 0,
      IDEA: 0,
      OS_SYSTEM: 0,
      NOTE: 0,
      PHOTO: 0,
    };
    for (const item of items) {
      if (item.category in c) c[item.category] += 1;
    }
    return c;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterCategory !== 'ALL' && item.category !== filterCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        (item.osMeta?.baseDistro?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, filterCategory, searchQuery]);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (!newTitle.trim() || !newContent.trim()) {
      setErrorMessage('Podaj zarówno tytuł, jak i treść wpisu.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/vault/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: newCategory,
          title: newTitle.trim(),
          content: newContent.trim(),
          tags: newTags,
          osMeta:
            newCategory === 'OS_SYSTEM'
              ? {
                  baseDistro: osBaseDistro.trim() || undefined,
                  kernelOrArch: osKernelOrArch.trim() || undefined,
                  versionLabel: osVersionLabel.trim() || undefined,
                }
              : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMessage(data?.error || 'Nie udało się zapisać wpisu w Skarbcu v3.0.0.');
        return;
      }
      setNewTitle('');
      setNewTags('');
      setNewContent('');
      setOsBaseDistro('');
      setOsKernelOrArch('');
      setOsVersionLabel('');
      setStatusMessage(`Zapisano wpis „${data.item.title}” w Skarbcu v3.0.0 i zindeksowano dla Nikoli.`);
      await onVaultStateChange();
    } catch {
      setErrorMessage('Błąd połączenia podczas zapisu do Skarbca v3.0.0.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setIsImporting(true);

    try {
      const files = Array.from(fileList).slice(0, 20);
      const imageFiles = files.filter((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type));
      const textFiles = files.filter((f) => !/^image\//.test(f.type));

      let importedTextCount = 0;
      let importedPhotoCount = 0;

      if (textFiles.length > 0) {
        const payloadFiles: Array<{ name: string; content: string }> = [];
        for (const f of textFiles) {
          if (f.size > 512 * 1024) continue;
          const content = await readFileAsText(f);
          if (content.trim()) {
            payloadFiles.push({ name: f.name, content });
          }
        }
        if (payloadFiles.length > 0) {
          const res = await fetch('/api/vault/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: payloadFiles }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            throw new Error(data?.error || 'Błąd importu plików tekstowych.');
          }
          importedTextCount = data?.importedCount || payloadFiles.length;
        }
      }

      for (const img of imageFiles) {
        if (img.size > 6 * 1024 * 1024) {
          throw new Error(`Zdjęcie „${img.name}” przekracza limit 6 MB.`);
        }
        const dataUrl = await readFileAsDataUrl(img);
        const res = await fetch('/api/vault/photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: img.name.replace(/\.[^.]+$/, ''),
            content: `Zdjęcie zaimportowane lokalnie (${img.name}, ${Math.max(1, Math.round(img.size / 1024))} KB).`,
            tags: ['Zdjęcie', 'Import lokalny'],
            dataUrl,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || `Błąd zapisu zdjęcia „${img.name}”.`);
        }
        importedPhotoCount += 1;
      }

      if (importedTextCount === 0 && importedPhotoCount === 0) {
        setErrorMessage('Nie znaleziono obsługiwanych plików (TXT, MD, JSON, kod, PNG/JPG/WEBP/GIF).');
      } else {
        const parts: string[] = [];
        if (importedTextCount > 0) parts.push(`${importedTextCount} plik(i) tekstowe/notatki`);
        if (importedPhotoCount > 0) parts.push(`${importedPhotoCount} zdjęć`);
        setStatusMessage(`Zaimportowano ${parts.join(' oraz ')} do Skarbca v3.0.0.`);
        await onVaultStateChange();
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Błąd importu plików.');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteItem = async (id: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/vault/items/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setErrorMessage(data?.error || 'Nie udało się usunąć wpisu.');
        return;
      }
      setConfirmDeleteId(null);
      setStatusMessage('Usunięto wpis ze Skarbca v3.0.0.');
      await onVaultStateChange();
    } catch {
      setErrorMessage('Błąd połączenia podczas usuwania wpisu.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & 5-category telemetry summary */}
      <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-100">
              Skarbiec Operatora · Linux Shadow SI v3.0.0
            </h1>
            <p className="text-xs text-slate-400 font-mono mt-1">
              Właściciel: <span className="text-emerald-300">{vault?.ownerLabel || 'Mateusz Mitek'}</span> · Indeksowany na żywo dla czatu Nikoli i terminala (<code className="text-cyan-300">vault</code>)
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#141a28] border border-emerald-500/35 text-[11px] font-mono text-emerald-300">
            TRYB LOKALNY OFFLINE · ZERO CHMURY
          </div>
        </div>

        <div className="rounded-lg bg-[#080b12] border border-slate-800 px-4 py-3 text-xs text-slate-300 leading-relaxed">
          <span className="font-mono text-amber-300 font-semibold">Informacja o koncie {vault?.googleAccountReference || 'u6930438163@gmail.com'}:</span>{' '}
          Połączenie z Google Drive i Google Docs nie zostało włączone, dlatego aplikacja nie pobiera zdalnie danych z tego konta. Możesz natomiast bezpiecznie dodać tutaj swoje projekty, pomysły, stworzone systemy operacyjne, notatki oraz zdjęcia bezpośrednio z dysku lub z archiwum <span className="font-mono text-cyan-300">Google Takeout</span> (pliki <span className="font-mono">.json</span> z Google Keep, <span className="font-mono">.md/.txt</span> oraz <span className="font-mono">.png/.jpg/.webp</span>).
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(Object.keys(CATEGORY_META) as OperatorVaultCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory((prev) => (prev === cat ? 'ALL' : cat))}
              className={`text-left rounded-lg border px-3.5 py-2.5 transition-colors cursor-pointer ${
                filterCategory === cat
                  ? 'bg-[#141c2c] border-cyan-400/60'
                  : 'bg-[#080b12] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="text-[11px] font-mono text-slate-400">{CATEGORY_META[cat].plural}</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-0.5 ${CATEGORY_META[cat].accent}`}>
                {counts[cat]}
              </div>
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center justify-between gap-3 bg-[#101c22] border border-emerald-500/40 rounded-lg px-4 py-2.5 text-xs text-emerald-200 font-mono">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Zamknij
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center justify-between gap-3 bg-rose-950/60 border border-rose-500/45 rounded-lg px-4 py-2.5 text-xs text-rose-200 font-mono">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-300 hover:text-white cursor-pointer"
          >
            Zamknij
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Manual Creation + Local/Takeout File & Photo Import */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleCreateItem}
            className="bg-[#0f131d] border border-slate-800 rounded-xl p-4 space-y-3.5"
          >
            <h2 className="font-bold text-sm text-slate-100">Dodaj projekt, pomysł, OS lub notatkę</h2>

            <div className="grid grid-cols-2 gap-1.5">
              {(['PROJECT', 'IDEA', 'OS_SYSTEM', 'NOTE'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                    newCategory === cat
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-semibold'
                      : 'bg-[#080b12] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {CATEGORY_META[cat].label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="vault-title" className="block text-[11px] font-mono text-slate-400 mb-1">
                Tytuł
              </label>
              <input
                id="vault-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  newCategory === 'OS_SYSTEM'
                    ? 'np. Moja dystrybucja Linux / NovaOS'
                    : newCategory === 'PROJECT'
                      ? 'np. Projekt autonomicznego klastra'
                      : newCategory === 'IDEA'
                        ? 'np. Pomysł na architekturę v4'
                        : 'np. Notatka robocza'
                }
                className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {newCategory === 'OS_SYSTEM' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label htmlFor="vault-os-distro" className="block text-[10px] font-mono text-slate-400 mb-1">
                    Baza OS
                  </label>
                  <input
                    id="vault-os-distro"
                    type="text"
                    value={osBaseDistro}
                    onChange={(e) => setOsBaseDistro(e.target.value)}
                    placeholder="Debian / Arch"
                    className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label htmlFor="vault-os-kernel" className="block text-[10px] font-mono text-slate-400 mb-1">
                    Jądro / Arch
                  </label>
                  <input
                    id="vault-os-kernel"
                    type="text"
                    value={osKernelOrArch}
                    onChange={(e) => setOsKernelOrArch(e.target.value)}
                    placeholder="Linux 6.12 / Rust"
                    className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label htmlFor="vault-os-ver" className="block text-[10px] font-mono text-slate-400 mb-1">
                    Wersja
                  </label>
                  <input
                    id="vault-os-ver"
                    type="text"
                    value={osVersionLabel}
                    onChange={(e) => setOsVersionLabel(e.target.value)}
                    placeholder="v1.0"
                    className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="vault-tags" className="block text-[11px] font-mono text-slate-400 mb-1">
                Tagi (oddzielone przecinkami)
              </label>
              <input
                id="vault-tags"
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="Linux, AI, Pomysł, Kernel"
                className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="vault-content" className="block text-[11px] font-mono text-slate-400 mb-1">
                Opis / treść / specyfikacja
              </label>
              <textarea
                id="vault-content"
                rows={4}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Opisz swój projekt, pomysł, system operacyjny lub wklej notatkę..."
                className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500 resize-y leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              {isSubmitting ? 'Zapisywanie...' : 'Dodaj do Skarbca v3'}
            </button>
          </form>

          {/* Local File / Google Takeout / Photo Importer */}
          <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-4 space-y-3">
            <div>
              <h2 className="font-bold text-sm text-slate-100">
                Importuj pliki, zdjęcia i Google Takeout
              </h2>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Wybierz pliki <span className="font-mono text-slate-300">.md, .txt, .json</span> (w tym notatki wyeksportowane z Google Keep), kod źródłowy lub zdjęcia <span className="font-mono text-slate-300">.png, .jpg, .webp, .gif</span> (do 6 MB).
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.ts,.tsx,.js,.py,.sh,.c,.cpp,.rs,.html,.css,.yml,.yaml,image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => void handleFilesSelected(e.target.files)}
              className="hidden"
              id="vault-file-upload"
            />
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 px-4 rounded-lg border border-dashed border-cyan-500/50 bg-[#080b12] hover:bg-[#101829] text-xs font-mono text-cyan-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isImporting
                ? 'Importowanie plików do Skarbca...'
                : 'Wybierz pliki / zdjęcia z dysku lub Google Takeout'}
            </button>
          </div>
        </div>

        {/* RIGHT: Filter, Search & Knowledge Vault Cards */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterCategory('ALL')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                  filterCategory === 'ALL'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-[#080b12] text-slate-300 border border-slate-800 hover:border-slate-600'
                }`}
              >
                Wszystkie ({items.length})
              </button>
              {(Object.keys(CATEGORY_META) as OperatorVaultCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                    filterCategory === cat
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-[#080b12] text-slate-300 border border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {CATEGORY_META[cat].plural} ({counts[cat]})
                </button>
              ))}
            </div>

            <div className="sm:w-64">
              <label htmlFor="vault-search" className="sr-only">
                Szukaj w Skarbcu
              </label>
              <input
                id="vault-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Szukaj po tytule, treści, tagu..."
                className="w-full bg-[#080b12] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-8 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-200">
                {items.length === 0
                  ? 'Skarbiec Operatora v3.0.0 jest gotowy na Twoje dane'
                  : 'Brak wpisów pasujących do aktualnego filtra'}
              </div>
              <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
                {items.length === 0
                  ? 'Dodaj pierwszy projekt, pomysł, opis autorskiego systemu operacyjnego, notatkę albo wgraj pliki/zdjęcia po lewej stronie. Wszystkie wpisy są automatycznie widoczne dla Nikoli w czacie i w terminalu.'
                  : 'Zmień kategorię lub wyczyść frazę wyszukiwania, aby zobaczyć pozostałe wpisy.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="vault-items-grid">
              {filteredItems.map((item) => {
                const meta = CATEGORY_META[item.category];
                return (
                  <article
                    key={item.id}
                    className="bg-[#0f131d] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-mono ${meta.badge}`}>
                          {meta.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                          {new Date(item.updatedAt).toLocaleDateString('pl-PL')}
                        </span>
                      </div>

                      <h3 className="font-bold text-sm text-slate-100 break-words">
                        {item.title}
                      </h3>

                      {item.media?.url && (
                        <button
                          type="button"
                          onClick={() => setLightboxItem(item)}
                          className="block w-full rounded-lg overflow-hidden border border-slate-800 bg-[#080b12] cursor-pointer"
                          title="Powiększ zdjęcie"
                        >
                          <img
                            src={item.media.url}
                            alt={item.title}
                            className="w-full h-44 object-cover"
                            loading="lazy"
                          />
                        </button>
                      )}

                      {item.osMeta && (item.osMeta.baseDistro || item.osMeta.kernelOrArch || item.osMeta.versionLabel) && (
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-emerald-300">
                          {item.osMeta.baseDistro && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
                              Baza: {item.osMeta.baseDistro}
                            </span>
                          )}
                          {item.osMeta.kernelOrArch && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
                              Jądro: {item.osMeta.kernelOrArch}
                            </span>
                          )}
                          {item.osMeta.versionLabel && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">
                              {item.osMeta.versionLabel}
                            </span>
                          )}
                        </div>
                      )}

                      <p className="text-xs text-slate-300 whitespace-pre-wrap break-words leading-relaxed max-h-40 overflow-y-auto">
                        {item.content}
                      </p>

                      {item.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.tags.map((tag) => (
                            <span
                              key={`${item.id}-${tag}`}
                              className="px-1.5 py-0.5 rounded bg-[#080b12] border border-slate-800 text-[10px] font-mono text-slate-400"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => onAskNikolaAboutItem(item)}
                        className="text-cyan-300 hover:text-cyan-200 cursor-pointer"
                      >
                        Zapytaj Nikolę →
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteItem(item.id)}
                            className="text-rose-300 hover:text-rose-200 font-semibold cursor-pointer"
                          >
                            Potwierdź usunięcie
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            Anuluj
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          Usuń
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Photo Lightbox Modal */}
      {lightboxItem?.media?.url && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Podgląd zdjęcia: ${lightboxItem.title}`}
        >
          <div className="max-w-3xl w-full bg-[#0f131d] border border-slate-700 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="font-bold text-sm text-slate-100 truncate">{lightboxItem.title}</div>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="px-2.5 py-1 rounded bg-[#141a28] border border-slate-700 text-xs font-mono text-slate-200 hover:text-white cursor-pointer"
              >
                Zamknij
              </button>
            </div>
            <div className="p-4 bg-[#080b12] flex justify-center">
              <img
                src={lightboxItem.media.url}
                alt={lightboxItem.title}
                className="max-h-[70vh] object-contain rounded"
              />
            </div>
            <div className="px-4 py-3 text-xs text-slate-300 border-t border-slate-800">
              {lightboxItem.content}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
