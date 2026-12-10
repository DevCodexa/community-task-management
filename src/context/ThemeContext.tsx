import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type Theme = 'light' | 'dark' | 'iceBlue' | 'blueMor';

interface ThemeContextType {
  theme: Theme;
  isIceBlue: boolean;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: 'dark',
  isIceBlue: false,
  setTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved=localStorage.getItem('ttc.management.theme');
      if(saved==='light'||saved==='dark'||saved==='iceBlue'||saved==='blueMor') return saved;
    } catch { /* storage can be unavailable */ }
    return 'dark';
  });

  const isIceBlue = theme === 'iceBlue';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('ttc.management.theme',theme); } catch { /* storage unavailable */ }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, isIceBlue, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);

