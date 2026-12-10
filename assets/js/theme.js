/**
 * Theme management for FSP.
 * Persists user selection in localStorage and respects prefers-color-scheme.
 */

const STORAGE_KEY = 'fsp-theme';

/**
 * Determine the active theme from storage or system preference.
 * @returns {'light' | 'dark'}
 */
function getInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Apply theme attribute to root and sync toggle button accessibility state.
 * @param {'light' | 'dark'} theme
 */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);

  const toggleButtons = document.querySelectorAll('[data-theme-toggle]');
  const isDark = theme === 'dark';

  toggleButtons.forEach((button) => {
    button.setAttribute('aria-pressed', String(isDark));
    button.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
  });
}

export function initTheme() {
  applyTheme(getInitialTheme());

  const toggleButtons = document.querySelectorAll('[data-theme-toggle]');
  toggleButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors in restricted browsing contexts.
      }
    });
  });

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  mediaQuery.addEventListener('change', (event) => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        return;
      }
    } catch {
      // Proceed with system change if storage cannot be read.
    }
    applyTheme(event.matches ? 'dark' : 'light');
  });
}
