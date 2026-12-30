/** The saved choice, or the device preference until the reader makes one. */
export const prefersDark = (): boolean => {
  const saved = localStorage.getItem('theme');
  return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const show = (dark: boolean) => {
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.classList.toggle('light', !dark);
};

/** Runs before the first render, so no screen appears in the wrong theme. */
export const applySavedTheme = () => show(prefersDark());

export const saveTheme = (dark: boolean) => {
  localStorage.setItem('theme', dark ? 'dark' : 'light');
  show(dark);
};
