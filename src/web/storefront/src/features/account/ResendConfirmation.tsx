import { resendCustomerConfirmation } from '@storefront/shared';
import { useMutation } from '@tanstack/react-query';
import { useT } from '../store-settings/useStoreSettings';

export function ResendConfirmation() {
  const t = useT();
  const resend = useMutation({ mutationFn: () => resendCustomerConfirmation() });

  return (
    <div>
      <p role="status">
        {resend.isSuccess ? t('account.confirm.sent') : t('account.emailNotConfirmed')}
      </p>
      {resend.isError && <p role="alert">{t('account.error.generic')}</p>}
      {!resend.isSuccess && (
        <button
          type="button"
          className="button button-secondary"
          disabled={resend.isPending}
          onClick={() => {
            resend.mutate();
          }}
        >
          {t('account.confirm.resend')}
        </button>
      )}
    </div>
  );
}
