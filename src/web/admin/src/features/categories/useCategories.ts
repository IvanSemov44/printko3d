import {
  createCategory,
  moveCategory,
  setCategoryActive,
  updateCategory,
  type AdminCategory,
  type CategoryInput,
  type MoveDirection,
} from '@storefront/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ADMIN_CATEGORIES_KEY } from '../../components/useAdminCategories';

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CategoryInput) => createCategory(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ADMIN_CATEGORIES_KEY }),
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: { id: string; input: CategoryInput; version: number }) =>
      updateCategory(change.id, change.input, change.version),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ADMIN_CATEGORIES_KEY }),
  });
}

export function useSetCategoryActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: { id: string; isActive: boolean; version: number }) =>
      setCategoryActive(change.id, change.isActive, change.version),
    // After a failure too: a conflict means the list on screen is out of date.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ADMIN_CATEGORIES_KEY }),
  });
}

export function useMoveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: { id: string; direction: MoveDirection; version: number }) =>
      moveCategory(change.id, change.direction, change.version),
    onSuccess: (list: AdminCategory[]) => {
      queryClient.setQueryData(ADMIN_CATEGORIES_KEY, list);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ADMIN_CATEGORIES_KEY }),
  });
}
