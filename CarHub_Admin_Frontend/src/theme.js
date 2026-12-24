import { useState, useEffect } from 'react';

// The admin's look: mode (dark / light) + accent color. Saved in this browser only.
// Applied as <html data-theme="..." data-accent="...">; styles/theme.css does the rest.

export const ACCENTS = [
  { id: 'gold', label: 'Gold', color: '#FFD700' },
  { id: 'blue', label: 'Blue', color: '#3B82F6' },
  { id: 'red', label: 'Red', color: '#EF4444' },
  { id: 'green', label: 'Green', color: '#10B981' },
  { id: 'purple', label: 'Purple', color: '#8B5CF6' },
  { id: 'pink', label: 'Pink', color: '#EC4899' },
  { id: 'orange', label: 'Orange', color: '#F59E0B' },
  { id: 'teal', label: 'Teal', color: '#14B8A6' },
];

const KEY = 'adminTheme';
const DEFAULT = { mode: 'dark', accent: 'gold' };
const EVENT = 'admin-theme-change';

export const getTheme = () => {
  try {
    const t = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    if (!['dark', 'light'].includes(t.mode)) t.mode = DEFAULT.mode;
    if (!ACCENTS.some((a) => a.id === t.accent)) t.accent = DEFAULT.accent;
    return t;
  } catch (e) {
    return DEFAULT;
  }
};

export const applyTheme = (t) => {
  document.documentElement.dataset.theme = t.mode;
  document.documentElement.dataset.accent = t.accent;
};

export const saveTheme = (t) => {
  localStorage.setItem(KEY, JSON.stringify(t));
  applyTheme(t);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: t }));
};

// const [theme, setTheme] = useTheme();   setTheme({ mode: 'light' })
export const useTheme = () => {
  const [theme, setState] = useState(getTheme);
  useEffect(() => {
    const onChange = (e) => setState(e.detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);
  return [theme, (patch) => saveTheme({ ...getTheme(), ...patch })];
};
