import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { isSupabaseConfigured } from './services/supabase';
import { applySavedTheme } from './services/theme';

applySavedTheme();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    {isSupabaseConfigured ? (
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    ) : (
      <p role="alert" style={{ padding: '2rem', textAlign: 'center' }}>
        O aplicativo está sem configuração de acesso. Avise o responsável pelo site.
      </p>
    )}
  </React.StrictMode>
);
