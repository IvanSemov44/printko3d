import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api/client';

/**
 * Where the error of the server with one code goes: the field next to which it is shown and its text key. `status` is the HTTP
 * status the API sends the code with; the same code with another status is left to the general error of the page.
 */
export interface ServerFieldError<T extends FieldValues, K extends string> {
  readonly status: number;
  readonly field: Path<T>;
  readonly message: K;
}

/**
 * The messages of a form are the text keys of the application (decision 0040, F20), never texts: a schema says
 * `z.string().min(1, key('account.error.emailRequired'))`, and the page shows `t(read(errors.email))`. Each application makes
 * these once from its own translation file, as it does `createTranslator`.
 */
export function createFormMessages<K extends string>(
  messages: Readonly<Record<K, string>>,
  // NoInfer: the keys come from the translation file only, not from this one key.
  fallback: NoInfer<K>,
) {
  function isKey(text: string): text is K {
    return Object.hasOwn(messages, text);
  }

  return {
    /** The message for a check of a schema. A key that is not in the translation file does not compile. */
    key: (name: K): K => {
      return name;
    },

    /**
     * The key of the error of a field, or `undefined` when the field has none. A message that is not a key (a check of a schema
     * that was given no message, so the library wrote its own text) shows the general `fallback` instead of a text in English.
     */
    read: (error: { readonly message?: string } | undefined): K | undefined => {
      if (error?.message === undefined) {
        return undefined;
      }
      return isKey(error.message) ? error.message : fallback;
    },

    /**
     * Shows an error of the server next to its field and moves the focus there, when the error is an `ApiError` with a code from
     * `codes` and the status given for it. Returns `false` for anything else, so the page shows its general error as before.
     */
    showServerFieldError: <T extends FieldValues>(
      error: unknown,
      setError: UseFormSetError<T>,
      codes: Readonly<Partial<Record<string, ServerFieldError<T, K>>>>,
    ): boolean => {
      const known =
        error instanceof ApiError && error.code !== null ? codes[error.code] : undefined;
      if (known === undefined || !(error instanceof ApiError) || error.status !== known.status) {
        return false;
      }
      setError(known.field, { type: 'server', message: known.message }, { shouldFocus: true });
      return true;
    },
  };
}
