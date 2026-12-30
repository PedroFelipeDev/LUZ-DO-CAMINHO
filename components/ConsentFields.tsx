import React from 'react';

const STATEMENTS = [
  'Tenho 18 anos ou mais.',
  'Li o aviso de privacidade e autorizo guardar minhas anotações e conversas, que podem revelar minha fé, e enviar minhas perguntas à inteligência artificial do Google.',
];

/** The two statements a reader accepts, separately, before anything personal is stored. */
const ConsentFields: React.FC = () => (
  <div className="space-y-2">
    {STATEMENTS.map((text) => (
      <label key={text} className="flex min-h-11 items-start gap-3 text-left text-xs leading-relaxed text-gray-700 dark:text-gray-300">
        <input type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[#8a7300] dark:accent-primary" />
        <span>{text}</span>
      </label>
    ))}
  </div>
);

export default ConsentFields;
