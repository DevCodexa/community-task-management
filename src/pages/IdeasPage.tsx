import { useEffect, useRef, useState } from 'react';
import { Eye, Pencil, Trash2, X, Search } from 'lucide-react';
import { ProductIdeaFields } from '../components/ideas/ProductIdeaFields';
import { IdeaCatalog, type CatalogEntry } from '../components/ideas/IdeaCatalog';
import {
  loadIdeaDrafts,
  storeIdeaDrafts,
  readActiveIdeaDraft,
  writeActiveIdeaDraft,
  type SavedIdeaDraft,
} from '../lib/ideaDrafts';
import { useUserProfile } from '../context/UserProfileContext';
import { supabase } from '../lib/supabase';
import {
  ideaTitles,
  ideaLabels,
  statuses,
  priorities,
  blankIdea,
  ideaCounts,
  ideaPayload,
  referenceLink,
  ideaStatusClasses,
  ideaPriorityClasses,
  normalizeProductDraft,
  type IdeaKind,
  type Idea,
  type Draft,
} from '../lib/ideas';
const input =
  'mt-1 block min-w-0 w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2';
const button =
  'rounded-lg border border-[var(--border-color)] px-3 py-2 text-sm hover:bg-ice-500/10 disabled:opacity-40';
const filterInput = 'min-w-0 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-sm';
function prepareDraft(kind: IdeaKind, values?: Partial<Draft>) {
  const draft = { ...blankIdea, ...values };
  return kind === 'product' ? normalizeProductDraft(draft) : draft;
}
function draftFromRow(kind: IdeaKind, row: Idea): Draft {
  return prepareDraft(kind, Object.fromEntries(Object.keys(blankIdea).map(k => [k, row[k as keyof Idea] ?? blankIdea[k as keyof Draft]])) as Draft);
}
type Member = { id: string; name: string };
export function IdeasPage({ kind }: { kind: IdeaKind }) {
  const { user, profile, isLoading } = useUserProfile();
  if (isLoading) return <p role="status">Yükleniyor…</p>;
  if (!user || !profile?.id) return <p role="alert">Aktif topluluk üyeliği gerekli.</p>;
  return (
    <Workspace
      key={user.id + ':' + kind}
      kind={kind}
      userId={user.id}
      memberId={profile.id}
      memberName={profile.name}
      admin={['Admin', 'Super Admin'].includes(profile.system_role)}
    />
  );
}
function Workspace({
  kind,
  userId,
  memberId,
  memberName,
  admin,
}: {
  kind: IdeaKind;
  userId: string;
  memberId: string;
  memberName: string;
  admin: boolean;
}) {
  const storageKey = 'zentra.idea.draft:' + userId + ':' + kind;
  const [drafts, setDrafts] = useState(() => loadIdeaDrafts(storageKey, memberName));
  const [restored] = useState(() => readActiveIdeaDraft(storageKey));
  const [draftId, setDraftId] = useState<string | null>(restored?.id ?? null);
  const [draft, setDraft] = useState<Draft>(() => prepareDraft(kind, restored?.draft)),
    [editing, setEditing] = useState<string | null>(restored?.editing ?? null),
    [open, setOpen] = useState(!!restored);
  const [rows, setRows] = useState<Idea[]>([]),
    [members, setMembers] = useState<Member[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const [tab, setTab] = useState<'pool' | 'guide' | 'academy' | 'independent'>('pool'),
    [query, setQuery] = useState(''),
    [status, setStatus] = useState(''),
    [priority, setPriority] = useState(''),
    [page, setPage] = useState(1),
    [detail, setDetail] = useState<Idea | null>(null);
  const focusSavedId = useRef<string | null>(null);
  const lock = useRef(false),
    dialog = useRef<HTMLDialogElement>(null),
    detailDialog = useRef<HTMLDialogElement>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]),
    [catalogError, setCatalogError] = useState(false),
    [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(kind === 'product');
  useEffect(() => {
    if (kind !== 'product') return;
    let live = true;
    setCatalogError(false);
    setCatalogLoading(true);
    async function loadCatalog() {
      const all: CatalogEntry[] = [];
      for (let offset = 0; ; offset += 100) {
        const r = await supabase
          .from('idea_catalog')
          .select('*')
          .order('name')
          .order('id')
          .range(offset, offset + 99);
        if (!live) return;
        if (r.error) throw r.error;
        all.push(...(r.data ?? []));
        if ((r.data ?? []).length < 100) break;
      }
      setCatalog(all);
    }
    void loadCatalog()
      .catch(() => {
        if (live) setCatalogError(true);
      })
      .finally(() => {
        if (live) setCatalogLoading(false);
      });
    return () => {
      live = false;
    };
  }, [kind, catalogRevision]);
  const editingRow = rows.find((r) => r.id === editing);
  const originalDraft = editingRow ? draftFromRow(kind, editingRow) : prepareDraft(kind);
  const keepDraft = (!editing || !!editingRow) && Object.keys(blankIdea).some(k => String(draft[k as keyof Draft] ?? '') !== String(originalDraft[k as keyof Draft] ?? ''));
  const converted = editing ? catalog.find((c) => c.source_idea_id === editing) : undefined;
  const detailEntry = catalog.find((c) => c.source_idea_id === detail?.id);
  const labels = ideaLabels[kind];
  const canEdit = (r: Idea) => admin || r.created_by === memberId;
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const all: Idea[] = [];
        for (let offset = 0; ; offset += 100) {
          const r = await supabase
            .from('ideas')
            .select('*')
            .eq('kind', kind)
            .order('created_at', { ascending: false })
            .order('id')
            .range(offset, offset + 99);
          if (r.error) throw r.error;
          if (!live) return;
          all.push(...(r.data ?? []));
          if ((r.data ?? []).length < 100) break;
        }
        const m = await supabase.rpc('partnership_responsibles');
        if (!live) return;
        setRows(all);
        setMembers(m.error ? [] : (m.data ?? []));
        if (focusSavedId.current) {
          const index = all.findIndex((r) => r.id === focusSavedId.current);
          setPage(index < 0 ? 1 : Math.floor(index / 10) + 1);
          focusSavedId.current = null;
        }
      } catch {
        if (live) setError('Fikirler yüklenemedi. Veritabanı güncellemesini ve bağlantınızı kontrol edin.');
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [kind, revision]);
  useEffect(() => {
    if (open && draftId && (!editing || !loading)) {
      writeActiveIdeaDraft(storageKey, keepDraft ? { id: draftId, draft, editing, owner: memberName } : null);
      setDrafts((prev) => {
        const next = prev.filter((d) => d.id !== draftId);
        if (keepDraft) next.push({ id: draftId, draft, editing, owner: memberName });
        storeIdeaDrafts(storageKey, next);
        return next;
      });
    }
  }, [storageKey, draftId, draft, editing, open, memberName, keepDraft, loading]);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    else if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  useEffect(() => {
    if (detail && !detailDialog.current?.open) detailDialog.current?.showModal();
    else if (!detail && detailDialog.current?.open) detailDialog.current.close();
  }, [detail]);
  useEffect(() => {
    setPage(1);
  }, [query, status, priority, tab]);
  function closeForm() {
    if (draftId) {
      const next = drafts.filter((v) => v.id !== draftId);
      if (keepDraft) next.push({ id: draftId, draft, editing, owner: memberName });
      storeIdeaDrafts(storageKey, next);
      setDrafts(next);
    }
    writeActiveIdeaDraft(storageKey, null);
    setOpen(false);
  }
  function discard(id: string) {
    setDrafts((prev) => {
      const next = prev.filter((d) => d.id !== id);
      storeIdeaDrafts(storageKey, next);
      return next;
    });
    if (id === draftId) {
      writeActiveIdeaDraft(storageKey, null);
      setDraftId(null);
      setOpen(false);
      setDraft({ ...blankIdea });
      setEditing(null);
    }
  }
  function clear() {
    if (draftId) discard(draftId);
  }
  function start(row?: Idea) {
    if (open) return;
    setDetail(null);
    setDraftId(crypto.randomUUID());
    setEditing(row?.id ?? null);
    setDraft(row ? draftFromRow(kind, row) : prepareDraft(kind));
    setError('');
    setOpen(true);
  }
  function resume(saved: SavedIdeaDraft) {
    if (open) return;
    setDetail(null);
    setDraftId(saved.id);
    setDraft(prepareDraft(kind, saved.draft));
    setEditing(saved.editing);
    setError('');
    setOpen(true);
  }
  function set(key: keyof Draft, value: string) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current || loading) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const raw = ideaPayload(kind, draft, admin);
      if (
        kind === 'product' &&
        draft.catalog_id &&
        !catalog.some((c) => c.id === draft.catalog_id && c.kind === draft.catalog_scope)
      )
        throw Error('Bağlı kayıt bulunamadı. Lütfen yeniden seçin.');
      const payload = editing
        ? Object.fromEntries(
            Object.entries(raw).filter(([key]) => !['reference', 'target', 'decision', 'review_date'].includes(key)),
          )
        : raw;
      const q = editing
        ? supabase.from('ideas').update(payload).eq('id', editing).eq('kind', kind)
        : supabase.from('ideas').insert({ ...payload, kind });
      const r = await q.select('id').single();
      if (r.error?.code === '22023' && kind === 'product')
        throw Error(
          'İlgili kaydı ve öneri türünü kontrol edin.',
        );
      if (r.error || !r.data) throw Error('Fikir kaydedilemedi. Yetkinizi ve alanları kontrol edin.');
      focusSavedId.current = r.data.id;
      clear();
      setQuery('');
      setStatus('');
      setPriority('');
      setTab('pool');
      setPage(1);
      setNotice('Fikir kaydedildi.');
      setRevision((v) => v + 1);
      setCatalogRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fikir kaydedilemedi.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function remove(r: Idea) {
    if (!canEdit(r) || lock.current || !window.confirm('Bu fikir silinsin mi? Daha önce aktarılan ürün ve akademi kayıtları korunacak.')) return;
    lock.current = true;
    setBusy(true);
    try {
      const x = await supabase.from('ideas').delete().eq('id', r.id).eq('kind', kind).select('id').single();
      if (x.error?.code === '23503' || x.error?.code === '23001') {
        setError('Fikir bağlantısı ayrılamadı. Veritabanı güncellemesini kontrol edin.');
        return;
      }
      if (x.error || !x.data) throw Error();
      setDetail(null);
      setNotice('Fikir silindi.');
      setDrafts(prev => { const next = prev.filter(d => d.editing !== r.id); storeIdeaDrafts(storageKey, next); return next; });
      setRevision((v) => v + 1);
      setCatalogRevision((v) => v + 1);
    } catch {
      setError('Fikir silinemedi.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const catalogName = (r: Idea) =>
    catalog.find((c) => c.id === r.catalog_id)?.name ??
    (r.catalog_scope === 'academy'
      ? 'TTC Akademi'
      : r.category === 'Yeni ürün'
        ? 'Yeni ürün fikri'
        : r.catalog_scope === 'product'
          ? 'Ürün fikri'
          : 'Bağımsız fikir');
  const filtered = rows.filter(
    (r) =>
      (!status || r.status === status) &&
      (!priority || r.priority === priority) &&
      [
        r.idea,
        r.benefit,
        r.subject,
        r.category,
        r.created_by_name,
        kind === 'product' ? catalogName(r) : '',
        members.find((m) => m.id === r.responsible_id)?.name ?? '',
      ].some((x) => x.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR'))),
  );
  const max = Math.max(1, Math.ceil(filtered.length / 10)),
    current = Math.min(page, max),
    counts = ideaCounts(rows);
  const field = (key: keyof Draft, label: string, required = false, maxLength = 200) => (
    <label className="block text-sm">
      {label}
      <input
        className={input}
        required={required}
        maxLength={maxLength}
        value={draft[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  );
  const area = (key: keyof Draft, label: string, required = false, maxLength = 4000) => (
    <label className="block text-sm">
      {label}
      <textarea
        className={input}
        required={required}
        maxLength={maxLength}
        rows={3}
        value={draft[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  );
  const select = (key: keyof Draft, label: string, options: Record<string, string>) => (
    <label className="block text-sm">
      {label}
      <select className={input} value={draft[key]} onChange={(e) => set(key, e.target.value)}>
        {Object.entries(options).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
  const responsible = (
    <label className="block min-w-0 text-sm">
      {kind === 'product' ? 'Sorumlu kişi' : 'Sorumlu'}
      <select
        className={input}
        disabled={!admin}
        value={draft.responsible_id}
        onChange={(e) => set('responsible_id', e.target.value)}
      >
        <option value="">Atanmadı</option>
        {draft.responsible_id && !members.some((m) => m.id === draft.responsible_id) && (
          <option value={draft.responsible_id}>Mevcut sorumlu</option>
        )}
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <section className="mx-auto max-w-7xl space-y-5 p-4 sm:p-8 text-[var(--text-primary)]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{ideaTitles[kind]}</h1>
          <p className="text-sm text-[var(--text-secondary)]">Fikir ekle → Değerlendir → Karar ver</p>
        </div>
        {tab === 'pool' && (
          <button
            className={button + ' bg-ice-500/15'}
            disabled={loading || busy || open}
            onClick={() => {
              setTab('pool');
              start();
            }}
          >
            + Fikir ekle
          </button>
        )}
      </header>
      <nav
        aria-label="Fikir ünitesi sekmeleri"
        className={kind === 'product' ? 'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap' : 'flex flex-wrap gap-2'}
      >
        {(
          [
            ['pool', 'Fikir havuzu'],
            ...(kind === 'product'
              ? [
                  ['guide', 'Ürün rehberi'],
                  ['academy', 'TTC Akademi'],
                  ['independent', 'Bağımsız fikirler'],
                ]
              : []),
          ] as [typeof tab, string][]
        ).map(([v, l]) => (
          <button
            key={v}
            className={
              button +
              ' ' +
              (tab === v
                ? {
                    pool: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
                    guide: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
                    academy: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
                    independent: 'bg-ice-500/15 text-ice-400 border-ice-500/30',
                  }[v]
                : '')
            }
            aria-pressed={tab === v}
            onClick={() => {
              setTab(v);
              setNotice('');
            }}
          >
            {l}
          </button>
        ))}
      </nav>
      {notice && <p role="status">{notice}</p>}
      {error && !open && (
        <p role="alert" className="text-red-400">
          {error}{' '}
          <button className={button} onClick={() => setRevision((v) => v + 1)}>
            Yenile
          </button>
        </p>
      )}
      {tab === 'pool' && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {(
            [
              ['Toplam', counts.total],
              ['Yeni', counts.new],
              ['Onaylandı', counts.approved],
              ['Beklemede', counts.waiting],
            ] as const
          ).map(([label, n]) => (
            <div key={label} className="glass-card flex items-center justify-between rounded-xl px-4 py-3">
              <span className="text-xs text-[var(--text-secondary)]">{label}</span>
              <strong className="text-lg tabular-nums">{loading ? '…' : n}</strong>
            </div>
          ))}
        </div>
      )}
      {tab === 'pool' && !open && drafts.length > 0 && (
        <section
          className="space-y-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3"
          aria-label="Kişisel taslaklar"
        >
          {drafts.map((saved) => (
            <div key={saved.id} className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-secondary)]">Taslak · {saved.owner}</p>
                <p className="truncate text-sm font-medium">{saved.draft.subject || 'Yeni fikir'}</p>
              </div>
              <div className="flex gap-2">
                <button className={button} onClick={() => resume(saved)}>
                  Taslağa dön
                </button>
                <button
                  className="rounded-lg p-2 hover:bg-red-500/10"
                  title="Taslağı sil"
                  aria-label="Taslağı sil"
                  onClick={() => {
                    if (window.confirm('Bu taslak silinsin mi?')) discard(saved.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {kind === 'product' && catalogError && (
        <p role="alert" className="text-xs text-red-400">
          Ürün ve akademi kataloğu yüklenemedi.{' '}
          <button className="underline" onClick={() => setCatalogRevision((n) => n + 1)}>
            Tekrar dene
          </button>
        </p>
      )}
      {kind === 'product' &&
        tab !== 'pool' &&
        (catalogLoading && !catalog.length ? (
          <p role="status">Yükleniyor…</p>
        ) : (
          <IdeaCatalog
            key={tab}
            entries={catalog}
            ideas={rows}
            kind={tab === 'guide' ? 'product' : tab}
            admin={admin}
            onChanged={() => setCatalogRevision((n) => n + 1)}
          />
        ))}
      {tab === 'pool' && (
        <>
          <div
            role="search"
            className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3"
          >
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" />
              <input
                className={filterInput + ' w-full rounded-xl py-2.5 pl-10 focus:outline-none focus:ring-2 focus:ring-ice-500/30'}
                type="search"
                aria-label="Fikir ara"
                placeholder="Fikir, başlık veya sorumlu ara…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className={filterInput + ' w-auto max-w-full'}
              aria-label="Durum filtresi"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Tüm durumlar</option>
              {Object.entries(statuses).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select
              className={filterInput + ' w-auto max-w-full'}
              aria-label="Öncelik filtresi"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            >
              <option value="">Tüm öncelikler</option>
              {Object.entries(priorities).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="glass-card rounded-xl overflow-x-auto">
            <table className="min-w-[800px] w-full text-left text-xs">
              <thead>
                <tr>
                  {[
                    kind === 'product' ? 'Ürün / fikir' : labels.subject,
                    labels.category,
                    'Fikir',
                    'Sahip',
                    'Sorumlu',
                    'Öncelik',
                    'Durum',
                    'İşlem',
                  ].map((h) => (
                    <th
                      key={h}
                      scope="col"
                      className="px-2.5 py-2 text-[10px] font-normal text-[var(--text-secondary)]"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading && !rows.length ? (
                  <tr>
                    <td colSpan={8} className="p-6" role="status">
                      Yükleniyor…
                    </td>
                  </tr>
                ) : !filtered.length ? (
                  <tr>
                    <td colSpan={8} className="p-6">
                      Henüz eşleşen fikir yok.
                    </td>
                  </tr>
                ) : (
                  filtered.slice((current - 1) * 10, current * 10).map((r) => (
                    <tr key={r.id} className="group border-t border-[var(--border-color)] hover:bg-white/5">
                      <td className="p-2.5 max-w-[180px]">
                        <button
                          type="button"
                          className="block text-left font-medium text-[var(--text-primary)] hover:text-ice-400"
                          onClick={() => setDetail(r)}
                        >
                          {kind === 'product' ? catalogName(r) : r.subject}
                        </button>
                        {kind === 'product' && (
                          <span className="block text-[10px] text-[var(--text-secondary)]">{r.subject}</span>
                        )}
                      </td>
                      <td className="p-2.5 text-[10px] text-[var(--text-secondary)]">{r.category}</td>
                      <td className="p-2.5 max-w-[260px]">
                        <button
                          className="text-left text-[11px] text-[var(--text-secondary)] line-clamp-2 hover:text-ice-400"
                          onClick={() => {
                            setDetail(r);
                          }}
                        >
                          {r.idea}
                        </button>
                      </td>
                      <td className="p-2.5 text-[11px] text-[var(--text-secondary)]">
                        {r.created_by_name}
                        <span className="block text-[10px] text-[var(--text-muted)]">
                          {new Date(r.created_at).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })}
                        </span>
                      </td>
                      <td className="p-2.5 text-[11px] text-[var(--text-secondary)]">
                        {members.find((m) => m.id === r.responsible_id)?.name ?? '—'}
                      </td>
                      <td className="p-2.5">
                        <span
                          className={
                            'inline-flex rounded-md px-1.5 py-0.5 text-[10px] whitespace-nowrap ' +
                            (ideaPriorityClasses[r.priority] ?? '')
                          }
                        >
                          {priorities[r.priority as keyof typeof priorities] ?? r.priority}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <span
                          className={
                            'inline-flex rounded-md px-1.5 py-0.5 text-[10px] whitespace-nowrap ' +
                            (ideaStatusClasses[r.status] ?? '')
                          }
                        >
                          {statuses[r.status as keyof typeof statuses] ?? r.status}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex w-max items-center gap-1 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                          <button
                            type="button"
                            title="Görüntüle"
                            aria-label={r.subject + ' görüntüle'}
                            className="rounded p-1 hover:bg-white/10"
                            onClick={() => setDetail(r)}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canEdit(r) && (
                            <>
                              <button
                                type="button"
                                title="Düzenle"
                                aria-label={r.subject + ' düzenle'}
                                className="rounded p-1 hover:bg-white/10"
                                onClick={() => start(r)}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Sil"
                                aria-label={r.subject + ' sil'}
                                className="rounded p-1 text-red-400 hover:bg-red-500/10"
                                disabled={busy}
                                onClick={() => void remove(r)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <footer className="flex justify-between items-center text-sm">
            <span>
              {filtered.length}/{rows.length} fikir · {current}/{max} {loading ? ' · Güncelleniyor…' : ''}
            </span>
            <div className="flex flex-wrap gap-2">
              {(query || status || priority) && (
                <button
                  className={button}
                  onClick={() => {
                    setQuery('');
                    setStatus('');
                    setPriority('');
                    setPage(1);
                  }}
                >
                  Filtreleri temizle
                </button>
              )}
              <button
                className={button}
                disabled={current === 1}
                onClick={() => {
                  setPage(current - 1);
                }}
              >
                Önceki
              </button>
              <button
                className={button}
                disabled={current === max}
                onClick={() => {
                  setPage(current + 1);
                }}
              >
                Sonraki
              </button>
            </div>
          </footer>
        </>
      )}
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) closeForm();
        }}
        aria-label={editing ? 'Fikri düzenle' : 'Fikir ekle'}
        className="!m-auto backdrop:bg-black/55 w-[min(820px,95vw)] max-h-[90dvh] overflow-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 text-[var(--text-primary)]"
      >
        <form className="space-y-3" onSubmit={save}>
          <header className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{editing ? 'Fikri düzenle' : 'Fikir ekle'}</h2>
            <button
              type="button"
              aria-label="Taslağı sakla ve kapat"
              title="Taslağı sakla ve kapat"
              disabled={busy}
              className="rounded p-2 hover:bg-white/10"
              onClick={closeForm}
            >
              <X className="h-5 w-5" />
            </button>
          </header>
          <fieldset disabled={busy} className="space-y-3">
            {kind === 'product' ? (
              <>
                <ProductIdeaFields
                  draft={draft}
                  onChange={setDraft}
                  entries={catalog}
                  published={!!converted}
                  readOnly={!admin && editingRow?.status === 'completed'}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  {field('subject', labels.subject, true)}
                  {responsible}
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-[var(--text-secondary)]">{labels.hint}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {field('category', labels.category, true, 150)}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field('subject', labels.subject, true)}
                  {responsible}
                </div>
              </>
            )}
            {area('idea', 'Fikir', true)}
            {area('benefit', labels.benefit, true)}
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="text-sm">
                Öncelik
                <select
                  className={input + ' text-sm'}
                  value={draft.priority}
                  onChange={(e) => set('priority', e.target.value)}
                >
                  {Object.entries(priorities)
                    .filter(([v]) => v !== 'urgent' || draft.priority === 'urgent')
                    .map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                </select>
              </label>
              {admin ? (
                select('status', 'Durum', statuses)
              ) : (
                <label className="text-sm">
                  Durum
                  <input
                    className={input + ' text-sm'}
                    readOnly
                    value={statuses[draft.status as keyof typeof statuses] ?? draft.status}
                  />
                </label>
              )}
              <label className="text-sm">
                Hedef tarih
                <input
                  className={input + ' text-sm'}
                  type="date"
                  value={draft.target_date}
                  onChange={(e) => set('target_date', e.target.value)}
                />
              </label>
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="text-red-400">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={button} disabled={busy} onClick={closeForm}>
              Taslağı sakla ve kapat
            </button>
            <button
              type="button"
              className={button}
              disabled={busy}
              onClick={() => {
                if (!keepDraft || window.confirm('Taslak silinsin mi?')) clear();
              }}
            >
              Taslağı sil
            </button>
            <button type="submit" className={button + ' bg-ice-500/15'} disabled={busy || loading || catalogLoading}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={detailDialog}
        onCancel={() => setDetail(null)}
        aria-label="Fikir ayrıntıları"
        className="!m-auto backdrop:bg-black/55 w-[min(640px,95vw)] max-h-[90dvh] overflow-auto rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 text-[var(--text-primary)]"
      >
        {detail && (
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">{detail.subject}</h2>
            <p>
              {detail.category} · {statuses[detail.status as keyof typeof statuses]}
            </p>
            <p className="whitespace-pre-wrap">{detail.idea}</p>
            <h3 className="font-semibold">{labels.benefit}</h3>
            <p className="whitespace-pre-wrap">{detail.benefit}</p>
            <p>
              Referans:{' '}
              {referenceLink(detail.reference) ? (
                <a
                  href={referenceLink(detail.reference)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {detail.reference}
                </a>
              ) : (
                detail.reference || '—'
              )}
            </p>
            <p>
              Sahip: {detail.created_by_name} · {new Date(detail.created_at).toLocaleDateString('tr-TR')}
            </p>
            <p>Sorumlu: {members.find((m) => m.id === detail.responsible_id)?.name ?? 'Atanmadı / aktif değil'}</p>
            {kind === 'product' && (
              <>
                <p>Ana kategori · {catalogName(detail)}</p>
                {detailEntry && (
                  <p className="text-sm text-emerald-400">
                    {detailEntry.kind === 'product'
                      ? 'Ürün rehberi'
                      : detailEntry.kind === 'independent'
                        ? 'Bağımsız fikirler'
                        : detail.catalog_scope === 'academy'
                          ? 'TTC Akademi'
                          : 'Ürün özellikleri'}{' '}
                    · {detailEntry.name}
                  </p>
                )}
              </>
            )}
            <p>
              Hedef: {detail.target || '—'} · {detail.target_date || '—'}
            </p>
            <p className="whitespace-pre-wrap">Karar: {detail.decision || '—'}</p>
            <p>
              Karar veren: {detail.decided_by_name || '—'} ·{' '}
              {detail.decided_at ? new Date(detail.decided_at).toLocaleString('tr-TR') : '—'}
            </p>
            <div className="flex gap-2 justify-end">
              {canEdit(detail) && (
                <button className={button} onClick={() => start(detail)}>
                  Düzenle
                </button>
              )}
              <button className={button} onClick={() => setDetail(null)}>
                Kapat
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
