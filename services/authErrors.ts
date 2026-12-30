const MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos. Por favor, tente novamente.',
  email_not_confirmed: 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  user_already_exists: 'Este endereço de e-mail já está cadastrado.',
  email_exists: 'Este endereço de e-mail já está cadastrado.',
  email_address_invalid: 'Este endereço de e-mail não é válido.',
  weak_password: 'Esta senha é fraca. Escolha outra mais longa ou menos comum.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  over_email_send_rate_limit: 'Muitos e-mails enviados em pouco tempo. Tente novamente mais tarde.',
  over_request_rate_limit: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos.',
};

/** Supabase answers in English; readers get Portuguese, or the given fallback for anything unexpected. */
export const authErrorMessage = (error: unknown, fallback: string): string => {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (name === 'AuthRetryableFetchError') return 'Não foi possível conectar. Verifique sua internet e tente novamente.';
  return (code && MESSAGES[code]) || fallback;
};
