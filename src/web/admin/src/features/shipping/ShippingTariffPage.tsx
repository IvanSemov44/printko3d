import { zodResolver } from '@hookform/resolvers/zod';
import {
  ApiError,
  currencyFractionDigits,
  formatMoneyInput,
  type ShippingTariffStep,
} from '@storefront/shared';
import { useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { t, type MessageKey } from '../../i18n';
import { useStoreMoney } from '../../components/useStoreMoney';
import { MAX_STEPS, tariffSchema } from './shippingValidation';
import { TariffStepFields } from './TariffStepFields';
import { useSaveShippingTariff, useShippingTariff } from './useShippingTariff';

interface FormProps {
  steps: readonly ShippingTariffStep[];
  currency: string;
  fractionDigits: number;
  onReload: () => void;
}

function TariffForm({ steps, currency, fractionDigits, onReload }: FormProps) {
  const save = useSaveShippingTariff();
  const addButton = useRef<HTMLButtonElement>(null);
  const toRows = (from: readonly ShippingTariffStep[]) =>
    from.map((step) => ({
      weight: String(step.maxWeightGrams),
      price: formatMoneyInput(step.price, fractionDigits),
    }));
  // The error of the field stays until the next try, as the administrator types (decision 0040).
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(tariffSchema(fractionDigits)),
    defaultValues: { steps: toRows(steps) },
    reValidateMode: 'onSubmit',
  });
  // Each row keeps its own id while it is edited, so its errors and its fields follow it.
  const { fields: rows, append, remove } = useFieldArray({ control, name: 'steps' });
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const [asking, setAsking] = useState(false);

  function add() {
    setSaved(false);
    // The weight of the new row gets the focus.
    append({ weight: '', price: '' });
  }

  function removeRow(index: number) {
    setSaved(false);
    remove(index);
    // The row that had the focus is gone; the button that adds one is where the focus can stay.
    addButton.current?.focus();
  }

  function send(sent: readonly ShippingTariffStep[]) {
    save.mutate(sent, {
      onSuccess: (result) => {
        setSaved(true);
        reset({ steps: toRows(result) });
      },
      onError: (error: Error) => {
        if (error instanceof ApiError && error.code === 'shipping.tariff_conflict') {
          setConflict(true);
        } else if (error instanceof ApiError && error.status === 400) {
          setFormError('shipping.error.rejected');
        } else {
          setFormError('shipping.error.saveFailed');
        }
      },
    });
  }

  const submit = handleSubmit((checked) => {
    // No step switches the delivery off, so the buyers cannot order: that is asked first.
    if (checked.length === 0) {
      setAsking(true);
      return;
    }
    send(checked);
  });

  return (
    <form
      onSubmit={(event) => {
        setFormError(null);
        setConflict(false);
        setSaved(false);
        void submit(event);
      }}
      // Any change in a field takes back "saved".
      onChange={() => {
        setSaved(false);
      }}
      noValidate
      aria-labelledby="shipping-title"
    >
      <h2 id="shipping-title">{t('shipping.title')}</h2>
      <p>{t('shipping.intro')}</p>

      {conflict ? (
        <div role="alert" className="form-error">
          <p>{t('shipping.error.conflict')}</p>
          <button type="button" onClick={onReload}>
            {t('shipping.reload')}
          </button>
        </div>
      ) : null}
      {formError ? (
        <p role="alert" className="form-error">
          {t(formError)}
        </p>
      ) : null}

      {rows.length === 0 ? <p className="field-hint">{t('shipping.empty')}</p> : null}
      {rows.map((row, index) => (
        <TariffStepFields
          key={row.id}
          index={index}
          rowKey={row.id}
          currency={currency}
          register={register}
          errors={errors.steps?.[index]}
          onRemove={() => {
            removeRow(index);
          }}
        />
      ))}

      <div className="form-actions">
        <button ref={addButton} type="button" onClick={add} disabled={rows.length >= MAX_STEPS}>
          {t('shipping.add')}
        </button>
        <button type="submit" disabled={save.isPending}>
          {save.isPending ? t('shipping.saving') : t('shipping.save')}
        </button>
      </div>
      <p role="status">{saved ? t('shipping.saved') : ''}</p>

      <ConfirmDialog
        open={asking}
        title={t('shipping.offDialog.title')}
        confirmLabel={t('shipping.offDialog.confirm')}
        cancelLabel={t('shipping.offDialog.cancel')}
        onConfirm={() => {
          setAsking(false);
          send([]);
        }}
        onCancel={() => {
          setAsking(false);
        }}
      >
        <p>{t('shipping.offDialog.message')}</p>
      </ConfirmDialog>
    </form>
  );
}

/** The screen of the delivery tariff: loads the steps and the currency of the shop, then shows the form. */
export function ShippingTariffPage() {
  const tariff = useShippingTariff();
  const money = useStoreMoney();
  // A new key builds the form again from the steps that were just loaded (after a conflict).
  const [formKey, setFormKey] = useState(0);

  if (tariff.isPending || money.isPending) {
    return <p role="status">{t('shipping.loading')}</p>;
  }
  if (tariff.isError || money.isError) {
    return (
      <>
        <p role="alert" className="form-error">
          {t('shipping.error.loadFailed')}
        </p>
        <button
          type="button"
          onClick={() => {
            void tariff.refetch();
            void money.refetch();
          }}
        >
          {t('shipping.retry')}
        </button>
      </>
    );
  }

  return (
    <TariffForm
      key={formKey}
      steps={tariff.data}
      currency={money.data.currency}
      fractionDigits={currencyFractionDigits(money.data.currency, money.data.locale)}
      onReload={() => {
        void tariff.refetch().then((result) => {
          if (result.isSuccess) {
            setFormKey((key) => key + 1);
          }
        });
      }}
    />
  );
}
