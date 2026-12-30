import React from 'react';
import { PRIVACY_VERSION } from '../services/consent';
import Modal from './Modal';

/** Who answers for the data, and where to write to them. Public; set by the owner of the site. */
const CONTACT_NAME = import.meta.env.CONTACT_NAME as string | undefined;
const CONTACT_EMAIL = import.meta.env.CONTACT_EMAIL as string | undefined;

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
    <p>Versão de {PRIVACY_VERSION.split('-').reverse().join('/')}.</p>
    {(CONTACT_NAME || CONTACT_EMAIL) && (
      <section>
        <h3>Quem é responsável</h3>
        <p>
          {CONTACT_NAME && <>{CONTACT_NAME} é responsável pelos seus dados no Luz do Caminho. </>}
          {CONTACT_EMAIL && <>Dúvidas ou pedidos sobre seus dados: <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>.</>}
        </p>
      </section>
    )}
    <section>
      <h3>O que guardamos</h3>
      <p>Seu nome, e-mail e foto (se você enviar uma), suas anotações, destaques, itens salvos, conversas com a Bíblia AI, quantas perguntas fez por dia, os dias em que você leu e a data em que aceitou este aviso.</p>
      <p>Esse conteúdo pode revelar sua fé, que a lei trata como dado sensível. Outros usuários não têm acesso a ele. Quem administra o aplicativo só consulta o banco de dados quando é preciso para manutenção, segurança ou para atender a um pedido seu.</p>
    </section>
    <section>
      <h3>Por que usamos</h3>
      <p>Usamos esses dados só para o aplicativo funcionar, com o consentimento que você dá ao criar a conta (artigos 7º, I, e 11, I, da Lei Geral de Proteção de Dados). Os limites de uso e os registros técnicos servem para evitar abusos e fraudes. Não vendemos dados, não mostramos anúncios e não traçamos perfis.</p>
      <p>Sem conta, você lê a Bíblia normalmente e nenhuma anotação ou conversa é guardada por nós.</p>
    </section>
    <section>
      <h3>Bíblia AI</h3>
      <p>Sua pergunta e as mensagens recentes da conversa são enviadas ao Google Gemini, uma inteligência artificial, para gerar a resposta. Não enviamos seu nome nem seu e-mail. O Google pode guardar esse conteúdo por algum tempo, segundo os termos dele. Evite escrever dados pessoais, seus ou de outras pessoas.</p>
      <p>As respostas podem conter erros e não substituem médicos, psicólogos ou outros profissionais. Em uma crise, ligue para o CVV no 188: é gratuito e atende 24 horas.</p>
    </section>
    <section>
      <h3>Quem recebe e em que país</h3>
      <p>Contratamos serviços que tratam dados fora do Brasil, principalmente nos Estados Unidos, enquanto sua conta existir:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Supabase: contas, banco de dados e fotos.</li>
        <li>Vercel: hospedagem do site e passagem das perguntas para a IA.</li>
        <li>Google: respostas da Bíblia AI, letras e ícones.</li>
        <li>Resend: envio dos e-mails da conta.</li>
        <li>Have I Been Pwned: ao criar ou trocar a senha, recebe só um pedaço de um código gerado a partir dela, para saber se ela já vazou. A senha não é enviada.</li>
      </ul>
      <p>Como em qualquer site, eles podem receber o endereço IP do seu aparelho. Você pode nos pedir informações sobre os contratos que protegem essas transferências.</p>
    </section>
    <section>
      <h3>Como protegemos</h3>
      <p>A conexão é criptografada, cada conta só alcança os próprios dados e há limites contra uso abusivo. A foto de perfil fica em um endereço público, difícil de adivinhar. Neste aparelho guardamos o tema, o tamanho do texto, o último trecho lido e a sua sessão. Se um incidente puder causar risco ou dano relevante a você, avisaremos você e a Autoridade Nacional de Proteção de Dados (ANPD).</p>
    </section>
    <section>
      <h3>Por quanto tempo</h3>
      <p>Enquanto sua conta existir. A contagem de perguntas por dia é apagada depois de cerca de 30 dias. Ao excluir a conta, os dados saem do aplicativo na hora. Cópias de segurança e registros dos serviços podem durar mais algum tempo.</p>
    </section>
    <section>
      <h3>Idade</h3>
      <p>A conta e a Bíblia AI são para maiores de 18 anos. A leitura é livre. Se uma pessoa mais nova tiver criado uma conta, escreva para nós e ela será excluída.</p>
    </section>
    <section>
      <h3>Seus direitos</h3>
      <p>Em Perfil, Configurações, você pode alterar seu e-mail, baixar uma cópia dos seus dados ou excluir sua conta com tudo o que está nela, o que também retira seu consentimento.</p>
      <p>Você também pode pedir confirmação, acesso, correção, bloqueio ou eliminação dos dados e informações sobre com quem eles são compartilhados, sem custo. Se não ficar satisfeito com a resposta, pode reclamar à ANPD, em gov.br/anpd.</p>
    </section>
  </Sheet>
);
