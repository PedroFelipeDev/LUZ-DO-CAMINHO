import React from 'react';

interface LoadErrorProps {
  message: string;
  onRetry: () => void;
}

const LoadError: React.FC<LoadErrorProps> = ({ message, onRetry }) => (
  <div role="alert" className="text-center py-20 px-6">
    <span aria-hidden="true" className="material-symbols-outlined text-gray-500 dark:text-gray-400 text-4xl">cloud_off</span>
    <p className="mt-3 text-sm text-[#1c1a0d] dark:text-gray-200">{message}</p>
    <button
      type="button"
      onClick={onRetry}
      className="mt-5 min-h-11 bg-primary text-[#1c1a0d] font-bold text-sm px-6 py-2.5 rounded-full active:scale-[0.98] transition-transform"
    >
      Tentar novamente
    </button>
  </div>
);

export default LoadError;
