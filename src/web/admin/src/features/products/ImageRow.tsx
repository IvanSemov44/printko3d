import { imageUrl, type AdminImage, type AdminProduct } from '@storefront/shared';
import { useState } from 'react';
import { t } from '../../i18n';

/** Where an image moves in the list. */
export type Direction = 'Up' | 'Down';

/** The picture of one image, or a box with the same size when there is no address or the file does not load. */
function ImageThumb({ url, alt }: { url: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (url === null || failed) {
    return (
      <div className="image-thumb image-placeholder" role="img" aria-label={alt}>
        <span aria-hidden="true">{t('images.noPreview')}</span>
      </div>
    );
  }
  return (
    <img
      className="image-thumb"
      src={url}
      alt={alt}
      width={96}
      height={96}
      loading="lazy"
      onError={() => {
        setFailed(true);
      }}
    />
  );
}

export interface ImageRowProps {
  image: AdminImage;
  product: AdminProduct;
  imageBaseUrl: string | null;
  position: number;
  count: number;
  busy: boolean;
  onMove: (image: AdminImage, direction: Direction) => void;
  onPrimary: (image: AdminImage) => void;
  onEdit: (image: AdminImage) => void;
  onDelete: (image: AdminImage) => void;
}

/** One image of the list: its picture, alt text, primary mark and variant, and the buttons that act on it. */
export function ImageRow({
  image,
  product,
  imageBaseUrl,
  position,
  count,
  busy,
  onMove,
  onPrimary,
  onEdit,
  onDelete,
}: ImageRowProps) {
  const alt = { alt: image.altText };
  const variant = image.variantId
    ? product.variants.find((candidate) => candidate.id === image.variantId)
    : undefined;

  return (
    <div className={image.isPrimary ? 'category-row image-row primary' : 'category-row image-row'}>
      <ImageThumb url={imageUrl(imageBaseUrl, image.storageKey)} alt={image.altText} />
      <div className="category-info">
        <strong>{image.altText}</strong>
        {image.isPrimary ? <span className="badge">{t('images.primary')}</span> : null}
        <span className="category-meta">
          {variant ? t('images.forVariant', { name: variant.name }) : t('images.wholeProduct')}
        </span>
      </div>
      <div className="category-actions">
        <button
          type="button"
          id={`image-${image.id}-Up`}
          className="secondary"
          aria-label={t('images.moveUp', alt)}
          disabled={busy || position <= 0}
          onClick={() => {
            onMove(image, 'Up');
          }}
        >
          ↑
        </button>
        <button
          type="button"
          id={`image-${image.id}-Down`}
          className="secondary"
          aria-label={t('images.moveDown', alt)}
          disabled={busy || position >= count - 1}
          onClick={() => {
            onMove(image, 'Down');
          }}
        >
          ↓
        </button>
        <button
          type="button"
          className="secondary"
          aria-label={t('images.setPrimary', alt)}
          disabled={busy || image.isPrimary}
          onClick={() => {
            onPrimary(image);
          }}
        >
          {t('images.setPrimaryShort')}
        </button>
        <button
          type="button"
          className="secondary"
          aria-label={t('images.edit', alt)}
          disabled={busy}
          onClick={() => {
            onEdit(image);
          }}
        >
          {t('images.editShort')}
        </button>
        <button
          type="button"
          className="danger"
          aria-label={t('images.delete', alt)}
          disabled={busy}
          onClick={() => {
            onDelete(image);
          }}
        >
          {t('images.deleteShort')}
        </button>
      </div>
    </div>
  );
}
