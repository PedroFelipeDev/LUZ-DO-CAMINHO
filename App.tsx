import React, { useEffect, useState } from 'react';
import ReadingView from './components/ReadingView';
import ChatView from './components/ChatView';
import JournalView from './components/JournalView';
import ProfileView from './components/ProfileView';
import MissionControl from './components/MissionControl';
import NewPasswordView from './components/NewPasswordView';
import BottomNav from './components/BottomNav';
import { authLink, supabase } from './services/supabase';
import { Tab } from './types';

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
      <div className="relative min-h-0 flex-1">{renderContent()}</div>
      {!hideBottomNav && !isRecovering && <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />}
    </div>
  );
};

export default App;
