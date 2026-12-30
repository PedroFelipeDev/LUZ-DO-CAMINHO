import React, { useState } from 'react';
import { authErrorMessage } from '../services/authErrors';
import { isLeakedPassword, LEAKED_PASSWORD_MESSAGE, MIN_PASSWORD_LENGTH } from '../services/passwordCheck';
import { supabase } from '../services/supabase';

/** Shown after the user opens the recovery link sent by e-mail. */
const NewPasswordView: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`A senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`);
    if (password !== confirmation) return setError('As senhas não são iguais.');
    setBusy(true);
    setError(null);
    if (await isLeakedPassword(password)) {
      setBusy(false);
      return setError(LEAKED_PASSWORD_MESSAGE);
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      console.error('Password recovery failed', updateError);
      setError(authErrorMessage(updateError, 'Não foi possível salvar a senha. Escolha outra ou peça um novo link.'));
      return;
    }
    alert('Senha atualizada com sucesso!');
    onDone();
  };

  const field = (id: string, label: string, value: string, onChange: (v: string) => void) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input
        id={id}
        type="password"
        autoComplete="new-password"
        value={value}
        onChange={e => onChange(e.target.value)}
        required
        className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base dark:border-white/20 dark:bg-white/5 dark:text-white"
      />
    </div>
  );

  return (
    <main className="flex h-full flex-col overflow-y-auto p-6">
      <form onSubmit={handleSubmit} className="m-auto w-full max-w-sm space-y-4">
        <h1 className="font-serif text-2xl font-bold">Criar nova senha</h1>
        {field('new-password', 'Nova senha', password, setPassword)}
        {field('confirm-password', 'Repita a nova senha', confirmation, setConfirmation)}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-primary font-bold text-[#1c1a0d] disabled:opacity-60">
          Salvar nova senha
        </button>
        <button type="button" onClick={onDone} className="min-h-11 w-full text-sm font-bold underline">
          Agora não
        </button>
      </form>
    </main>
  );
};

export default NewPasswordView;
