// Public site form handling
class RequestForm {
  constructor() {
    this.form = document.getElementById('request-form');
    this.submitBtn = document.getElementById('submit-btn');
    this.successModal = document.getElementById('success-modal');
    this.ticketNumberEl = document.getElementById('ticket-number');
    this.modalClose = document.getElementById('modal-close');
    this.copyBtn = document.getElementById('copy-ticket');
    this.privacyModal = document.getElementById('privacy-modal');
    this.privacyHint = document.getElementById('privacy-hint');
    this.privacyAccept = document.getElementById('privacy-accept');
    this.privacyCloseBtns = this.privacyModal?.querySelectorAll('.modal-close-btn');
    
    this.init();
  }

  init() {
    if (!this.form) return;
    
    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    this.modalClose?.addEventListener('click', () => this.closeSuccessModal());
    this.copyBtn?.addEventListener('click', () => this.copyTicketNumber());
    this.successModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => this.closeSuccessModal());
    
    // Privacy modal
    this.privacyHint?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPrivacyModal();
    });
    this.privacyAccept?.addEventListener('click', () => this.closePrivacyModal());
    this.privacyCloseBtns?.forEach(btn => btn.addEventListener('click', () => this.closePrivacyModal()));
    this.privacyModal?.querySelector('.modal-backdrop')?.addEventListener('click', () => this.closePrivacyModal());
    
    // Phone formatting
    const phoneInput = document.getElementById('phone');
    if (phoneInput) {
      phoneInput.addEventListener('input', (e) => this.formatPhone(e));
    }
    
    // Real-time validation
    this.form.querySelectorAll('input, select, textarea').forEach(el => {
      el.addEventListener('blur', () => this.validateField(el));
      el.addEventListener('input', () => this.clearError(el));
    });
  }

  async handleSubmit(e) {
    e.preventDefault();
    
    if (!this.validateForm()) return;
    
    this.setLoading(true);
    
    const formData = new FormData(this.form);
    const data = Object.fromEntries(formData.entries());
    data.consent = data.consent === 'on';
    
    try {
      const response = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Ошибка отправки заявки');
      }
      
      this.showSuccess(result.ticket_number);
      this.form.reset();
    } catch (err) {
      this.showError(err.message);
    } finally {
      this.setLoading(false);
    }
  }

  validateForm() {
    let isValid = true;
    const requiredFields = this.form.querySelectorAll('[required]');
    
    requiredFields.forEach(field => {
      if (!this.validateField(field)) {
        isValid = false;
      }
    });
    
    // Check consent specifically
    const consent = this.form.querySelector('#consent');
    if (consent && !consent.checked) {
      this.showFieldError(consent, 'Необходимо согласие на обработку данных');
      isValid = false;
    }
    
    return isValid;
  }

  validateField(field) {
    const value = field.value.trim();
    let isValid = true;
    let errorMessage = '';
    
    if (field.hasAttribute('required') && !value) {
      isValid = false;
      errorMessage = 'Это поле обязательно';
    } else if (field.type === 'tel' && value) {
      const phoneRegex = /^\+7\s\d{3}\s\d{3}\s\d{2}\s\d{2}$/;
      if (!phoneRegex.test(value)) {
        isValid = false;
        errorMessage = 'Формат: +7 999 123 45 67';
      }
    } else if (field.tagName === 'SELECT' && field.required && !value) {
      isValid = false;
      errorMessage = 'Выберите значение';
    }
    
    if (!isValid) {
      this.showFieldError(field, errorMessage);
    } else {
      this.clearError(field);
    }
    
    return isValid;
  }

  showFieldError(field, message) {
    field.setAttribute('aria-invalid', 'true');
    const errorEl = field.parentElement?.querySelector('.form-error');
    if (errorEl) {
      errorEl.textContent = message;
    }
  }

  clearError(field) {
    field.removeAttribute('aria-invalid');
    const errorEl = field.parentElement?.querySelector('.form-error');
    if (errorEl) {
      errorEl.textContent = '';
    }
  }

  formatPhone(e) {
    let value = e.target.value.replace(/\D/g, '');
    if (value.startsWith('7') || value.startsWith('8')) {
      value = value.slice(1);
    }
    if (value.length > 10) value = value.slice(0, 10);
    
    let formatted = '+7';
    if (value.length > 0) formatted += ' ' + value.slice(0, 3);
    if (value.length >= 3) formatted += ' ' + value.slice(3, 6);
    if (value.length >= 6) formatted += ' ' + value.slice(6, 8);
    if (value.length >= 8) formatted += ' ' + value.slice(8, 10);
    
    e.target.value = formatted;
  }

  setLoading(loading) {
    this.submitBtn.disabled = loading;
    this.submitBtn.querySelector('.btn-text').style.display = loading ? 'none' : 'inline';
    this.submitBtn.querySelector('.btn-loader').style.display = loading ? 'inline-flex' : 'none';
  }

  showSuccess(ticketNumber) {
    this.ticketNumberEl.textContent = ticketNumber;
    this.successModal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.ticketNumberEl.focus();
  }

  closeSuccessModal() {
    this.successModal.hidden = true;
    document.body.style.overflow = '';
  }

  copyTicketNumber() {
    const ticket = this.ticketNumberEl.textContent;
    navigator.clipboard.writeText(ticket).then(() => {
      this.copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>';
      setTimeout(() => {
        this.copyBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      }, 1500);
    });
  }

  openPrivacyModal() {
    this.privacyModal.hidden = false;
    document.body.style.overflow = 'hidden';
    this.privacyAccept?.focus();
  }

  closePrivacyModal() {
    this.privacyModal.hidden = true;
    document.body.style.overflow = '';
  }

  showError(message) {
    // Create toast notification
    const toast = document.createElement('div');
    toast.className = 'toast error';
    toast.innerHTML = `
      <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
      <span class="toast-message">${message}</span>
      <button class="toast-close" aria-label="Закрыть"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    `;
    
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.setAttribute('aria-live', 'polite');
      container.setAttribute('aria-label', 'Уведомления');
      document.body.appendChild(container);
    }
    
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    setTimeout(() => toast.remove(), 5000);
  }
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  new RequestForm();
  
  // Counter animation
  const counters = document.querySelectorAll('[data-counter]');
  const animateCounters = () => {
    counters.forEach(counter => {
      const target = parseInt(counter.dataset.counter);
      const duration = 2000;
      const step = target / (duration / 16);
      let current = 0;
      
      const update = () => {
        current += step;
        if (current < target) {
          counter.textContent = Math.floor(current);
          requestAnimationFrame(update);
        } else {
          counter.textContent = target;
        }
      };
      update();
    });
  };
  
  // IntersectionObserver for counter animation
  const heroStats = document.querySelector('.hero-stats');
  if (heroStats) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          animateCounters();
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    observer.observe(heroStats);
  }
  
  // Reveal animations
  const revealElements = document.querySelectorAll('.reveal');
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.1 });
  revealElements.forEach(el => revealObserver.observe(el));
});
