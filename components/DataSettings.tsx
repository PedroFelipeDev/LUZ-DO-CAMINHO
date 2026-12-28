import React, { useState } from 'react';
import { deleteMyAccount, exportMyData } from '../services/account';

const CONFIRMATION = 'EXCLUIR';

/** Export and permanent deletion of the account, shown in the settings. */
const DataSettings: React.FC<{ onDeleted: () => void }> = ({ onDeleted }) => {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      console.error(failure, err);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () =>
    run(async () => {
      const json = JSON.stringify(await exportMyData(), null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'luz-do-caminho-meus-dados.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, 'Não foi possível preparar seus dados. Tente novamente.');

  const handleDelete = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await deleteMyAccount();
      onDeleted();
    }, 'Não foi possível excluir a conta. Tente novamente.');
  };

  return (
    <section className="space-y-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">Seus dados</h3>
      <button type="button" onClick={handleExport} disabled={busy} className="min-h-11 w-full rounded-xl border border-gray-300 font-bold text-[#1c1a0d] disabled:opacity-60 dark:border-white/20 dark:text-white">
        Baixar meus dados
      </button>
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className="min-h-11 w-full rounded-xl border border-red-200 font-bold text-red-700 dark:border-red-900/50 dark:text-red-400">
          Excluir minha conta
        </button>
      ) : (
        <form onSubmit={handleDelete} className="space-y-3">
          <p className="text-sm text-[#1c1a0d] dark:text-gray-200">
            Sua conta, anotações, destaques, itens salvos e conversas serão apagados para sempre. Não é possível desfazer.
          </p>
          <label htmlFor="delete-confirmation" className="block text-sm font-bold text-[#1c1a0d] dark:text-white">
            Digite {CONFIRMATION} para confirmar
          </label>
          <input
            id="delete-confirmation"
            autoFocus
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white px-4 py-2 text-base dark:border-white/20 dark:bg-white/5 dark:text-white"
          />
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                setTyped('');
              }}
              className="min-h-11 flex-1 rounded-xl border border-gray-300 font-bold text-[#1c1a0d] dark:border-white/20 dark:text-white"
            >
              Cancelar
            </button>
            <button type="submit" disabled={busy || typed.trim() !== CONFIRMATION} className="min-h-11 flex-1 rounded-xl bg-red-700 font-bold text-white disabled:opacity-50">
              Excluir
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </section>
  );
};

export default DataSettings;
