import React from 'react';
import LoadError from './LoadError';

interface State {
  failed: boolean;
}

/** Keeps an unexpected rendering error from leaving a blank page. */
class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Unexpected rendering error', error);
  }

  render() {
    if (this.state.failed) {
      return <LoadError message="Algo deu errado ao exibir esta tela." onRetry={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
