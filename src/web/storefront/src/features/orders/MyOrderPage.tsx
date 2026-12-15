import { zodResolver } from '@hookform/resolvers/zod';
import { findOrder, findOrderByToken, type Order } from '@storefront/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { FormField } from '../../components/FormField';
import { formMessages } from '../../i18n';
import { PageMeta } from '../seo/PageMeta';
import { useT } from '../store-settings/useStoreSettings';
import { myOrderFailure } from './myOrderFailure';
import { myOrderSchema } from './myOrderValidation';
import { OrderView } from './OrderView';

const { read } = formMessages;

function LookupForm({ onFound }: { onFound: (order: Order) => void }) {
  const t = useT();
  // The error of the field stays until the next try, as the buyer types (decision 0040).
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(myOrderSchema),
    defaultValues: { number: '', email: '' },
    reValidateMode: 'onSubmit',
  });
  const search = useMutation({
    mutationFn: ({ number, email }: { number: number; email: string }) => findOrder(number, email),
    onSuccess: onFound,
  });

  const submit = handleSubmit((input) => {
    search.mutate(input);
  });

  const numberError = read(errors.number);
  const emailError = read(errors.email);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
      className="checkout-fields"
    >
      <p>{t('myOrder.intro')}</p>
      {search.isError && <p role="alert">{t(myOrderFailure(search.error))}</p>}
      <FormField
        id="my-order-number"
        name="number"
        label={t('myOrder.number')}
        hint={t('myOrder.numberHint')}
        error={numberError === undefined ? undefined : t(numberError)}
      >
        {(control) => (
          <input
            {...control}
            {...register('number')}
            type="text"
            inputMode="numeric"
            autoComplete="off"
          />
        )}
      </FormField>
      <FormField
        id="my-order-email"
        name="email"
        label={t('myOrder.email')}
        error={emailError === undefined ? undefined : t(emailError)}
      >
        {(control) => (
          <input {...control} {...register('email')} type="email" autoComplete="email" />
        )}
      </FormField>
      <button type="submit" className="button" disabled={search.isPending}>
        {search.isPending ? t('myOrder.searching') : t('myOrder.submit')}
      </button>
    </form>
  );
}

/** The order that the key of the link in an email belongs to. A key that is wrong sends the buyer to the form. */
function TokenOrder({ token }: { token: string }) {
  const t = useT();
  const { data, isError, isPending } = useQuery({
    queryKey: ['my-order', 'token', token],
    queryFn: ({ signal }) => findOrderByToken(token, signal),
    retry: false,
    // The key is a secret in an address: the answer is not kept for a later visit.
    gcTime: 0,
  });

  if (isPending) {
    return <p role="status">{t('myOrder.loading')}</p>;
  }
  if (isError) {
    return (
      <>
        <p role="alert">{t('myOrder.error.badLink')}</p>
        <Link className="button" to="/my-order">
          {t('myOrder.title')}
        </Link>
      </>
    );
  }
  return <OrderView order={data} />;
}

/**
 * `/my-order`. A buyer without an account sees the order again (decision 0036): by the key in the link of the email
 * (`?token=`), or by typing the number and the email. The page is kept out of search results, and the answer is
 * kept only in this page.
 */
export function MyOrderPage() {
  const t = useT();
  const [params] = useSearchParams();
  const token = params.get('token');
  const [found, setFound] = useState<Order | null>(null);

  return (
    <>
      <PageMeta pageTitle={t('myOrder.title')} noindex />
      <h1>{t('myOrder.title')}</h1>
      {token !== null && token !== '' ? (
        <TokenOrder token={token} />
      ) : found === null ? (
        <LookupForm onFound={setFound} />
      ) : (
        <>
          <OrderView order={found} />
          <button
            type="button"
            className="button"
            onClick={() => {
              setFound(null);
            }}
          >
            {t('myOrder.another')}
          </button>
        </>
      )}
    </>
  );
}
