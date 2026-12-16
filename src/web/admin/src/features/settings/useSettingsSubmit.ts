import { ApiError, type AdminStoreSettings, type StoreSettingsInput } from '@storefront/shared';
import { useState, type SyntheticEvent } from 'react';
import type { UseFormHandleSubmit, UseFormSetError, UseFormSetValue } from 'react-hook-form';
import type { MessageKey } from '../../i18n';
import {
  SERVER_REJECTED_KEYS,
  SETTINGS_FIELD_ORDER,
  isSettingsField,
  type SettingsFormValues,
} from './settingsValidation';
import { useSaveStoreSettings } from './useStoreSettings';

/** A question asked before the save: a change of the currency, or switching off the demo bar. */
export type Confirmation = 'currency' | 'demo';

interface SettingsSubmitOptions {
  /** The settings the form was loaded with, with their version. */
  settings: AdminStoreSettings;
  handleSubmit: UseFormHandleSubmit<SettingsFormValues, StoreSettingsInput>;
  setError: UseFormSetError<SettingsFormValues>;
  setValue: UseFormSetValue<SettingsFormValues>;
}

/**
 * Saves the settings form: asks the questions a change needs first, sends the settings with their version, and puts an error of
 * the server next to its field or above the form.
 */
export function useSettingsSubmit({
  settings,
  handleSubmit,
  setError,
  setValue,
}: SettingsSubmitOptions) {
  const save = useSaveStoreSettings();
  const [formError, setFormError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  // The question that is on screen, the ones already answered "yes" for this save, and what will be sent.
  const [asking, setAsking] = useState<{
    kind: Confirmation;
    done: readonly Confirmation[];
    input: StoreSettingsInput;
  } | null>(null);

  function required(input: StoreSettingsInput): Confirmation[] {
    const list: Confirmation[] = [];
    if (input.defaultCurrency !== settings.defaultCurrency) {
      list.push('currency');
    }
    if (settings.isDemo && !input.isDemo) {
      list.push('demo');
    }
    return list;
  }

  function handleError(error: Error) {
    if (error instanceof ApiError && error.status === 409) {
      if (error.code === 'store_settings.currency_locked') {
        setError(
          'defaultCurrency',
          { type: 'server', message: 'settings.error.currencyLocked' },
          { shouldFocus: true },
        );
      } else {
        setConflict(true);
      }
    } else if (error instanceof ApiError && error.status === 400) {
      const rejected = error.fields.filter(isSettingsField);
      const first = SETTINGS_FIELD_ORDER.find((field) => rejected.includes(field));
      if (first === undefined) {
        setFormError('settings.error.rejected');
      } else {
        // Each rejected field gets its text; the focus goes to the first of them on the screen.
        for (const field of rejected) {
          setError(field, { type: 'server', message: SERVER_REJECTED_KEYS[field] });
        }
        setError(
          first,
          { type: 'server', message: SERVER_REJECTED_KEYS[first] },
          { shouldFocus: true },
        );
      }
    } else {
      setFormError('settings.error.saveFailed');
    }
  }

  function send(input: StoreSettingsInput) {
    save.mutate(
      { input, version: settings.version },
      {
        onSuccess: (result) => {
          setSaved(true);
          setValue('storeName', result.storeName);
          setValue('contactPhone', result.contactPhone);
          setValue('primaryColor', result.primaryColor);
        },
        onError: handleError,
      },
    );
  }

  /** Asks the next question that has not been answered yet, or sends the form when there is none. */
  function continueSave(input: StoreSettingsInput, done: readonly Confirmation[]) {
    const next = required(input).find((kind) => !done.includes(kind));
    if (next === undefined) {
      setAsking(null);
      send(input);
    } else {
      setAsking({ kind: next, done, input });
    }
  }

  const submit = handleSubmit((input) => {
    continueSave(input, []);
  });

  function onSubmit(event: SyntheticEvent<HTMLFormElement>) {
    setFormError(null);
    setConflict(false);
    setSaved(false);
    void submit(event);
  }

  // Any change in a field takes back "saved".
  function onChange() {
    setSaved(false);
  }

  function answerYes() {
    if (asking) {
      continueSave(asking.input, [...asking.done, asking.kind]);
    }
  }

  function answerNo() {
    setAsking(null);
  }

  return {
    onSubmit,
    onChange,
    formError,
    conflict,
    saved,
    asking: asking?.kind ?? null,
    answerYes,
    answerNo,
    isPending: save.isPending,
  };
}
