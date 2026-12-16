import type { AdminProductListItem } from '@storefront/shared';
import { Link } from 'react-router';
import { StatusBadge } from '../../components/StatusBadge';
import { t } from '../../i18n';
import { FULFILMENT_KEYS, STATUS_KEYS, STATUS_TONES } from './productLabels';

/** One product in the list: name and slug, category, status, fulfilment, variants, lowest price, stock and an edit link. */
export function ProductRow({
  product,
  priceText,
}: {
  product: AdminProductListItem;
  priceText: (minPrice: number) => string;
}) {
  return (
    <tr>
      <th scope="row">
        <strong>{product.name}</strong>
        <br />
        <span className="field-hint">{product.slug}</span>
      </th>
      <td>{product.categoryName}</td>
      <td>
        <StatusBadge tone={STATUS_TONES[product.status]}>
          {t(STATUS_KEYS[product.status])}
        </StatusBadge>
      </td>
      <td>{t(FULFILMENT_KEYS[product.fulfilmentType])}</td>
      <td className="num">{product.variantCount}</td>
      <td className="num">
        {product.minPrice === null ? t('products.table.noPrice') : priceText(product.minPrice)}
      </td>
      <td className="num">
        {product.totalStock === null ? t('products.table.noStock') : product.totalStock}
      </td>
      <td>
        <Link
          className="button secondary row-link"
          to={`/products/${product.id}`}
          aria-label={t('products.edit', { name: product.name })}
        >
          {t('products.editShort')}
        </Link>
      </td>
    </tr>
  );
}
