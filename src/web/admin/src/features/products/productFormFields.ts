import type { AdminCategory } from '@storefront/shared';
import { buildCategoryTree } from '../../components/categoryTree';

/** The fields above the stock of the variants, in the order of the form (F19). */
export const FIELDS_BEFORE_STOCK = [
  'categoryId',
  'name',
  'slug',
  'shortDescription',
  'description',
  'fulfilmentType',
  'leadTimeDays',
] as const;

/** The fields below the stock of the variants, in the order of the form. */
export const FIELDS_AFTER_STOCK = ['seoTitle', 'seoDescription'] as const;

/**
 * The field of the stock of a variant, by its id and not by its place, so a typed value stays with its variant when the variants
 * are moved. The default values start `variantStock` as an object with every id, so react-hook-form writes into it; without
 * that object it would make an array for an id that looks like a number (a test covers it).
 */
export function stockField(variantId: string) {
  return `variantStock.${variantId}` as const;
}

/** The categories in the order of the tree, a subcategory after its parent and with the parent's name in front. */
export function categoryOptions(categories: readonly AdminCategory[]) {
  return buildCategoryTree(categories).flatMap((node) => [
    { id: node.category.id, label: node.category.name },
    ...node.children.map((child) => ({
      id: child.id,
      label: `${node.category.name} / ${child.name}`,
    })),
  ]);
}

/** A product is hidden from the shop when its category, or the parent of its category, is not active. */
export function isCategoryHidden(
  categories: readonly AdminCategory[],
  categoryId: string,
): boolean {
  const category = categories.find((item) => item.id === categoryId);
  if (!category) {
    return false;
  }
  const parent = categories.find((item) => item.id === category.parentId);
  return !category.isActive || (parent !== undefined && !parent.isActive);
}
