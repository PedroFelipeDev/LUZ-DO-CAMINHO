import React from 'react';
import Modal from './Modal';

/** Optional public address for privacy requests, set by the owner of the site. */
const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

interface SheetProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const Sheet: React.FC<SheetProps> = ({ title, onClose, children }) => (
  <Modal
    labelledBy="sheet-title"
    onClose={onClose}
    overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-[#1e1e1e]"
  >
    <div className="flex shrink-0 items-center justify-between border-b border-gray-100 p-4 dark:border-white/10">
      <h2 id="sheet-title" className="font-serif text-lg font-bold text-[#1c1a0d] dark:text-white">{title}</h2>
      <button type="button" aria-label="Fechar" onClick={onClose} className="flex size-11 items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-white/5">
        <span aria-hidden="true" className="material-symbols-outlined text-[#1c1a0d] dark:text-white">close</span>
      </button>
    </div>
    <div
      tabIndex={0}
      className="space-y-4 overflow-y-auto p-5 text-left text-sm leading-relaxed text-gray-700 dark:text-gray-300 [&_h3]:font-bold [&_h3]:text-[#1c1a0d] dark:[&_h3]:text-white"
    >
      {children}
    </div>
  </Modal>
);

export const HelpDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Sheet title="Ajuda" onClose={onClose}>
    <section>
      <h3>Ir para um livro ou versículo</h3>
      <p>Na Leitura, toque no nome do capítulo no topo e escolha o livro, o capítulo e o versículo.</p>
    </section>
    <section>
      <h3>Anotar, destacar, copiar ou salvar versículos</h3>
      <p>Mantenha o dedo sobre um versículo até ele ficar selecionado. Toque em outros do mesmo capítulo para incluí-los e use os botões do topo.</p>
      <p>No teclado, chegue ao número do versículo com Tab, ande com as setas e selecione com Enter.</p>
    </section>
    <section>
      <h3>Encontrar o que você guardou</h3>
      <p>O Diário reúne suas anotações e itens salvos. Use a lupa para pesquisar. Para apagar uma anotação, abra-a na Leitura, limpe o texto e salve.</p>
    </section>
    <section>
      <h3>Conversar com a Bíblia AI</h3>
      <p>É preciso entrar na sua conta. As respostas são geradas por inteligência artificial e podem conter erros: confira sempre no texto bíblico.</p>
    </section>
    <section>
      <h3>Texto bíblico</h3>
      <p>
        Biblica® Open Nova Bíblia Viva™. Copyright © 2007, 2010 by Biblica, Inc. “Biblica” é uma marca registrada nos Estados Unidos por Biblica, Inc. Usado com permissão. Licença{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br" target="_blank" rel="noopener noreferrer" className="underline">Creative Commons Atribuição-CompartilhaIgual 4.0</a>.
      </p>
      <p>
        A obra original está disponível gratuitamente em{' '}
        <a href="https://www.biblica.com" target="_blank" rel="noopener noreferrer" className="underline">www.biblica.com</a> e{' '}
        <a href="https://open.bible" target="_blank" rel="noopener noreferrer" className="underline">open.bible</a>. Aqui o texto foi apenas separado por livro; nenhuma palavra foi alterada.
      </p>
    </section>
    <section>
      <h3>Dias consecutivos</h3>
      <p>Cada dia em que você abre a Leitura conectado à sua conta conta como um dia.</p>
    </section>
  </Sheet>
);

export const PrivacyDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Sheet title="Privacidade" onClose={onClose}>
    <section>
      <h3>O que guardamos</h3>
      <p>Seu nome, e-mail e foto (se você enviar uma), suas anotações, destaques, itens salvos, conversas com a Bíblia AI, quantas perguntas fez por dia e os dias em que você leu. Esse conteúdo pode revelar sua fé, por isso só você tem acesso a ele pelo aplicativo.</p>
    </section>
    <section>
      <h3>Onde fica</h3>
      <p>Os dados ficam na sua conta, no serviço Supabase. A foto de perfil fica em um endereço público, difícil de adivinhar. Neste aparelho guardamos o tema, o tamanho do texto, o último trecho lido e a sua sessão.</p>
      <p>O site é hospedado na Vercel, e as letras e os ícones vêm do Google Fonts. Como em qualquer site, esses serviços recebem o endereço IP do seu aparelho.</p>
    </section>
    <section>
      <h3>Bíblia AI</h3>
      <p>Sua pergunta e as mensagens recentes da conversa são enviadas ao Google Gemini para gerar a resposta. Não enviamos seu nome nem seu e-mail. Evite escrever dados pessoais, seus ou de outras pessoas.</p>
    </section>
    <section>
      <h3>Por que usamos</h3>
      <p>Usamos esses dados só para o aplicativo funcionar, com a autorização que você dá ao criar a conta. Não vendemos dados nem mostramos anúncios. Supabase, Vercel e Google podem guardar ou processar dados fora do Brasil.</p>
      <p>Ao criar ou trocar a senha, verificamos se ela já vazou em outros sites, pelo serviço Have I Been Pwned. A senha não é enviada, só um pedaço de um código gerado a partir dela.</p>
    </section>
    <section>
      <h3>Por quanto tempo</h3>
      <p>Enquanto sua conta existir. Ao excluir a conta, os dados saem do aplicativo na hora. Cópias de segurança e registros dos serviços podem durar mais algum tempo.</p>
    </section>
    <section>
      <h3>Suas escolhas</h3>
      <p>Em Perfil, Configurações, você pode alterar seu e-mail, baixar uma cópia dos seus dados ou excluir sua conta com tudo o que está nela, o que também retira sua autorização.</p>
      {CONTACT_EMAIL && (
        <p>Dúvidas ou pedidos sobre seus dados: <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>.</p>
      )}
    </section>
  </Sheet>
);
