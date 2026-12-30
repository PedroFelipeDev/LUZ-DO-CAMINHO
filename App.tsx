import React, { lazy, Suspense, useEffect, useState } from 'react';
import ReadingView from './components/ReadingView';
import NewPasswordView from './components/NewPasswordView';
import BottomNav from './components/BottomNav';
import ConsentGate from './components/ConsentGate';
import { authLink, supabase } from './services/supabase';
import { Tab } from './types';

// Reading opens first; the other screens download when they are needed
const ChatView = lazy(() => import('./components/ChatView'));
const JournalView = lazy(() => import('./components/JournalView'));
const ProfileView = lazy(() => import('./components/ProfileView'));
const MissionControl = lazy(() => import('./components/MissionControl'));

const App: React.FC = () => {
  // Links sent by e-mail land on the profile, where their result is shown
  const [activeTab, setActiveTab] = useState<Tab>(authLink.failed ? Tab.PROFILE : Tab.READING);
  const [isRecovering, setIsRecovering] = useState(authLink.isRecovery);
  const [hideBottomNav, setHideBottomNav] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') setIsRecovering(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const renderContent = () => {
    if (isRecovering) {
      return (
        <NewPasswordView
          onDone={() => {
            setIsRecovering(false);
            setActiveTab(Tab.PROFILE);
          }}
        />
      );
    }
    switch (activeTab) {
      case Tab.CHAT:
        return <ChatView onNavigate={setActiveTab} />;
      case Tab.JOURNAL:
        return <JournalView onNavigate={setActiveTab} />;
      case Tab.PROFILE:
        return <ProfileView />;
      case Tab.MISSION_CONTROL:
        return <MissionControl />;
      default:
        return <ReadingView onModalToggle={setHideBottomNav} />;
    }
  };

  return (
    <div className="relative flex h-screen h-dvh w-full max-w-[480px] flex-col overflow-hidden mx-auto bg-background-light dark:bg-background-dark border-x border-gray-100 dark:border-gray-800 shadow-xl">
      <div className="relative min-h-0 flex-1">
        <Suspense fallback={<p role="status" className="p-10 text-center text-sm">Carregando...</p>}>{renderContent()}</Suspense>
      </div>
      {!hideBottomNav && !isRecovering && <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />}
      {!isRecovering && <ConsentGate />}
    </div>
  );
};

export default App;
