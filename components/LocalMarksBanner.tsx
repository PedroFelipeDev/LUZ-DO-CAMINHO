import React, { useEffect, useState } from 'react';
import { getUserId } from '../services/api';
import { claimLocalMarks, countLocalMarks, discardLocalMarks } from '../services/verseMarks';

/** Lets a signed-in reader claim notes that older versions left in the browser, without revealing them. */
const LocalMarksBanner: React.FC<{ onClaimed: () => void }> = ({ onClaimed }) => {
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getUserId().then(userId => setCount(userId ? countLocalMarks() : 0));
  }, []);

  if (count === 0) return null;

  const claim = async () => {
    setBusy(true);
    try {
      await claimLocalMarks();
      setCount(0);
      onClaimed();
    } catch (error) {
      console.error('Failed to move local notes', error);
      alert('Não foi possível adicionar agora. Nada foi apagado. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const discard = () => {
    if (window.confirm('Apagar deste navegador as anotações e destaques sem conta? Não é possível desfazer.')) {
      discardLocalMarks();
      setCount(0);
    }
  };

  return (
    <div role="status" className="rounded-2xl border border-primary/40 bg-primary/10 p-4 font-display text-sm text-[#1c1a0d] dark:text-gray-100">
      <p>
        Este navegador guarda {count} {count === 1 ? 'anotação ou destaque' : 'anotações e destaques'} fora de uma conta.
        São seus?
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={claim} disabled={busy} className="min-h-11 rounded-full bg-primary px-4 font-bold text-[#1c1a0d] disabled:opacity-50">
          Adicionar à minha conta
        </button>
        <button type="button" onClick={discard} disabled={busy} className="min-h-11 rounded-full px-4 font-bold underline">
          Apagar do navegador
        </button>
      </div>
    </div>
  );
};

export default LocalMarksBanner;
