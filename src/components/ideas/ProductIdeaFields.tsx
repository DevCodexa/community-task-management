import { changeProductScope, normalizeProductDraft, proposalOptions, type Draft } from '../../lib/ideas';
import type { CatalogEntry } from './IdeaCatalog';

const control =
  'block w-full min-w-0 mt-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-sm disabled:opacity-75';

type Props = {
  draft: Draft;
  onChange: (next: Draft) => void;
  entries: CatalogEntry[];
  published: boolean;
  readOnly: boolean;
};

export function ProductIdeaFields({ draft, onChange, entries, published, readOnly }: Props) {
  const { catalog_scope: scope, catalog_id: id, category } = draft;
  const product = scope === 'product';
  const academy = scope === 'academy';
  const newProduct = category === 'Yeni ürün';
  const showTarget = product || (academy && !newProduct);
  const targets = entries.filter((entry) => entry.kind === scope);
  const target = targets.find((entry) => entry.id === id);
  const fixed = published || readOnly;

  const destination = product
    ? target && 'Ürün rehberi → ' + target.name + ' → Özellikler'
    : academy
      ? 'TTC Akademi' + (target ? ' → ' + target.name : '')
      : newProduct
        ? 'Ürün rehberi'
        : 'Bağımsız fikirler';

  return (
    <div className="space-y-2">
      <div className={'grid gap-3 ' + (showTarget ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        <label className="min-w-0 text-sm">
          Ana kategori
          <select
            className={control}
            value={scope}
            disabled={fixed}
            onChange={(e) => onChange(changeProductScope(draft, e.target.value))}
          >
            <option value="independent">Bağımsız fikir</option>
            <option value="product">Ürün</option>
            <option value="academy">TTC Akademi</option>
          </select>
        </label>
        {showTarget && (
          <label className="min-w-0 text-sm">
            {product ? 'İlgili ürün' : 'İlgili akademi çalışması'}
            <select
              className={control}
              required={product}
              value={target?.id ?? ''}
              disabled={fixed}
              onChange={(e) => onChange({ ...draft, catalog_id: e.target.value })}
            >
              <option value="" disabled={product}>
                {product ? 'Ürün seçin' : 'Yeni akademi çalışması'}
              </option>
              {targets.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="min-w-0 text-sm">
          Öneri türü
          <select
            className={control}
            required
            value={category}
            disabled={readOnly || (published && scope === 'independent' && newProduct)}
            onChange={(e) => onChange(normalizeProductDraft({ ...draft, category: e.target.value }))}
          >
            <option value="" disabled>
              Seçiniz
            </option>
            {proposalOptions(scope, category).map((value) => (
              <option key={value} disabled={published && value === 'Yeni ürün' && (scope === 'independent' || !!id)}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
      {published ? (
        <p className="text-xs text-[var(--text-secondary)]">
          Bu fikir aktarıldı. Hedefi değiştirmek için önce ilgili listedeki kaydı silin.
        </p>
      ) : (
        category &&
        destination && (
          <p className="text-xs text-[var(--text-secondary)]">
            Tamamlandığında <strong>{destination}</strong> bölümüne eklenir.
          </p>
        )
      )}
    </div>
  );
}
