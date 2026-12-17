/**
 * Client-side form validation, accessible inline errors, password visibility toggles,
 * and Supabase Auth + Contact persistence.
 */

import { isSupabaseConfigured, supabase } from './supabaseClient.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initForms() {
  initPasswordToggles();
  initValidatedForms();
  initExistingSessionBanner();
}

function initPasswordToggles() {
  const toggleButtons = document.querySelectorAll('[data-password-toggle]');

  toggleButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const targetId = button.getAttribute('data-password-toggle');
      const input = targetId ? document.getElementById(targetId) : null;
      if (!input) return;

      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';

      button.setAttribute('aria-pressed', String(isHidden));
      button.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');

      const eyeIcon = button.querySelector('.icon-eye');
      const eyeOffIcon = button.querySelector('.icon-eye-off');
      if (eyeIcon && eyeOffIcon) {
        eyeIcon.toggleAttribute('hidden', isHidden);
        eyeOffIcon.toggleAttribute('hidden', !isHidden);
      }
    });
  });
}

async function initExistingSessionBanner() {
  if (!isSupabaseConfigured || !supabase) return;

  const loginForm = document.querySelector('[data-validate-form="login"]');
  const signupForm = document.querySelector('[data-validate-form="signup"]');
  const authForm = loginForm || signupForm;
  if (!authForm) return;

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const card = authForm.closest('section') || document;
    const statusBanner = card.querySelector('[data-form-status]');
    const statusText = card.querySelector('[data-form-status-text]');
    if (!statusBanner || !statusText) return;

    statusBanner.classList.remove('form-banner--error');
    statusText.textContent = `Signed in as ${user.email}. `;

    const signOutBtn = document.createElement('button');
    signOutBtn.type = 'button';
    signOutBtn.className = 'form-link';
    signOutBtn.style.cssText = 'border:0;background:transparent;padding:0;cursor:pointer;text-decoration:underline;';
    signOutBtn.textContent = 'Sign out';
    signOutBtn.addEventListener('click', async () => {
      await supabase.auth.signOut();
      statusText.textContent = 'Signed out successfully.';
      signOutBtn.remove();
    });
    statusText.appendChild(signOutBtn);
    statusBanner.hidden = false;
  } catch {
    // Ignore session check errors on unauthenticated load.
  }
}

