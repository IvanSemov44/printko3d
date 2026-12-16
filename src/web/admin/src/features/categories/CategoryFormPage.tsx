import { Link, useParams } from 'react-router';
import { t } from '../../i18n';
import { useAdminCategories } from '../../components/useAdminCategories';
import { CategoryForm } from './CategoryForm';

/** Creates a category, or edits the one in the address (`/categories/:id`). */
export function CategoryFormPage() {
  const { id } = useParams();
  // No refetch in the background: the form keeps the version it was loaded with until the administrator reloads.
  const categories = useAdminCategories({ refetchInBackground: false });

  if (categories.isPending) {
    return <p role="status">{t('categories.loading')}</p>;
  }
  if (categories.isError) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('categories.error.loadFailed')}
        </p>
        <button
          type="button"
          onClick={() => {
            void categories.refetch();
          }}
        >
          {t('auth.retry')}
        </button>
      </>
    );
  }

  const category = id === undefined ? undefined : categories.data.find((item) => item.id === id);
  if (id !== undefined && category === undefined) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('categories.error.notFound')}
        </p>
        <Link to="/categories">{t('categories.backToList')}</Link>
      </>
    );
  }

  return (
    <CategoryForm
      // A new version after "Reload" starts the form again with what the server has now.
      key={category ? `${category.id}:${String(category.version)}` : 'new'}
      category={category}
      categories={categories.data}
      onReload={() => {
        void categories.refetch();
      }}
    />
  );
}
