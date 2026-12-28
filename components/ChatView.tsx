import React, { useState, useEffect, useRef } from 'react';
import { Message, Tab } from '../types';
import { PrivacyDialog } from './InfoDialogs';
import { streamReply, ChatError, ChatErrorCode, MAX_QUESTION_CHARS } from '../services/chatService';
import { saveChatExchange, getLatestConversation, saveReply, NotSignedInError } from '../services/api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '../services/supabase';

const WELCOME: Message = {
  id: 'welcome',
  role: 'model',
  text: 'Olá! Como posso ajudar você a entender as Escrituras hoje?'
};

const ERROR_TEXT: Record<ChatErrorCode, string> = {
  sign_in_required: 'Entre na sua conta para conversar.',
  daily_limit: 'Você atingiu o limite de perguntas de hoje. Volte amanhã.',
  unavailable: 'Não foi possível conectar. Tente novamente.',
  interrupted: 'A resposta foi interrompida. Tente novamente.'
};

interface ChatViewProps {
  onNavigate: (tab: Tab) => void;
}

const ChatView: React.FC<ChatViewProps> = ({ onNavigate }) => {
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [isSignedIn, setIsSignedIn] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [openSaveMenuId, setOpenSaveMenuId] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const conversationIdRef = useRef<string | null>(crypto.randomUUID());

  // Initialize chat session and load history
  useEffect(() => {
    const loadData = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setIsSignedIn(Boolean(session));
      if (session?.user) {
        setUserAvatar(session.user.user_metadata?.avatar_url || session.user.user_metadata?.picture || null);
      }

      const conversation = await getLatestConversation().catch(error => {
        console.error('Failed to load chat history', error);
        setHistoryFailed(true);
        return null;
      });
      if (conversation) {
        conversationIdRef.current = conversation.id;
        setMessages(conversation.messages.map(msg => ({ id: String(msg.id), role: msg.role, text: msg.text })));
      }
      setIsHistoryLoaded(true);
    };
    loadData();
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  /** Asks a question on top of the given conversation and streams the answer into it. */
  const ask = async (question: string, previous: Message[]) => {
    const base = Date.now().toString();
    const userMessage: Message = { id: `${base}-q`, role: 'user', text: question };
    const reply: Message = { id: `${base}-a`, role: 'model', text: '', isStreaming: true };
    const updateReply = (patch: Partial<Message>) =>
      setMessages(prev => prev.map(msg => msg.id === reply.id ? { ...msg, ...patch } : msg));

    setMessages([...previous, userMessage, reply]);
    setIsLoading(true);
    try {
      // Context holds complete exchanges only: a failed reply drops its question too
      const context = previous.filter((msg, i) =>
        msg.id !== WELCOME.id && !msg.error && !previous[i + 1]?.error
      );
      const text = await streamReply([...context, userMessage], partial => updateReply({ text: partial }));
      updateReply({ isStreaming: false });
      await saveChatExchange(conversationIdRef.current, question, text).catch(error => {
        console.error('Failed to save chat exchange', error);
        setSaveFailed(true);
      });
    } catch (error) {
      console.error(error);
      const code = error instanceof ChatError ? error.code : 'unavailable';
      if (code === 'sign_in_required') setIsSignedIn(false);
      updateReply({ isStreaming: false, error: ERROR_TEXT[code] });
    } finally {
      setIsLoading(false);
    }
  };

  const canSend = !isLoading && isHistoryLoaded && isSignedIn === true;

  const handleSend = (textOverride?: string) => {
    const question = (textOverride ?? input).trim();
    if (!question || !canSend) return;
    setInput('');
    ask(question, messages);
  };

  const handleRetry = (failedId: string) => {
    const index = messages.findIndex(msg => msg.id === failedId);
    if (index < 1 || !canSend) return;
    const question = messages[index - 1].text;
    ask(question, messages.filter((_, i) => i !== index && i !== index - 1));
  };

  const handleNewConversation = () => {
    if (isLoading) return;
    if (window.confirm("Deseja iniciar uma nova conversa? (O histórico continuará salvo na sua conta)")) {
      conversationIdRef.current = crypto.randomUUID();
      setMessages([WELCOME]);
    }
  };

  const handleSaveAIResponse = async (text: string, type: 'note' | 'favorite') => {
    try {
      await saveReply(type, text);
      alert(type === 'note' ? 'Resposta salva como anotação!' : 'Resposta salva nos favoritos!');
    } catch (err) {
      console.error(err);
      alert(err instanceof NotSignedInError
        ? 'Você precisa estar logado para salvar respostas. Vá ao Perfil para entrar.'
        : 'Erro ao salvar resposta.');
    }
    setOpenSaveMenuId(null);
  };

  const suggestions = [
    { icon: 'auto_awesome', text: 'Explique João 3:16' },
    { icon: 'light_mode', text: 'Versículos sobre esperança' },
    { icon: 'favorite', text: 'O que é graça?' }
  ];

  return (
    <div className="flex flex-col h-full bg-background-light dark:bg-background-dark">
      {/* TopAppBar */}
      <header className="sticky top-0 z-10 flex items-center bg-background-light/80 dark:bg-background-dark/80 backdrop-blur-md p-4 border-b border-gray-100 dark:border-gray-800 justify-between">
        <button type="button" onClick={() => onNavigate(Tab.READING)} aria-label="Voltar à leitura" className="text-[#1c1a0d] dark:text-white flex size-11 shrink-0 items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 rounded-full transition-colors">
          <span aria-hidden="true" className="material-symbols-outlined">arrow_back_ios</span>
        </button>
        <h1 className="text-[#1c1a0d] dark:text-white text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center">Conversar com a Bíblia</h1>
        <button onClick={handleNewConversation} className="text-gold dark:text-primary hover:bg-primary/10 size-11 shrink-0 flex items-center justify-center rounded-full transition-colors" title="Nova Conversa" aria-label="Nova conversa">
          <span aria-hidden="true" className="material-symbols-outlined">add_comment</span>
        </button>
      </header>

      {/* Chat Area */}
      <main className="relative min-h-0 flex-1 overflow-y-auto p-4 space-y-6">
        {historyFailed && (
          <p role="status" className="text-center text-xs text-gray-600 dark:text-gray-300">
            Não foi possível carregar as conversas anteriores. Elas continuam salvas.
          </p>
        )}
        {saveFailed && (
          <p role="status" className="text-center text-xs text-gray-600 dark:text-gray-300">
            Uma resposta não pôde ser salva no seu histórico.
          </p>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={`flex items-end gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
            {msg.role === 'model' && (
              <div className="flex flex-col items-center gap-1 self-end mb-2">
                <div
                  className="bg-center bg-no-repeat aspect-square bg-cover rounded-full w-8 shrink-0 shadow-sm border border-gray-200 dark:border-gray-700"
                  style={{ backgroundImage: 'url("https://lh3.googleusercontent.com/aida-public/AB6AXuBVo2xwlakoqdG5uBzghznvq7-wkBTEYfhVyFT6fJS9OupTlow-I-yp3KgEiH99gs7mfZN1aXn6HZ3qrstQ-TOdc8dFz23Maf8vT9FGWw92sP6zrLG3EkdKJvPmzXigXOGaluDUf0Lub3NC8j6jAcHM5SY2hAN_rWwvxtA2q7TwHvur82PgbcP4FWACWVSV42xbhEG1GYC5t4_FhcERkhF64NqxfxJPIjcdrRcI7olqL40VfnzsY9m8LUXjAfrfu0Nqa0fkNoyM9g")' }}
                ></div>
              </div>
            )}

            <div className={`flex flex-1 flex-col gap-1 relative ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div className="flex items-center gap-2 mx-1">
                <p className="text-gold dark:text-[#b8ac66] text-[12px] font-medium leading-normal">
                  {msg.role === 'user' ? 'Você' : 'Bíblia AI'}
                </p>
                {msg.role === 'model' && !msg.isStreaming && !msg.error && msg.id !== WELCOME.id && (
                  <div className="relative">
                    <button 
                      type="button"
                      aria-label="Salvar resposta"
                      aria-expanded={openSaveMenuId === msg.id}
                      onClick={() => setOpenSaveMenuId(openSaveMenuId === msg.id ? null : msg.id)}
                      className="text-gray-600 dark:text-gray-400 hover:text-gold dark:hover:text-primary transition-colors flex size-8 items-center justify-center"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[14px]">more_horiz</span>
                    </button>
                    {openSaveMenuId === msg.id && (
                      <div className="absolute top-full left-0 mt-1 bg-white dark:bg-[#1e1e1e] border border-gray-100 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden z-20 min-w-[150px]">
                        <button onClick={() => handleSaveAIResponse(msg.text, 'favorite')} className="w-full text-left px-3 py-2 text-xs text-[#1c1a0d] dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2 border-b border-gray-100 dark:border-gray-700">
                          <span aria-hidden="true" className="material-symbols-outlined text-[14px]">favorite</span> Salvar Normal
                        </button>
                        <button onClick={() => handleSaveAIResponse(msg.text, 'note')} className="w-full text-left px-3 py-2 text-xs text-[#1c1a0d] dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 flex items-center gap-2">
                          <span aria-hidden="true" className="material-symbols-outlined text-[14px]">edit_note</span> Salvar como Anotação
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className={`text-base font-normal leading-relaxed max-w-[85%] rounded-2xl px-4 py-3 shadow-sm border
                  ${msg.role === 'user'
                  ? 'rounded-br-none bg-chat-user dark:bg-primary/20 text-[#1c1a0d] dark:text-primary border-primary/20'
                  : 'rounded-bl-none bg-white dark:bg-gray-800 text-[#1c1a0d] dark:text-gray-100 border-gray-100 dark:border-gray-700'
                }
                `}>
                <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      p: ({ node, ...props }) => <p {...props} className="mb-2 last:mb-0" />,
                      ul: ({ node, ...props }) => <ul {...props} className="list-disc list-outside ml-4 mb-2 space-y-1" />,
                      ol: ({ node, ...props }) => <ol {...props} className="list-decimal list-outside ml-4 mb-2 space-y-1" />,
                      li: ({ node, ...props }) => <li {...props} className="pl-1" />,
                      strong: ({ node, ...props }) => <strong {...props} className="font-bold text-gold dark:text-primary" />,
                      em: ({ node, ...props }) => <em {...props} className="italic opacity-90" />,
                      h1: ({ node, ...props }) => <h3 {...props} className="font-bold text-lg mb-2 mt-4 first:mt-0" />,
                      h2: ({ node, ...props }) => <h4 {...props} className="font-bold text-base mb-2 mt-3" />,
                      h3: ({ node, ...props }) => <h5 {...props} className="font-bold text-sm mb-1 mt-2" />,
                      blockquote: ({ node, ...props }) => <blockquote {...props} className="border-l-4 border-primary/30 pl-3 italic text-gray-600 dark:text-gray-400 mb-2" />,
                      code: ({ node, ...props }) => <code {...props} className="bg-gray-100 dark:bg-white/10 px-1 py-0.5 rounded text-xs font-mono" />,
                    }}
                  >
                    {msg.text}
                  </ReactMarkdown>
                </div>
                {msg.isStreaming && <span className="inline-block w-2 h-4 ml-1 bg-primary animate-pulse"></span>}
                {msg.error && (
                  <div role="alert" className="text-sm">
                    <p>{msg.error}</p>
                    <button
                      type="button"
                      onClick={() => handleRetry(msg.id)}
                      disabled={!canSend}
                      className="mt-1 min-h-11 font-bold underline disabled:opacity-50"
                    >
                      Tentar novamente
                    </button>
                  </div>
                )}
              </div>
            </div>

            {msg.role === 'user' && (
              <div className="flex flex-col items-center gap-1 self-end mb-2">
                {userAvatar ? (
                  <img src={userAvatar} alt="" className="aspect-square rounded-full w-8 shrink-0 shadow-sm border border-gray-200 dark:border-gray-700 object-cover" />
                ) : (
                  <div className="flex items-center justify-center bg-primary/20 aspect-square rounded-full w-8 shrink-0 shadow-sm border border-primary/30">
                    <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary text-[18px]">person</span>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </main>

      {/* Bottom Actions & Input */}
      <div className="shrink-0 w-full bg-background-light dark:bg-background-dark border-t border-gray-100 dark:border-gray-800">
        {isSignedIn === false && (
          <div role="status" className="flex items-center justify-between gap-3 px-4 pt-3 text-sm text-[#1c1a0d] dark:text-gray-200">
            <span>Entre na sua conta para conversar.</span>
            <button
              type="button"
              onClick={() => onNavigate(Tab.PROFILE)}
              className="min-h-11 shrink-0 rounded-full bg-primary px-5 font-bold text-[#1c1a0d]"
            >
              Entrar
            </button>
          </div>
        )}
        {/* Suggestion Chips */}
        <div className="flex short:hidden gap-2 p-3 overflow-x-auto no-scrollbar whitespace-nowrap">
          {suggestions.map((suggestion, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(suggestion.text)}
              disabled={!canSend}
              className="flex h-9 items-center justify-center gap-x-2 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-4 shadow-sm transition-all hover:bg-gray-50 dark:hover:bg-gray-700 active:scale-95 disabled:opacity-50"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-gold dark:text-primary text-lg">{suggestion.icon}</span>
              <span className="text-[#1c1a0d] dark:text-gray-200 text-sm font-medium">{suggestion.text}</span>
            </button>
          ))}
        </div>

        {/* Input Field */}
        <div className="px-4 py-2 flex items-center gap-3 bg-background-light dark:bg-background-dark">
          <div className="relative flex-1">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={MAX_QUESTION_CHARS}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              className="w-full h-12 rounded-full border-2 border-primary bg-white dark:bg-gray-800 px-5 pr-12 text-base focus:outline-none focus:ring-0 focus:border-primary transition-all shadow-sm dark:text-white dark:placeholder-gray-400"
              aria-label="Pergunte sobre as Escrituras"
              placeholder="Pergunte sobre as Escrituras..."
              type="text"
            />
            <button
              type="button"
              aria-label="Enviar pergunta"
              onClick={() => handleSend()}
              disabled={!canSend || !input.trim()}
              className="absolute right-1 top-1 size-10 flex items-center justify-center bg-primary rounded-full text-[#1c1a0d] shadow-md active:scale-90 transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span aria-hidden="true" className="material-symbols-outlined">send</span>
            </button>
          </div>
        </div>
        <p className="px-4 pb-2 text-center text-[11px] leading-snug text-gray-600 dark:text-gray-400 short:hidden">
          Respostas geradas por IA (Google Gemini) podem conter erros. Evite enviar dados pessoais.{' '}
          <button type="button" onClick={() => setPrivacyOpen(true)} className="min-h-6 font-bold underline">Privacidade</button>
        </p>
        {privacyOpen && <PrivacyDialog onClose={() => setPrivacyOpen(false)} />}
      </div>
    </div>
  );
};

export default ChatView;
