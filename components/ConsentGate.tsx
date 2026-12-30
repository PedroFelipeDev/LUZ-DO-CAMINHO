import React, { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { needsConsent, recordConsent } from '../services/consent';
import { supabase } from '../services/supabase';
import ConsentFields from './ConsentFields';
import { PrivacyDialog } from './InfoDialogs';
import Modal from './Modal';

/** Asks signed-in readers to accept the current privacy notice when they have not done so yet. */
const ConsentGate: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);

  const userId = user?.id;
  useEffect(() => {
    setAsking(false);
    if (!user) return;
    let current = true;
    needsConsent(user)
      .then((needed) => current && setAsking(needed))
      // Reading must not stop because of this; it is checked again the next time the app opens
      .catch((error) => console.error('Consent check failed', error));
    return () => {
      current = false;
    };
  }, [userId]);

  if (!asking) return null;

  const signOut = () => {
    setAsking(false);
    supabase.auth.signOut({ scope: 'local' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailed(false);
    try {
      await recordConsent();
      setAsking(false);
    } catch (error) {
      console.error('Consent could not be recorded', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        labelledBy="consent-title"
        // Escape must neither accept nor sign out by accident
        onClose={() => {}}
        overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        className="max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl dark:bg-[#1e1e1e]"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <h2 id="consent-title" className="font-serif text-lg font-bold text-[#1c1a0d] dark:text-white">Atualizamos o aviso de privacidade</h2>
          <p className="text-sm leading-relaxed text-gray-700 dark:text-gray-300">
            Para continuar usando sua conta, confirme os itens abaixo. Se preferir não aceitar agora, sua conta será desconectada e nada será apagado.
          </p>
          <button type="button" onClick={() => setNoticeOpen(true)} className="min-h-11 text-sm font-bold text-[#1c1a0d] underline dark:text-white">
            Ler o aviso de privacidade
          </button>
          <ConsentFields />
          {failed && <p role="alert" className="text-sm text-red-700 dark:text-red-400">Não foi possível salvar. Tente novamente.</p>}
          <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-primary font-bold text-[#1c1a0d] disabled:opacity-60">
            Aceitar e continuar
          </button>
          <button type="button" onClick={signOut} className="min-h-11 w-full text-sm font-bold text-[#1c1a0d] underline dark:text-white">
            Agora não, sair da conta
          </button>
        </form>
      </Modal>
      {noticeOpen && <PrivacyDialog onClose={() => setNoticeOpen(false)} />}
    </>
  );
};

export default ConsentGate;
