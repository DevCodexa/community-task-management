import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Eye, Pencil, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { Idea } from '../../lib/ideas';

export type CatalogEntry = {
  id: string;
  kind: 'product' | 'academy' | 'independent' | 'feature';
  name: string;
  description: string;
  parent_id: string | null;
  source_idea_id: string | null;
};
type Action = 'view' | 'edit' | 'delete' | 'create';
type Props = {
  entries: CatalogEntry[];
  ideas: Idea[];
  kind: Exclude<CatalogEntry['kind'], 'feature'>;
  admin: boolean;
  onChanged: () => void;
};

const headers = { product: 'Ürün', academy: 'Akademi çalışması', independent: 'Bağımsız fikir', feature: 'Özellik' };
const input = 'mt-1 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-sm';
const btn =
  'rounded-lg border border-[var(--border-color)] px-3 py-2 text-sm hover:bg-ice-500/10 disabled:opacity-40';
const icon = 'rounded-lg p-2 hover:bg-ice-500/10 focus-visible:ring-2 focus-visible:ring-ice-400';

export function IdeaCatalog({ entries, ideas, kind, admin, onChanged }: Props) {
  const [selection, setSelection] = useState<{ id: string; action: Action } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = entries.find((item) => item.id === selection?.id);
  const parent = entries.find((item) => item.id === active?.parent_id);
  const source = ideas.find((idea) => idea.id === active?.source_idea_id);
  const action = selection?.action;
  const creating = action === 'create';
  const [featurePreview, setFeaturePreview] = useState<{ id: string; left: number; top: number; above: boolean } | null>(null);
  const children = new Map<string, CatalogEntry[]>();
  for (const entry of entries) {
    if (!entry.parent_id) continue;
    const list = children.get(entry.parent_id) ?? [];
    list.push(entry);
    children.set(entry.parent_id, list);
  }

  useEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    if (!active && !creating) {
      if (modal.open) modal.close();
      return;
    }
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    modal.querySelector<HTMLElement>(action === 'edit' || creating ? 'input' : 'h2')?.focus();
  }, [active?.id, action, creating]);

  useEffect(() => {
    const closePreview = () => setFeaturePreview(null);
    window.addEventListener('scroll', closePreview, true);
    window.addEventListener('resize', closePreview);
    return () => { window.removeEventListener('scroll', closePreview, true); window.removeEventListener('resize', closePreview); };
  }, []);

  function showFeatures(row: CatalogEntry, element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    const above = window.innerHeight - rect.bottom < 220 && rect.top > 220;
    setFeaturePreview({ id: row.id, left: Math.max(8, Math.min(rect.left, window.innerWidth - 280)), top: above ? rect.top - 6 : rect.bottom + 6, above });
  }

  function featureSummary(row: CatalogEntry) {
    const features = children.get(row.id) ?? [];
    if (!features.length) return <span>0 özellik</span>;
    if (row.kind !== 'product') return <span>{features.length} özellik</span>;
    return <button type="button" className="block w-full max-w-52 text-left" aria-label={features.length + ' özellik: ' + features.map(f => f.name).join(', ')} aria-describedby={featurePreview?.id === row.id ? 'catalog-feature-preview' : undefined} onMouseEnter={e => showFeatures(row, e.currentTarget)} onMouseLeave={() => setFeaturePreview(null)} onFocus={e => showFeatures(row, e.currentTarget)} onBlur={() => setFeaturePreview(null)} onKeyDown={e => { if (e.key === 'Escape') setFeaturePreview(null); }} onClick={() => open(row)}>
      <span className="block tabular-nums font-medium">{features.length} özellik</span>
      <span className="block truncate text-xs text-[var(--text-secondary)]">{features.map(f => f.name).join(' · ')}</span>
    </button>;
  }

  function open(entry: CatalogEntry, next: Action = 'view') {
    setFeaturePreview(null);
    if (busy || (!admin && next !== 'view')) return;
    setError('');
    setSelection({ id: entry.id, action: next });
  }

  function back() {
    setError('');
    setSelection(parent ? { id: parent.id, action: 'view' } : null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin || busy || (!creating && (!active || (action !== 'edit' && action !== 'delete')))) return;
    if (creating && kind === 'independent') return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const description = String(form.get('description') ?? '').trim();
    if ((action === 'edit' || creating) && !name) return setError('Ad alanını doldurun.');
    setBusy(true);
    setError('');
    try {
      const table = supabase.from('idea_catalog');
      const result = creating
        ? await table.insert({ kind, name, description }).select('id').single()
        : await (action === 'edit' ? table.update({ name, description }) : table.delete())
            .eq('id', active!.id).select('id').single();
      if (result.error?.code === '23503' || result.error?.code === '23001') {
        setError('Önce bu kayda bağlı fikirleri veya özellikleri kaldırın ya da başka bir hedefe taşıyın.');
        return;
      }
      if (result.error || !result.data) throw Error();
      back();
      onChanged();
    } catch {
      setError(
        action === 'delete'
          ? 'Kayıt silinemedi. Yetkinizi ve bağlantınızı kontrol edin.'
          : 'Değişiklikler kaydedilemedi.',
      );
    } finally {
      setBusy(false);
    }
  }

  function table(rows: CatalogEntry[], label: CatalogEntry['kind']) {
    const count = label === 'product' || label === 'academy';
    return (
      <div className="glass-card overflow-x-auto rounded-xl">
        <table className="w-full table-fixed text-left text-sm sm:table-auto" aria-label={headers[label]}>
          <thead>
            <tr className="text-xs text-[var(--text-secondary)]">
              <th className="p-3">{headers[label]}</th>
              <th className="hidden p-3 sm:table-cell">Açıklama</th>
              {count && <th className="hidden w-52 p-3 sm:table-cell">Özellikler</th>}
              <th className="w-32 p-3 text-center">İşlem</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="group border-t border-[var(--border-color)] hover:bg-ice-500/5">
                <td className="max-w-[180px] break-words p-3">
                  <button
                    type="button"
                    className="max-w-full break-words text-left font-medium hover:underline"
                    onClick={() => open(row)}
                  >
                    {row.name}
                  </button>
                  <div className="mt-1 text-xs text-[var(--text-secondary)] sm:hidden">
                    <p className="line-clamp-2">{row.description}</p>
                    {count && <div className="mt-1">{featureSummary(row)}</div>}
                  </div>
                </td>
                <td className="hidden max-w-[400px] p-3 text-[var(--text-secondary)] sm:table-cell">
                  <p className="line-clamp-2 break-words">{row.description || '—'}</p>
                </td>
                {count && (
                  <td className="hidden max-w-52 p-3 tabular-nums sm:table-cell">{featureSummary(row)}</td>
                )}
                <td className="p-2">
                  <div className="flex justify-center gap-1">
                    <button
                      type="button"
                      title="Görüntüle"
                      aria-label={row.name + ' görüntüle'}
                      className={icon}
                      onClick={() => open(row)}
                    >
                      <Eye size={16} />
                    </button>
                    {admin && (
                      <>
                        <button
                          type="button"
                          title="Düzenle"
                          aria-label={row.name + ' düzenle'}
                          className={icon}
                          onClick={() => open(row, 'edit')}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          title="Sil"
                          aria-label={row.name + ' sil'}
                          className={icon + ' text-red-400 hover:bg-red-500/10'}
                          onClick={() => open(row, 'delete')}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={count ? 4 : 3} className="p-5 text-[var(--text-secondary)]">
                  {label === 'feature'
                    ? 'Henüz özellik yok.'
                    : 'Bu bölümde henüz kayıt yok. Fikir havuzunda tamamlanan fikirler burada görünür.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section className="space-y-3">
      {featurePreview && createPortal(
        <div id="catalog-feature-preview" role="tooltip" className="pointer-events-none fixed z-[100] w-64 max-w-[calc(100vw-16px)] overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] p-3 text-sm shadow-xl" style={{ left: featurePreview.left, top: featurePreview.top, transform: featurePreview.above ? 'translateY(-100%)' : undefined }}>
          <p className="mb-1 font-semibold">{children.get(featurePreview.id)?.length ?? 0} özellik</p>
          <ul className="list-disc space-y-1 break-words pl-4">{(children.get(featurePreview.id) ?? []).map(f => <li key={f.id}>{f.name}</li>)}</ul>
        </div>, document.body
      )}
      {admin && kind !== 'independent' && (
        <div className="flex justify-end">
          <button type="button" className={btn} disabled={busy} onClick={() => { setError(''); setSelection({ id: '', action: 'create' }); }}>
            {kind === 'product' ? '+ Ürün ekle' : '+ Akademi çalışması ekle'}
          </button>
        </div>
      )}
      {table(
        entries.filter((entry) => entry.kind === kind),
        kind,
      )}
      <dialog
        ref={dialog}
        aria-labelledby="catalog-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setSelection(null);
        }}
        className="!m-auto max-h-[90dvh] w-[min(700px,95vw)] overflow-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 text-[var(--text-primary)] shadow-2xl backdrop:bg-black/55"
      >
        {creating && admin && (
          <form onSubmit={submit} className="space-y-4">
            <h2 id="catalog-title" className="text-lg font-semibold">{kind === 'product' ? 'Ürün ekle' : 'Akademi çalışması ekle'}</h2>
            <label className="block text-sm">Ad<input name="name" required maxLength={200} className={input} /></label>
            <label className="block text-sm">Açıklama<textarea name="description" rows={5} maxLength={4000} className={input} /></label>
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <footer className="flex justify-end gap-2">
              <button type="button" className={btn} disabled={busy} onClick={back}>İptal</button>
              <button type="submit" className={btn} disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
            </footer>
          </form>
        )}
        {active && (
          <div className="space-y-4 break-words">
            <header className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="mb-1 text-xs text-[var(--text-secondary)]">
                  {parent ? parent.name + ' · ' : ''}
                  {headers[active.kind]}
                </p>
                <h2 id="catalog-title" tabIndex={-1} className="text-lg font-semibold outline-none">
                  {action === 'edit' ? 'Kaydı düzenle' : action === 'delete' ? 'Kayıt silinsin mi?' : active.name}
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                className={icon}
                aria-label="Kapat"
                onClick={() => setSelection(null)}
              >
                <X size={20} />
              </button>
            </header>
            {action === 'view' ? (
              <>
                <p className="whitespace-pre-wrap text-sm">{active.description || 'Açıklama girilmemiş.'}</p>
                {source && (
                  <div className="rounded-xl border border-[var(--border-color)] p-3 text-sm">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Fikir havuzu · {source.category} · {source.created_by_name}
                    </p>
                    <p className="mt-1 font-medium">{source.subject}</p>
                    <p className="mt-1 whitespace-pre-wrap text-[var(--text-secondary)]">{source.benefit}</p>
                  </div>
                )}
                {(active.kind === 'product' || active.kind === 'academy') && (
                  <>
                    <h3 className="font-medium">
                      {active.kind === 'product' ? 'Ürün özellikleri' : 'Akademi özellikleri'}
                    </h3>
                    {table(children.get(active.id) ?? [], 'feature')}
                  </>
                )}
                <footer className="flex justify-end gap-2">
                  {parent && (
                    <button type="button" className={btn + ' mr-auto flex items-center gap-2'} onClick={back}>
                      <ArrowLeft size={16} />
                      Geri
                    </button>
                  )}
                  {admin && (
                    <button type="button" className={btn} onClick={() => open(active, 'edit')}>
                      Düzenle
                    </button>
                  )}
                  <button type="button" className={btn} onClick={() => setSelection(null)}>
                    Kapat
                  </button>
                </footer>
              </>
            ) : (
              admin && (
                <form key={active.id} onSubmit={submit} className="space-y-4">
                  {action === 'edit' ? (
                    <>
                      <label className="block text-sm">
                        Ad
                        <input name="name" required maxLength={200} className={input} defaultValue={active.name} />
                      </label>
                      <label className="block text-sm">
                        Açıklama
                        <textarea
                          name="description"
                          rows={5}
                          maxLength={4000}
                          className={input}
                          defaultValue={active.description}
                        />
                      </label>
                    </>
                  ) : (
                    <p className="text-sm">
                      <strong>{active.name}</strong> listeden silinecek.{' '}
                      {active.source_idea_id && 'Kaynak fikir havuzda kalacak.'}
                    </p>
                  )}
                  {error && (
                    <p role="alert" className="text-sm text-red-400">
                      {error}
                    </p>
                  )}
                  <footer className="flex justify-end gap-2">
                    <button type="button" className={btn} disabled={busy} onClick={back}>
                      İptal
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className={btn + (action === 'delete' ? ' bg-red-500/15 text-red-400' : ' bg-ice-500/15')}
                    >
                      {busy ? 'İşleniyor…' : action === 'delete' ? 'Sil' : 'Kaydet'}
                    </button>
                  </footer>
                </form>
              )
            )}
          </div>
        )}
      </dialog>
    </section>
  );
}
