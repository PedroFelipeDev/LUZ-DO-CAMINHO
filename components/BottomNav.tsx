import React from 'react';
import { Tab } from '../types';

interface BottomNavProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
}

const ITEMS = [
  { tab: Tab.READING, icon: 'menu_book', label: 'Leitura' },
  { tab: Tab.CHAT, icon: 'chat_bubble', label: 'Chat' },
  { tab: Tab.JOURNAL, icon: 'edit_note', label: 'Diário' },
  { tab: Tab.PROFILE, icon: 'person', label: 'Perfil' },
];

const BottomNav: React.FC<BottomNavProps> = ({ activeTab, setActiveTab }) => (
  <nav
    aria-label="Principal"
    className="shrink-0 bg-white/95 dark:bg-[#1a180d]/95 border-t border-gray-100 dark:border-white/10 pb-6 pt-1 short:pb-0 short:pt-0 z-40"
  >
    <div className="flex items-center justify-between px-4">
      {ITEMS.map(({ tab, icon, label }) => {
        const active = activeTab === tab;
        return (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-12 min-w-16 flex-col items-center justify-center gap-1 short:min-h-11 short:flex-row ${
              active
                ? 'text-gold dark:text-primary'
                : 'text-gray-600 dark:text-gray-400 hover:text-gold dark:hover:text-primary transition-colors'
            }`}
          >
            <span aria-hidden="true" className={`material-symbols-outlined text-[24px] ${active ? 'filled-icon font-bold' : ''}`}>{icon}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
          </button>
        );
      })}
    </div>
  </nav>
);

export default BottomNav;
