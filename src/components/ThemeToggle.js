import React, { useEffect } from 'react';
import { Moon, Sun } from 'lucide-react';
import useUIStore from '../stores/uiStore';

const ThemeToggle = () => {
  const darkMode = useUIStore((state) => state.darkMode);
  const toggleDarkMode = useUIStore((state) => state.toggleDarkMode);
  const label = darkMode ? 'Switch to light mode' : 'Switch to dark mode';
  const Icon = darkMode ? Sun : Moon;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  return (
    <button type="button" onClick={toggleDarkMode} className="btn-icon" title={label} aria-label={label}>
      <Icon size={17} aria-hidden="true" />
    </button>
  );
};

export default ThemeToggle;
