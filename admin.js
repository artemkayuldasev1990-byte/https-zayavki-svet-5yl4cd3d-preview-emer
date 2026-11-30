// Admin panel functionality
class AdminPanel {
  constructor() {
    this.tableBody = document.getElementById('requests-tbody');
    this.filterForm = document.getElementById('filter-form');
    this.searchInput = document.getElementById('search');
    this.pagination = document.getElementById('pagination');
    this.pageInfo = document.getElementById('page-info');
    this.prevBtn = document.getElementById('prev-page');
    this.nextBtn = document.getElementById('next-page');
    this.refreshBtn = document.getElementById('refresh-btn');
    this.resetFiltersBtn = document.getElementById('reset-filters');
    this.exportBtn = document.getElementById('export-csv');
    this.logoutBtn = document.getElementById('logout-btn');
    this.sidebarToggle = document.getElementById('sidebar-toggle');
    this.sidebarFilters = document.getElementById('sidebar-filters');
    this.emptyState = document.getElementById('empty-state');
    this.counters = {
      new: document.querySelector('.counter-new .counter-value'),
      pending: document.querySelector('.counter-pending .counter-value'),
      total: document.querySelector('.counter-total .counter-value')
    };
    
    // Modals
    this.detailModal = document.getElementById('detail-modal');
    this.editModal = document.getElementById('edit-modal');
    this.deleteModal = document.getElementById('delete-modal');
    this.toastContainer = document.getElementById('toast-container');
    
    this.currentPage = 1;
    this.currentFilters = {};
    this.currentSort = { field: 'created_at', order: 'desc' };
    this.deleteTargetId = null;
    
    this.init();
  }

  async init() {
    // Check auth on load
    const authValid = await this.verifyAuth();
    if (!authValid) {
      window.location.href = '/admin.html?login=required';
      return;
    }
    
    this.bindEvents();
    await this.loadRequests();
    await this.loadStats();
  }

