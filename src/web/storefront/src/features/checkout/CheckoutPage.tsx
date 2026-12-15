import { zodResolver } from '@hookform/resolvers/zod';
import { formatMoney } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { CatalogError } from '../../components/CatalogError';
import { LoadingStatus } from '../../components/LoadingStatus';
import { useCartQuery } from '../../components/useCartQuery';
import { formMessages } from '../../i18n';
import { PageMeta } from '../seo/PageMeta';
import { useStoreSettings, useT } from '../store-settings/useStoreSettings';
import { checkoutFailure } from './checkoutErrors';
import {
  CHECKOUT_FIELDS,
  checkoutSchema,
  type CheckoutField,
  type CheckoutValues,
} from './checkoutValidation';
import { CheckoutFields } from './CheckoutFields';
import { CheckoutLines } from './CheckoutLines';
import { usePlaceOrder } from './usePlaceOrder';
import { ShippingSection } from './ShippingSection';
import { useShippingQuery } from './useShippingQuery';

const { read } = formMessages;

const EMPTY_VALUES: CheckoutValues = {
  name: '',
  email: '',
  phone: '',
  street: '',
  city: '',
  postalCode: '',
  termsAccepted: false,
};

/** `/checkout`. Contact and address, a look at the order, the terms, and one button that places it. Kept out of search results. */
export function CheckoutPage() {
  const t = useT();
  const { defaultCurrency, defaultLocale } = useStoreSettings();
  const { data: cart, isError, refetch } = useCartQuery();
  const placeOrder = usePlaceOrder();
  const [chosenCode, setChosenCode] = useState<string | null>(null);
  // An error goes away as soon as the buyer changes its field (`clearErrors`), and the form judges again only on the
  // next try (decision 0040). The page sets the focus itself, in the order of the form: the terms are registered before
  // the fields of `CheckoutFields`, so the library would focus them first.
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(checkoutSchema),
    defaultValues: EMPTY_VALUES,
    reValidateMode: 'onSubmit',
    shouldFocusError: false,
  });

  function focusFirst(invalid: (field: CheckoutField) => boolean) {
    const first = CHECKOUT_FIELDS.find(invalid);
    if (first !== undefined) {
      setFocus(first);
    }
  }

  const failure = placeOrder.error ? checkoutFailure(placeOrder.error) : null;
  // A line that cannot be bought stops the order here; the server would refuse it too.
  const hasBlockedLine = cart?.lines.some((line) => line.state !== 'Available') ?? false;
  // The delivery is priced for the lines that can be ordered, so it waits for a cart with something to deliver.
  const shipping = useShippingQuery(cart !== undefined && cart.lines.length > 0 && !hasBlockedLine);
  const methods = shipping.data?.methods ?? [];
  const chosen = methods.find((method) => method.code === chosenCode) ?? methods[0];

  const send = handleSubmit(
    (input) => {
      if (cart === undefined || chosen === undefined) {
        return;
      }
      placeOrder.mutate(
        { ...input, shippingMethod: chosen.code, expectedTotal: cart.total + chosen.amount },
        {
          onError: (error) => {
            const refused = checkoutFailure(error);
            if (refused.kind === 'fields') {
              // What the server refused, as the message under each field it named.
              for (const field of refused.fields) {
                setError(field, {
                  message:
                    field === 'termsAccepted'
                      ? 'checkout.error.terms'
                      : 'checkout.error.invalidField',
                });
              }
              focusFirst((field) => refused.fields.includes(field));
            }
          },
        },
      );
    },
    (invalid) => {
      focusFirst((field) => invalid[field] !== undefined);
    },
  );

  function submit(event: SyntheticEvent<HTMLFormElement>) {
    if (
      cart === undefined ||
      chosen === undefined ||
      placeOrder.isPending ||
      isSubmitting ||
      hasBlockedLine
    ) {
      event.preventDefault();
      return;
    }
    void send(event);
  }

  const termsError = read(errors.termsAccepted);

  let content;
  if (!cart) {
    content = isError ? (
      <CatalogError message={t('cart.loadError')} onRetry={() => void refetch()} />
    ) : (
      <LoadingStatus />
    );
  } else if (cart.lines.length === 0) {
    content = (
      <div className="empty-state">
        <p>{t('cart.empty')}</p>
        <Link className="button" to="/">
          {t('cart.emptyAction')}
        </Link>
      </div>
    );
  } else {
    content = (
      <form className="checkout-page" noValidate onSubmit={submit}>
        <CheckoutFields register={register} clearErrors={clearErrors} errors={errors} />
        <section className="checkout-review" aria-labelledby="checkout-review-title">
          <h2 id="checkout-review-title">{t('checkout.review')}</h2>
          {cart.lines.some((line) => line.fulfilmentType === 'MadeToOrder') && (
            <p className="cart-made-to-order-note">{t('cart.madeToOrderNote')}</p>
          )}
          <CheckoutLines cart={cart} />
          <ShippingSection query={shipping} chosen={chosen} onChoose={setChosenCode} />
          <p className="cart-subtotal">
            <span>{t('checkout.itemsTotal')}</span>
            <span>{formatMoney(cart.total, defaultCurrency, defaultLocale)}</span>
          </p>
          {chosen !== undefined && (
            <p className="cart-subtotal">
              <span>{t('checkout.shippingTotal')}</span>
              <span>{formatMoney(chosen.amount, defaultCurrency, defaultLocale)}</span>
            </p>
          )}
          <p className="cart-subtotal checkout-total">
            <span>{t('checkout.total')}</span>
            <strong>
              {formatMoney(cart.total + (chosen?.amount ?? 0), defaultCurrency, defaultLocale)}
            </strong>
          </p>
          {hasBlockedLine && (
            <p className="checkout-blocked">
              {t('checkout.blockedLine')} <Link to="/cart">{t('checkout.toCart')}</Link>
            </p>
          )}
          {failure?.kind === 'notice' && (
            <div className="checkout-notice" role="alert">
              <p>{t(failure.message)}</p>
              {failure.toCart && <Link to="/cart">{t('checkout.toCart')}</Link>}
            </div>
          )}
          <div className="field field-check">
            <input
              id="checkout-terms"
              type="checkbox"
              aria-invalid={termsError === undefined ? undefined : true}
              aria-describedby={termsError === undefined ? undefined : 'checkout-terms-error'}
              {...register('termsAccepted', {
                onChange: () => {
                  clearErrors('termsAccepted');
                },
              })}
            />
            <label htmlFor="checkout-terms">{t('checkout.terms')}</label>
            {termsError !== undefined && (
              <p id="checkout-terms-error" className="field-error">
                {t(termsError)}
              </p>
            )}
          </div>
          <button
            type="submit"
            aria-disabled={placeOrder.isPending || hasBlockedLine || chosen === undefined}
          >
            {placeOrder.isPending ? t('checkout.submitting') : t('checkout.submit')}
          </button>
        </section>
      </form>
    );
  }

  return (
    <>
      <PageMeta pageTitle={t('checkout.title')} noindex />
      <h1>{t('checkout.title')}</h1>
      {content}
    </>
  );
}
