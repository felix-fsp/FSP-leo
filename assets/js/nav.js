/**
 * Navigation drawer (keyboard + focus management) and scroll-spy highlighting.
 */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function initNav() {
  initMobileDrawer();
  initScrollSpy();
}

function initMobileDrawer() {
  const openBtn = document.querySelector('[data-menu-open]');
  const closeBtn = document.querySelector('[data-menu-close]');
  const backdrop = document.querySelector('[data-menu-backdrop]');
  const drawer = document.getElementById('mobile-drawer');

  if (!openBtn || !closeBtn || !backdrop || !drawer) {
    return;
  }

  const drawerLinks = drawer.querySelectorAll('[data-drawer-link], .mobile-drawer-actions a');
  let isOpen = false;

  const getFocusableElements = () =>
    Array.from(drawer.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
      (el) => !el.hasAttribute('hidden')
    );

  const openDrawer = () => {
    if (isOpen) return;
    isOpen = true;

    drawer.hidden = false;
    backdrop.hidden = false;

    // Force layout frame so CSS transition runs after removing hidden.
    requestAnimationFrame(() => {
      drawer.classList.add('is-open');
      backdrop.classList.add('is-open');
    });

    openBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';

    const focusable = getFocusableElements();
    if (focusable.length > 0) {
      focusable[0].focus();
    }
  };

  const closeDrawer = ({ restoreFocus = true } = {}) => {
    if (!isOpen) return;
    isOpen = false;

    drawer.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    openBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';

    window.setTimeout(() => {
      if (!isOpen) {
        drawer.hidden = true;
        backdrop.hidden = true;
      }
    }, 240);

    if (restoreFocus) {
      openBtn.focus();
    }
  };

  openBtn.addEventListener('click', openDrawer);
  closeBtn.addEventListener('click', () => closeDrawer({ restoreFocus: true }));
  backdrop.addEventListener('click', () => closeDrawer({ restoreFocus: true }));

  drawerLinks.forEach((link) => {
    link.addEventListener('click', () => {
      closeDrawer({ restoreFocus: false });
    });
  });

  document.addEventListener('keydown', (event) => {
    if (!isOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer({ restoreFocus: true });
      return;
    }

    if (event.key === 'Tab') {
      const focusable = getFocusableElements();
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  const desktopQuery = window.matchMedia('(min-width: 900px)');
  desktopQuery.addEventListener('change', (event) => {
    if (event.matches && isOpen) {
      closeDrawer({ restoreFocus: false });
    }
  });
}

function initScrollSpy() {
  const navLinks = Array.from(document.querySelectorAll('[data-nav-section]'));
  if (navLinks.length === 0 || !('IntersectionObserver' in window)) {
    return;
  }

  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute('data-nav-section');
      return id ? document.getElementById(id) : null;
    })
    .filter(Boolean);

  if (sections.length === 0) {
    return;
  }

  const setActive = (activeId) => {
    navLinks.forEach((link) => {
      const matches = link.getAttribute('data-nav-section') === activeId;
      link.classList.toggle('is-active', matches);
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

      if (visible.length > 0) {
        setActive(visible[0].target.id);
      }
    },
    {
      rootMargin: '-25% 0px -55% 0px',
      threshold: [0.1, 0.35, 0.6],
    }
  );

  sections.forEach((section) => observer.observe(section));
}
