import type { FieldError, UseFormRegister } from 'react-hook-form';
import { FormField } from '../../components/FormField';
import { formMessages, t } from '../../i18n';
import type { TariffFormValues } from './shippingValidation';

const { read } = formMessages;

/** The translated message of a field, or undefined when the field has no error. */
function message(error: FieldError | undefined): string | undefined {
  const key = read(error);
  return key === undefined ? undefined : t(key);
}

/** The field of the step at `index`. The lint rule keeps numbers out of template strings, so the path is joined. */
function stepField(index: number, field: 'weight' | 'price') {
  return ['steps', String(index), field].join('.') as `steps.${number}.${typeof field}`;
}

interface TariffStepFieldsProps {
  /** The place of the row in the form, from 0. */
  index: number;
  /** A key of the row that stays while it is edited, for the ids of its fields. */
  rowKey: string;
  currency: string;
  register: UseFormRegister<TariffFormValues>;
  errors: { weight?: FieldError; price?: FieldError } | undefined;
  onRemove: () => void;
}

/** One step of the tariff: the heaviest parcel it covers, its price, and a button that removes it. */
export function TariffStepFields({
  index,
  rowKey,
  currency,
  register,
  errors,
  onRemove,
}: TariffStepFieldsProps) {
  const number = String(index + 1);
  return (
    <fieldset className="tariff-step">
      <legend>{t('shipping.step', { number })}</legend>
      <FormField
        id={`shipping-weight-${rowKey}`}
        name={stepField(index, 'weight')}
        label={t('shipping.weight')}
        error={message(errors?.weight)}
      >
        {(control) => (
          <input
            {...control}
            {...register(stepField(index, 'weight'))}
            type="text"
            inputMode="numeric"
            autoComplete="off"
          />
        )}
      </FormField>
      <FormField
        id={`shipping-price-${rowKey}`}
        name={stepField(index, 'price')}
        label={t('shipping.price', { currency })}
        error={message(errors?.price)}
      >
        {(control) => (
          <input
            {...control}
            {...register(stepField(index, 'price'))}
            type="text"
            inputMode="decimal"
            autoComplete="off"
          />
        )}
      </FormField>
      <button type="button" onClick={onRemove}>
        {t('shipping.remove', { number })}
      </button>
    </fieldset>
  );
}
