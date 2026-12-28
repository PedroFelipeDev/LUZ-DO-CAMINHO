import forms from '@tailwindcss/forms';
import animate from 'tailwindcss-animate';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './App.tsx', './index.tsx', './components/**/*.tsx'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: '#f2d00d',
        // Brand gold dark enough to read as text on light backgrounds (WCAG AA)
        gold: '#7a6206',
        'background-light': '#fcfbf8',
        'background-dark': '#121214',
        'chat-ai': '#ffffff',
        'chat-user': '#fef9e6',
      },
      fontFamily: {
        display: ['Inter', 'sans-serif'],
        serif: ['Lora', 'serif'],
      },
      screens: {
        // Phones held sideways
        short: { raw: '(max-height: 500px)' },
      },
    },
  },
  plugins: [forms, animate],
};
