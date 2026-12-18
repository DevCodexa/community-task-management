export type IdeaKind = 'product' | 'community' | 'social';
export const ideaTitles: Record<IdeaKind, string> = {
  product: 'Ürün Fikir Ünitesi',
  community: 'Topluluk Fikir Ünitesi',
  social: 'Sosyal Medya Fikir Ünitesi',
};
export const ideaLabels: Record<IdeaKind, { category: string; subject: string; benefit: string; hint: string }> = {
  product: {
    category: 'Öneri türü',
    subject: 'Fikir başlığı',
    benefit: 'Kullanıcı faydası',
    hint: 'Fikrin kategorisini ve öneri türünü seçin.',
  },
  community: {
    category: 'Kategori',
    subject: 'Partner / hedef kitle',
    benefit: 'Karşılıklı fayda',
    hint: 'İş birliği, etkinlik, network',
  },
  social: {
    category: 'Format',
    subject: 'Kanal',
    benefit: 'Hedef fayda',
    hint: 'Instagram, LinkedIn, TikTok, GitHub veya yeni kanal',
  },
};
export const statuses = {
  new: 'Yeni',
  review: 'Değerlendiriliyor',
  waiting: 'Beklemede',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
  implementing: 'Uygulamada',
  completed: 'Tamamlandı',
};
export const priorities = {
  unspecified: 'Belirlenmedi',
  low: 'Düşük',
  normal: 'Orta',
  high: 'Yüksek',
  urgent: 'Acil (önceki kayıt)',
};
export type Draft = {
  catalog_scope: string;
  catalog_id: string;
  category: string;
  subject: string;
  idea: string;
  benefit: string;
  reference: string;
  priority: string;
  status: string;
  decision: string;
  responsible_id: string;
  target: string;
  target_date: string;
  review_date: string;
};
export type Idea = Omit<Draft, 'responsible_id' | 'target_date' | 'review_date' | 'catalog_id' | 'catalog_scope'> & {
  catalog_id?: string | null;
  catalog_scope?: string;
  id: string;
  kind: IdeaKind;
  responsible_id: string | null;
  target_date: string | null;
  review_date: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  decided_by_name: string | null;
  decided_at: string | null;
};
export const blankIdea: Draft = {
  catalog_scope: 'independent',
  catalog_id: '',
  category: '',
  subject: '',
  idea: '',
  benefit: '',
  reference: '',
  priority: 'unspecified',
  status: 'new',
  decision: '',
  responsible_id: '',
  target: '',
  target_date: '',
  review_date: '',
};
export function ideaCounts(rows: readonly { status: string }[]) {
  return {
    total: rows.length,
    new: rows.filter((x) => x.status === 'new').length,
    approved: rows.filter((x) => x.status === 'approved').length,
    waiting: rows.filter((x) => x.status === 'waiting').length,
  };
}
export function ideaPayload(kind: IdeaKind, d: Draft, review: boolean) {
  const selection = kind === 'product' ? productSelection(d) : {};
  const base = {
    ...selection,
    category: d.category.trim(),
    subject: d.subject.trim(),
    idea: d.idea.trim(),
    benefit: d.benefit.trim(),
    reference: d.reference.trim(),
    priority: d.priority,
    target: d.target.trim(),
    target_date: d.target_date || null,
  };
  if (!base.category || !base.subject || !base.idea || !base.benefit)
    throw Error('Kategori, alan, fikir ve fayda zorunludur.');
  return review
    ? {
        ...base,
        status: d.status,
        decision: d.decision.trim(),
        responsible_id: d.responsible_id || null,
        review_date: kind === 'product' ? null : d.review_date || null,
      }
    : base;
}
export function referenceLink(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}
export const productGuide = [
  ['FIRST', 'Deneyim', 'Açık kaynak projeleri ve görünür katkı'],
  ['STEP', 'Kazanç', 'Doğrulanmış öğrenciler için ücretli iş/proje fırsatları'],
  ['INTO', 'Kariyer', 'Mentorluk ve kariyer gelişimi'],
  ['PATH', 'Yarışma', 'Teknoloji yarışmaları ve challenge’lar'],
];

export const ideaStatusClasses: Record<string, string> = {
  new: 'bg-slate-500/15 text-slate-400',
  review: 'bg-orange-500/15 text-orange-400',
  waiting: 'bg-amber-500/15 text-amber-400',
  approved: 'bg-emerald-500/15 text-emerald-400',
  rejected: 'bg-red-500/15 text-red-400',
  implementing: 'bg-sky-500/15 text-sky-400',
  completed: 'bg-emerald-500/20 text-emerald-400',
};
export const ideaPriorityClasses: Record<string, string> = {
  unspecified: 'bg-slate-500/15 text-slate-400',
  low: 'bg-sky-500/15 text-sky-400',
  normal: 'bg-emerald-500/15 text-emerald-400',
  high: 'bg-orange-500/15 text-orange-400',
  urgent: 'bg-red-500/15 text-red-400',
};
export const productProposalTypes = ['Yeni ürün', 'Yeni özellik', 'Süreç', 'Araştırma', 'Pilot'] as const;

export function proposalOptions(scope: string, _current = '') {
  const options = new Set<string>(productProposalTypes);
  if (scope === 'product') options.delete('Yeni ürün');
  return Array.from(options);
}

export function normalizeProductDraft(draft: Draft): Draft {
  const scope = draft.catalog_scope || 'independent';
  const category = draft.category.trim();
  return {
    ...draft,
    catalog_scope: scope,
    category: proposalOptions(scope).includes(category) ? category : '',
    catalog_id: scope === 'independent' || (scope === 'academy' && category === 'Yeni ürün') ? '' : draft.catalog_id,
  };
}

export function changeProductScope(draft: Draft, scope: string) {
  return normalizeProductDraft({ ...draft, catalog_scope: scope, catalog_id: '' });
}

function productSelection(draft: Draft) {
  const { catalog_scope, catalog_id, category } = normalizeProductDraft(draft);
  if (draft.category.trim() && !proposalOptions(catalog_scope).includes(draft.category.trim())) throw Error('Geçerli bir öneri türü seçin.');
  if (!['independent', 'product', 'academy'].includes(catalog_scope)) throw Error('Ana kategori seçin.');
  if (category && !proposalOptions(catalog_scope).includes(category)) throw Error('Geçerli bir öneri türü seçin.');
  if (catalog_scope === 'product') {
    if (!catalog_id) throw Error('İlgili ürünü seçin.');
    if (!category) throw Error('Mevcut ürün için geçerli bir öneri türü seçin.');
  }
  return { catalog_scope, catalog_id: catalog_id || null };
}
