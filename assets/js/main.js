/**
 * Main entry point for FSP static pages.
 */

import { initTheme } from './theme.js';
import { initNav } from './nav.js';
import { initForms } from './forms.js';

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNav();
  initForms();
  initFaqAccordion();
  initInvoiceFilters();
  initScrollReveal();
});

/**
 * Accessible FAQ accordion with keyboard arrow navigation.
 */
function initFaqAccordion() {
  const groups = document.querySelectorAll('[data-faq-group]');

  groups.forEach((group) => {
    const triggers = Array.from(group.querySelectorAll('.faq-trigger'));

    triggers.forEach((trigger, index) => {
      trigger.addEventListener('click', () => {
        const isExpanded = trigger.getAttribute('aria-expanded') === 'true';
        const panelId = trigger.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        if (!panel) return;

        trigger.setAttribute('aria-expanded', String(!isExpanded));
        panel.hidden = isExpanded;
      });

      trigger.addEventListener('keydown', (event) => {
        let nextIndex = null;

        if (event.key === 'ArrowDown') {
          nextIndex = (index + 1) % triggers.length;
        } else if (event.key === 'ArrowUp') {
          nextIndex = (index - 1 + triggers.length) % triggers.length;
        } else if (event.key === 'Home') {
          nextIndex = 0;
        } else if (event.key === 'End') {
          nextIndex = triggers.length - 1;
        }

        if (nextIndex !== null) {
          event.preventDefault();
          triggers[nextIndex].focus();
        }
      });
    });
  });
}

/**
 * Filter rows in the hero dashboard invoice preview table.
 */
function initInvoiceFilters() {
  const filterTabs = Array.from(document.querySelectorAll('[data-invoice-filter]'));
  const rows = Array.from(document.querySelectorAll('[data-invoice-status]'));

  if (filterTabs.length === 0 || rows.length === 0) {
    return;
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const selected = tab.getAttribute('data-invoice-filter');

      filterTabs.forEach((btn) => {
        const active = btn === tab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });

      rows.forEach((row) => {
        const status = row.getAttribute('data-invoice-status');
        const shouldShow = selected === 'all' || status === selected;
        row.hidden = !shouldShow;
      });
    });
  });
}

/**
 * Subtle fade-up reveal on scroll; respects prefers-reduced-motion.
 */
function initScrollReveal() {
  const elements = Array.from(document.querySelectorAll('.reveal'));
  if (elements.length === 0) {
    return;
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || !('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.08,
      rootMargin: '0px 0px -32px 0px',
    }
  );

  elements.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) {
      el.classList.add('is-visible');
    } else {
      observer.observe(el);
    }
  });
}
