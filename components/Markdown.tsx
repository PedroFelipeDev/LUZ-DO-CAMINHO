import React from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const COMPONENTS: Components = {
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" className="underline" />,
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
};

/** AI replies, in the chat and wherever they were saved. */
const Markdown: React.FC<{ children: string }> = ({ children }) => (
  <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed">
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>{children}</ReactMarkdown>
  </div>
);

export default Markdown;
