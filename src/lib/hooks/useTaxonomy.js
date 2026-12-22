'use client';

import { useMemo } from 'react';

import { flattenCategories } from '@/lib/catalogue';
import { taxonomyService } from '@/lib/services/catalogue';

import { useResource } from './useResource';

const skip = () => Promise.resolve(null);

/**
 * Catalogue lookups for pickers and labels: only the lists asked for are loaded.
 * `categories` is the tree; `flatCategories` the same in tree order with `path`.
 *
 * @param {{ categories?: boolean, brands?: boolean, tags?: boolean, ranges?: boolean, attributes?: boolean }} want
 */
export function useTaxonomy(want) {
  const categories = useResource(want.categories ? () => taxonomyService.listCategories() : skip, [Boolean(want.categories)]);
  const brands = useResource(want.brands ? () => taxonomyService.listBrands() : skip, [Boolean(want.brands)]);
  const tags = useResource(want.tags ? () => taxonomyService.listTags() : skip, [Boolean(want.tags)]);
  const ranges = useResource(want.ranges ? () => taxonomyService.listRanges() : skip, [Boolean(want.ranges)]);
  const attributes = useResource(want.attributes ? () => taxonomyService.listAttributes() : skip, [Boolean(want.attributes)]);

  const flatCategories = useMemo(() => flattenCategories(categories.data ?? []), [categories.data]);

  return { categories, flatCategories, brands, tags, ranges, attributes };
}