function initValidatedForms() {
  const forms = document.querySelectorAll('[data-validate-form]');

  forms.forEach((form) => {
    const formType = form.getAttribute('data-validate-form');
    const card = form.closest('section') || document;
    const statusBanner = card.querySelector('[data-form-status]');
    const statusText = card.querySelector('[data-form-status-text]');

    const fields = Array.from(form.querySelectorAll('input, textarea'));

    fields.forEach((field) => {
      field.addEventListener('input', () => {
        if (field.getAttribute('aria-invalid') === 'true') {
          validateField(field, form, formType);
        }
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      if (statusBanner) {
        statusBanner.hidden = true;
        statusBanner.classList.remove('form-banner--error');
      }

      let firstInvalid = null;

      fields.forEach((field) => {
        const isValid = validateField(field, form, formType);
        if (!isValid && !firstInvalid) {
          firstInvalid = field;
        }
      });

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      await handleFormSubmit(form, formType, statusBanner, statusText);
    });
  });
}

function validateField(field, form, formType) {
  const value = field.value.trim();
  let errorMessage = '';

  if (field.name === 'name') {
    if (!value) {
      errorMessage = 'Please enter your name.';
    } else if (value.length < 2) {
      errorMessage = 'Name must be at least 2 characters.';
    }
  } else if (field.name === 'email') {
    if (!value) {
      errorMessage = 'Please enter your email address.';
    } else if (!EMAIL_PATTERN.test(value)) {
      errorMessage = 'Please enter a valid email address.';
    }
  } else if (field.name === 'subject') {
    if (!value) {
      errorMessage = 'Please enter a topic for your message.';
    }
  } else if (field.name === 'message') {
    if (!value) {
      errorMessage = 'Please enter a message.';
    } else if (value.length < 10) {
      errorMessage = 'Message must be at least 10 characters.';
    }
  } else if (field.name === 'password') {
    if (!field.value) {
      errorMessage = 'Please enter your password.';
    } else if (formType === 'signup' && field.value.length < 8) {
      errorMessage = 'Password must be at least 8 characters.';
    }
  } else if (field.name === 'confirmPassword') {
    const passwordInput = form.querySelector('input[name="password"]');
    if (!field.value) {
      errorMessage = 'Please confirm your password.';
    } else if (passwordInput && field.value !== passwordInput.value) {
      errorMessage = 'Passwords do not match.';
    }
  }

  const errorId = field.getAttribute('aria-describedby');
  const errorEl = errorId ? document.getElementById(errorId) : null;

  if (errorMessage) {
    field.setAttribute('aria-invalid', 'true');
    if (errorEl) {
      errorEl.textContent = errorMessage;
    }
    return false;
  }

  field.removeAttribute('aria-invalid');
  if (errorEl) {
    errorEl.textContent = '';
  }
  return true;
}

async function handleFormSubmit(form, formType, statusBanner, statusText) {
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalLabel = submitBtn ? submitBtn.textContent : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Please wait...';
  }

  try {
    const emailField = form.querySelector('input[name="email"]');
    const passwordField = form.querySelector('input[name="password"]');
    const email = emailField ? emailField.value.trim() : '';
    const password = passwordField ? passwordField.value : '';

    if (!isSupabaseConfigured || !supabase) {
      showBanner(
        statusBanner,
        statusText,
        'Supabase configuration is missing. Check your .env settings.',
        true
      );
      return;
    }

    if (formType === 'login') {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        showBanner(statusBanner, statusText, error.message, true);
        return;
      }
      showBanner(
        statusBanner,
        statusText,
        `Signed in as ${data.user?.email || email}. Welcome back to FSP.`
      );
      form.reset();
      return;
    }

    if (formType === 'signup') {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        showBanner(statusBanner, statusText, error.message, true);
        return;
      }

      if (data.user) {
        const displayName = email.split('@')[0] || 'Freelancer';
        await supabase.from('freelancer_users').upsert(
          {
            id: `usr_${data.user.id.slice(0, 8)}`,
            auth_user_id: data.user.id,
            name: displayName,
            email,
            plan: 'Starter',
            joined_date: new Date().toISOString().slice(0, 10),
            status: 'Active',
            role: 'Freelancer',
          },
          { onConflict: 'email' }
        );
      }

      const message = data.session
        ? `Account created and signed in as ${email}.`
        : `Account created for ${email}. Check your email to confirm your address before logging in.`;
      showBanner(statusBanner, statusText, message);
      form.reset();
      return;
    }

    if (formType === 'contact') {
      const name = (form.querySelector('input[name="name"]')?.value || '').trim();
      const subject = (form.querySelector('input[name="subject"]')?.value || '').trim();
      const message = (form.querySelector('textarea[name="message"]')?.value || '').trim();

      const { error } = await supabase.from('contact_messages').insert([
        { name, email, subject, message },
      ]);
      if (error) {
        showBanner(statusBanner, statusText, error.message, true);
        return;
      }

      showBanner(
        statusBanner,
        statusText,
        `Thanks, ${name}. Your message has been received and saved.`
      );
      form.reset();
    }
  } catch (err) {
    showBanner(
      statusBanner,
      statusText,
      err?.message || 'Unable to reach Supabase right now. Please try again.',
      true
    );
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  }
}

function showBanner(banner, textEl, message, isError = false) {
  if (!banner || !textEl) return;
  textEl.textContent = message;
  banner.classList.toggle('form-banner--error', isError);
  banner.hidden = false;
  banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