  bindEvents() {
    // Filters
    this.filterForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.currentPage = 1;
      this.currentFilters = this.getFilters();
      this.loadRequests();
    });
    
    this.resetFiltersBtn?.addEventListener('click', () => {
      this.filterForm?.reset();
      this.currentFilters = {};
      this.currentPage = 1;
      this.loadRequests();
    });
    
    // Search with debounce
    let searchTimeout;
    this.searchInput?.addEventListener('input', () => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        this.currentPage = 1;
        this.currentFilters = this.getFilters();
        this.loadRequests();
      }, 300);
    });
    
    // Pagination
    this.prevBtn?.addEventListener('click', () => {
      if (this.currentPage > 1) {
        this.currentPage--;
        this.loadRequests();
      }
    });
    
    this.nextBtn?.addEventListener('click', () => {
      this.currentPage++;
      this.loadRequests();
    });
    
    // Refresh
    this.refreshBtn?.addEventListener('click', () => {
      this.loadRequests();
      this.loadStats();
    });
    
    // Export
    this.exportBtn?.addEventListener('click', () => this.exportCSV());
    
    // Logout
    this.logoutBtn?.addEventListener('click', () => this.logout());
    
    // Sidebar toggle
    this.sidebarToggle?.addEventListener('click', () => {
      this.sidebarFilters?.classList.toggle('open');
      this.sidebarToggle.setAttribute('aria-expanded', 
        this.sidebarFilters?.classList.contains('open') || 'false');
    });
    
    // Table sorting
    document.querySelectorAll('.requests-table th[data-sort]').forEach(th => {
      th.addEventListener('click', () => this.handleSort(th.dataset.sort));
    });
    
    // Modals
    this.bindModalEvents();
  }

  bindModalEvents() {
    // Close buttons
    document.querySelectorAll('.modal-close-btn, .modal-backdrop').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target === el || el.classList.contains('modal-backdrop') || el.classList.contains('modal-close-btn')) {
          this.closeAllModals();
        }
      });
    });
    
    // Edit form
    const editForm = document.getElementById('edit-form');
    editForm?.addEventListener('submit', (e) => this.handleEditSubmit(e));
    
    // Delete confirmation
    document.getElementById('confirm-delete')?.addEventListener('click', () => this.handleDelete());
  }

  getFilters() {
    const formData = new FormData(this.filterForm);
    const filters = {};
    for (const [key, value] of formData.entries()) {
      if (value) filters[key] = value;
    }
    return filters;
  }

  async verifyAuth() {
    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify' }),
        credentials: 'include'
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async loadRequests() {
    this.showLoading(true);
    
    try {
      const params = new URLSearchParams({
        page: this.currentPage,
        limit: 20,
        sort: this.currentSort.field,
        order: this.currentSort.order,
        ...this.currentFilters
      });
      
      const response = await fetch(`/api/requests?${params}`, {
        credentials: 'include'
      });
      
      if (response.status === 401) {
        window.location.href = '/admin.html?login=expired';
        return;
      }
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Ошибка загрузки');
      }
      
      this.renderRequests(result.data);
      this.renderPagination(result.pagination);
    } catch (err) {
      this.showToast('Ошибка загрузки заявок: ' + err.message, 'error');
    } finally {
      this.showLoading(false);
    }
  }

  async loadStats() {
    try {
      const response = await fetch('/api/requests?limit=1', { credentials: 'include' });
      if (!response.ok) return;
      
      const result = await response.json();
      const total = result.pagination?.total || 0;
      
      // Get counts by status
      const statsResponse = await fetch('/api/requests?limit=1000', { credentials: 'include' });
      if (statsResponse.ok) {
        const statsResult = await statsResponse.json();
        const requests = statsResult.data || [];
        
        const newCount = requests.filter(r => r.status === 'new').length;
        const pendingCount = requests.filter(r => ['new', 'accepted', 'in_progress'].includes(r.status)).length;
        
        if (this.counters.new) this.counters.new.textContent = newCount;
        if (this.counters.pending) this.counters.pending.textContent = pendingCount;
        if (this.counters.total) this.counters.total.textContent = total;
      }
    } catch (err) {
      console.error('Stats load error:', err);
    }
  }

  renderRequests(requests) {
    if (!this.tableBody) return;
    
    if (!requests || requests.length === 0) {
      this.tableBody.innerHTML = '';
      this.emptyState.hidden = false;
      this.pagination.hidden = true;
      return;
    }
    
    this.emptyState.hidden = true;
    this.pagination.hidden = false;
    
    this.tableBody.innerHTML = requests.map(req => `
      <tr data-id="${req.id}">
        <td class="ticket">${this.escapeHtml(req.ticket_number)}</td>
        <td>${this.formatDate(req.created_at)}</td>
        <td class="address">${this.escapeHtml(req.building)}, п.${req.entrance}, эт.${req.floor}, кв.${req.apartment}</td>
        <td class="category">${this.getCategoryLabel(req.category)}</td>
        <td>${this.escapeHtml(req.resident_name)}</td>
        <td><a href="tel:${req.phone.replace(/\s/g, '')}" class="phone-link">${this.escapeHtml(req.phone)}</a></td>
        <td><span class="status-badge status-${req.status}">${this.getStatusLabel(req.status)}</span></td>
        <td>
          <div class="action-buttons">
            <button class="action-btn view" data-action="view" data-id="${req.id}" aria-label="Просмотреть">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button class="action-btn edit" data-action="edit" data-id="${req.id}" aria-label="Редактировать">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="action-btn delete" data-action="delete" data-id="${req.id}" aria-label="Удалить">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
    
    // Bind action buttons
    this.tableBody.querySelectorAll('.action-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        if (action === 'view') this.openDetailModal(id);
        else if (action === 'edit') this.openEditModal(id);
        else if (action === 'delete') this.openDeleteModal(id);
      });
    });
  }

  renderPagination(pagination) {
    if (!pagination || pagination.totalPages <= 1) {
      this.pagination.hidden = true;
      return;
    }
    
    this.pagination.hidden = false;
    this.pageInfo.textContent = `Страница ${pagination.page} из ${pagination.totalPages}`;
    this.prevBtn.disabled = pagination.page <= 1;
    this.nextBtn.disabled = pagination.page >= pagination.totalPages;
  }

  handleSort(field) {
    if (this.currentSort.field === field) {
      this.currentSort.order = this.currentSort.order === 'asc' ? 'desc' : 'asc';
    } else {
      this.currentSort.field = field;
      this.currentSort.order = 'desc';
    }
    this.currentPage = 1;
    this.loadRequests();
  }

  async openDetailModal(id) {
    try {
      const response = await fetch(`/api/requests?id=${id}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Не удалось загрузить заявку');
      
      const request = await response.json();
      this.renderDetailModal(request);
      this.detailModal.hidden = false;
      document.body.style.overflow = 'hidden';
    } catch (err) {
      this.showToast('Ошибка: ' + err.message, 'error');
    }
  }

  renderDetailModal(req) {
    const statusLabels = {
      new: 'Новая', accepted: 'Принята', in_progress: 'В работе', done: 'Выполнена', rejected: 'Отклонена'
    };
    const categoryLabels = {
      intercom: '📞 Домофон', access: '🚪 Доступ / Дверь', cctv: '📹 Видеонаблюдение',
      equipment: '⚙️ Оборудование', other: '📦 Другое'
    };
    
    const emailStatus = req.email_sent 
      ? '<span style="color: var(--color-success);">✓ Отправлено</span>' 
      : '<span style="color: var(--color-danger);">✗ Не отправлено</span>';
    const emailError = req.email_error ? `<br><small style="color: var(--color-danger);">Ошибка: ${this.escapeHtml(req.email_error)}</small>` : '';
    
    document.getElementById('detail-ticket').textContent = req.ticket_number;
    document.getElementById('detail-body').innerHTML = `
      <div class="detail-grid">
        <div class="detail-item">
          <span class="detail-label">Номер заявки</span>
          <span class="detail-value code">${this.escapeHtml(req.ticket_number)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Дата создания</span>
          <span class="detail-value">${this.formatDateTime(req.created_at)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Статус</span>
          <span class="detail-value"><span class="status-badge status-${req.status}">${statusLabels[req.status]}</span></span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Email уведомление</span>
          <span class="detail-value">${emailStatus}${emailError}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Корпус</span>
          <span class="detail-value">${this.escapeHtml(req.building)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Подъезд</span>
          <span class="detail-value">${req.entrance}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Этаж</span>
          <span class="detail-value">${req.floor}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Квартира</span>
          <span class="detail-value">${this.escapeHtml(req.apartment)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Категория</span>
          <span class="detail-value">${categoryLabels[req.category]}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Жилец</span>
          <span class="detail-value">${this.escapeHtml(req.resident_name)}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Телефон</span>
          <span class="detail-value"><a href="tel:${req.phone.replace(/\s/g, '')}" class="phone-link">${this.escapeHtml(req.phone)}</a></span>
        </div>
        <div class="detail-item detail-full">
          <span class="detail-label">Описание проблемы</span>
          <span class="detail-value detail-description">${this.escapeHtml(req.description)}</span>
        </div>
        ${req.admin_comment ? `
        <div class="detail-item detail-full">
          <span class="detail-label">Комментарий администратора</span>
          <span class="detail-value detail-description">${this.escapeHtml(req.admin_comment)}</span>
        </div>
        ` : ''}
        ${req.resolution ? `
        <div class="detail-item detail-full">
          <span class="detail-label">Решение / Комментарий к выполнению</span>
          <span class="detail-value detail-description">${this.escapeHtml(req.resolution)}</span>
        </div>
        ` : ''}
      </div>
    `;
  }

  async openEditModal(id) {
    try {
      const response = await fetch(`/api/requests?id=${id}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Не удалось загрузить заявку');
      
      const request = await response.json();
      
      document.getElementById('edit-id').value = request.id;
      document.getElementById('edit-status').value = request.status;
      document.getElementById('edit-category').value = request.category;
      document.getElementById('edit-comment').value = request.admin_comment || '';
      document.getElementById('edit-resolution').value = request.resolution || '';
      
      this.editModal.hidden = false;
      document.body.style.overflow = 'hidden';
    } catch (err) {
      this.showToast('Ошибка: ' + err.message, 'error');
    }
  }

  async handleEditSubmit(e) {
    e.preventDefault();
    
    const saveBtn = document.getElementById('save-edit-btn');
    const id = document.getElementById('edit-id').value;
    
    saveBtn.disabled = true;
    saveBtn.querySelector('.btn-text').style.display = 'none';
    saveBtn.querySelector('.btn-loader').hidden = false;
    
    try {
      const data = {
        status: document.getElementById('edit-status').value,
        category: document.getElementById('edit-category').value,
        admin_comment: document.getElementById('edit-comment').value,
        resolution: document.getElementById('edit-resolution').value
      };
      
      const response = await fetch(`/api/requests?id=${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        credentials: 'include'
      });
      
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Ошибка сохранения');
      }
      
      this.showToast('Заявка обновлена', 'success');
      this.closeAllModals();
      this.loadRequests();
      this.loadStats();
    } catch (err) {
      this.showToast('Ошибка: ' + err.message, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.querySelector('.btn-text').style.display = 'inline';
      saveBtn.querySelector('.btn-loader').hidden = true;
    }
  }

  openDeleteModal(id) {
    const row = this.tableBody.querySelector(`tr[data-id="${id}"]`);
    const ticket = row?.querySelector('.ticket')?.textContent || id;
    
    this.deleteTargetId = id;
    document.getElementById('delete-ticket').textContent = ticket;
    this.deleteModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  async handleDelete() {
    if (!this.deleteTargetId) return;
    
    const confirmBtn = document.getElementById('confirm-delete');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Удаление...';
    
    try {
      const response = await fetch(`/api/requests?id=${this.deleteTargetId}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Ошибка удаления');
      }
      
      this.showToast('Заявка удалена', 'success');
      this.closeAllModals();
      this.loadRequests();
      this.loadStats();
    } catch (err) {
      this.showToast('Ошибка: ' + err.message, 'error');
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = 'Удалить';
      this.deleteTargetId = null;
    }
  }

  async exportCSV() {
    try {
      this.exportBtn.disabled = true;
      this.exportBtn.innerHTML = '<svg class="spinner" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="31.4 31.4"/></svg><span>Экспорт...</span>';
      
      // Fetch all requests
      const response = await fetch('/api/requests?limit=10000', { credentials: 'include' });
      if (!response.ok) throw new Error('Ошибка загрузки данных');
      
      const result = await response.json();
      const requests = result.data || [];
      
      const statusLabels = { new: 'Новая', accepted: 'Принята', in_progress: 'В работе', done: 'Выполнена', rejected: 'Отклонена' };
      const categoryLabels = { intercom: 'Домофон', access: 'Доступ / Дверь', cctv: 'Видеонаблюдение', equipment: 'Оборудование', other: 'Другое' };
      
      const headers = ['№ заявки', 'Дата', 'Корпус', 'Подъезд', 'Этаж', 'Квартира', 'Категория', 'Жилец', 'Телефон', 'Статус', 'Email отправлен', 'Комментарий админа', 'Решение', 'Описание'];
      const rows = requests.map(r => [
        r.ticket_number,
        this.formatDate(r.created_at),
        r.building,
        r.entrance,
        r.floor,
        r.apartment,
        categoryLabels[r.category],
        r.resident_name,
        r.phone,
        statusLabels[r.status],
        r.email_sent ? 'Да' : 'Нет',
        r.admin_comment || '',
        r.resolution || '',
        r.description
      ]);
      
      const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      
      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `requests_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
      
      this.showToast(`Экспортировано ${requests.length} заявок`, 'success');
    } catch (err) {
      this.showToast('Ошибка экспорта: ' + err.message, 'error');
    } finally {
      this.exportBtn.disabled = false;
      this.exportBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Экспорт CSV</span>';
    }
  }

  async logout() {
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
        credentials: 'include'
      });
    } catch {}
    window.location.href = '/admin.html';
  }

  closeAllModals() {
    [this.detailModal, this.editModal, this.deleteModal].forEach(modal => {
      if (modal) modal.hidden = true;
    });
    document.body.style.overflow = '';
  }

  showLoading(show) {
    if (show) {
      this.tableBody.innerHTML = `
        <tr class="loading-row">
          <td colspan="8" class="loading-cell">
            <div class="loading-state">
              <svg class="spinner" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="31.4 31.4"/></svg>
              <span>Загрузка заявок…</span>
            </div>
          </td>
        </tr>
      `;
    }
  }

  showToast(message, type = 'info') {
    if (!this.toastContainer) return;
    
    const icons = {
      success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 12l2 2 4-4"/></svg>',
      error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
      warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    };
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${icons[type]}</svg>
      <span class="toast-message">${this.escapeHtml(message)}</span>
      <button class="toast-close" aria-label="Закрыть"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    `;
    
    this.toastContainer.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    setTimeout(() => toast.remove(), 5000);
  }

  // Helpers
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('ru-RU', { 
      day: '2-digit', month: '2-digit', year: 'numeric',
      timeZone: 'Europe/Moscow'
    });
  }

  formatDateTime(dateStr) {
    return new Date(dateStr).toLocaleString('ru-RU', { 
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: 'Europe/Moscow'
    });
  }

  getStatusLabel(status) {
    const labels = { new: 'Новая', accepted: 'Принята', in_progress: 'В работе', done: 'Выполнена', rejected: 'Отклонена' };
    return labels[status] || status;
  }

  getCategoryLabel(category) {
    const labels = { intercom: 'Домофон', access: 'Доступ / Дверь', cctv: 'Видеонаблюдение', equipment: 'Оборудование', other: 'Другое' };
    return labels[category] || category;
  }
}

// Initialize admin panel
document.addEventListener('DOMContentLoaded', () => {
  // Check if we're on admin page
  if (document.getElementById('requests-table')) {
    new AdminPanel();
  }
  
  // Handle login form if present
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;
      const errorEl = document.getElementById('login-error');
      const submitBtn = loginForm.querySelector('button[type="submit"]');
      
      submitBtn.disabled = true;
      submitBtn.textContent = 'Вход...';
      errorEl.hidden = true;
      
      try {
        const response = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
          credentials: 'include'
        });
        
        const result = await response.json();
        
        if (!response.ok) {
          errorEl.textContent = result.error || 'Ошибка входа';
          errorEl.hidden = false;
          return;
        }
        
        window.location.href = '/admin.html';
      } catch (err) {
        errorEl.textContent = 'Ошибка соединения';
        errorEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Войти';
      }
    });
  }
});
