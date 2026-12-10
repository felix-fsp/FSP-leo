/**
 * Client-side form validation, accessible inline errors, and password visibility toggles.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initForms() {
  initPasswordToggles();
  initValidatedForms();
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

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      if (statusBanner) {
        statusBanner.hidden = true;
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

      handleFormSuccess(form, formType, statusBanner, statusText);
    });
  });
}

/**
 * Validate a single form control and update its inline error message.
 * @param {HTMLInputElement | HTMLTextAreaElement} field
 * @param {HTMLFormElement} form
 * @param {string | null} formType
 * @returns {boolean}
 */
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

function handleFormSuccess(form, formType, statusBanner, statusText) {
  const emailField = form.querySelector('input[name="email"]');
  const email = emailField ? emailField.value.trim() : '';

  if (formType === 'login') {
    // Future Supabase Auth connection:
    // const { error } = await supabase.auth.signInWithPassword({ email, password });
    showBanner(
      statusBanner,
      statusText,
      `Validation passed for ${email}. Authentication is not connected in this static preview yet.`
    );
    form.reset();
    return;
  }

  if (formType === 'signup') {
    // Future Supabase Auth connection:
    // const { error } = await supabase.auth.signUp({ email, password });
    showBanner(
      statusBanner,
      statusText,
      `Account details validated for ${email}. Registration will be active once authentication is connected.`
    );
    form.reset();
    return;
  }

  if (formType === 'contact') {
    const nameField = form.querySelector('input[name="name"]');
    const name = nameField ? nameField.value.trim() : 'there';
    showBanner(
      statusBanner,
      statusText,
      `Thanks, ${name}. Your message has been validated and recorded locally—no external email was sent in this static demo.`
    );
    form.reset();
  }
}

function showBanner(banner, textEl, message) {
  if (!banner || !textEl) return;
  textEl.textContent = message;
  banner.hidden = false;
  banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
