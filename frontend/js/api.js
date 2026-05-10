/* ============================================================
   VIGI-IA — Shared JS Utilities (API Client + Auth + Utils)
   ============================================================ */

// ── Token Manager ────────────────────────────────────────────
const TokenManager = {
  _token: null,
  get() { return this._token || sessionStorage.getItem('vigiai_token'); },
  set(t) { this._token = t; sessionStorage.setItem('vigiai_token', t); },
  clear() { this._token = null; sessionStorage.removeItem('vigiai_token'); }
};

// ── API Client ───────────────────────────────────────────────
const API = {
  baseURL: '/api',

  async request(method, path, body = null, retry = true) {
    const headers = { 'Content-Type': 'application/json' };
    const token = TokenManager.get();
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const opts = { method, headers, credentials: 'include' };
    if (body) opts.body = JSON.stringify(body);

    let res = await fetch(this.baseURL + path, opts);

    // Auto-refresh token expirado
    if (res.status === 401 && retry) {
      const refreshed = await this.refreshToken();
      if (refreshed) return this.request(method, path, body, false);
      this.onUnauthorized();
      throw new Error('Sessão expirada');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw { status: res.status, message: data.error || 'Erro desconhecido', data };
    return data;
  },

  async refreshToken() {
    try {
      const data = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).then(r => r.json());
      if (data.accessToken) { TokenManager.set(data.accessToken); return true; }
      return false;
    } catch { return false; }
  },

  onUnauthorized() {
    TokenManager.clear();
    if (!window.location.pathname.includes('index')) window.location.href = '/index.html';
  },

  get:    (path)        => API.request('GET',    path),
  post:   (path, body)  => API.request('POST',   path, body),
  put:    (path, body)  => API.request('PUT',    path, body),
  patch:  (path, body)  => API.request('PATCH',  path, body),
  delete: (path)        => API.request('DELETE', path),
};

// ── Auth Utils ────────────────────────────────────────────────
const Auth = {
  async login(email, password) {
    const data = await API.post('/auth/login', { email, password });
    TokenManager.set(data.accessToken);
    sessionStorage.setItem('vigiai_user', JSON.stringify(data.user));
    return data.user;
  },

  async logout() {
    try { await API.post('/auth/logout'); } catch {}
    TokenManager.clear();
    sessionStorage.removeItem('vigiai_user');
    window.location.href = '/index.html';
  },

  getUser() {
    const u = sessionStorage.getItem('vigiai_user');
    return u ? JSON.parse(u) : null;
  },

  requireAuth() {
    const user = this.getUser();
    const token = TokenManager.get();
    if (!user || !token) { window.location.href = '/index.html'; return null; }
    return user;
  },

  requireRole(...roles) {
    const user = this.requireAuth();
    if (user && !roles.includes(user.role)) {
      showToast('Acesso negado para esta seção', 'error');
      window.location.href = '/dashboard.html';
      return null;
    }
    return user;
  }
};

// ── Toast Notifications ───────────────────────────────────────
function showToast(message, type = 'info', duration = 4000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || '💬'}</span><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toast-out 0.3s forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── Date/Time Utils ───────────────────────────────────────────
function formatDateTime(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('pt-BR', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }).format(new Date(iso));
}

function timeAgo(iso) {
  if (!iso) return '—';
  const seconds = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (seconds < 60) return `há ${seconds}s`;
  if (seconds < 3600) return `há ${Math.floor(seconds/60)}min`;
  if (seconds < 86400) return `há ${Math.floor(seconds/3600)}h`;
  return `há ${Math.floor(seconds/86400)}d`;
}

// ── Status Utils ──────────────────────────────────────────────
const STATUS_LABELS = { normal: 'Normal', warning: 'Atenção', critical: 'Crítico', offline: 'Offline', unknown: 'Desconhecido' };
const STATUS_ICONS  = { normal: '🟢', warning: '🟡', critical: '🔴', offline: '⚫', unknown: '⚪' };

function statusBadge(status) {
  return `<span class="badge badge-${status}">${STATUS_ICONS[status]||''} ${STATUS_LABELS[status]||status}</span>`;
}

function tempDisplay(temp, status) {
  if (temp === null || temp === undefined) return '<span class="equip-temp offline">Offline</span>';
  return `<span class="equip-temp ${status}">${temp.toFixed(1)}°C</span>`;
}

// ── Sidebar Render ────────────────────────────────────────────
function renderSidebar(activePage) {
  const user = Auth.getUser();
  if (!user) return;

  const initials = user.name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase();
  const roleLabel = { admin: 'Administrador', operator: 'Operador', client: 'Cliente' }[user.role] || user.role;

  const isAdmin = ['admin','operator'].includes(user.role);

  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;

  sidebar.innerHTML = `
    <div class="sidebar-logo">
      <div class="logo-icon">🛡️</div>
      <div>
        <div class="logo-text">VIGI-IA</div>
        <div class="logo-sub">[Nome da Empresa]</div>
      </div>
    </div>
    <nav class="sidebar-nav">
      <div class="nav-group-label">Principal</div>
      <a href="/dashboard.html" class="nav-link ${activePage==='dashboard'?'active':''}" id="nav-dashboard">
        <span class="nav-icon">📊</span> Dashboard
      </a>
      <a href="/chat.html" class="nav-link ${activePage==='chat'?'active':''}" id="nav-chat">
        <span class="nav-icon">💬</span> Chat com IA
      </a>
      <div class="nav-group-label">Monitoramento</div>
      <a href="/equipment.html" class="nav-link ${activePage==='equipment'?'active':''}" id="nav-equipment">
        <span class="nav-icon">🌡️</span> Equipamentos
      </a>
      <a href="/alerts.html" class="nav-link ${activePage==='alerts'?'active':''}" id="nav-alerts">
        <span class="nav-icon">🔔</span> Alertas
        <span class="nav-badge" id="alert-badge" style="display:none">0</span>
      </a>
      ${isAdmin ? `
      <div class="nav-group-label">Administração</div>
      <a href="/admin.html" class="nav-link ${activePage==='admin'?'active':''}" id="nav-admin">
        <span class="nav-icon">⚙️</span> Usuários
      </a>` : ''}
    </nav>
    <div class="sidebar-footer">
      <div class="user-info" onclick="Auth.logout()">
        <div class="user-avatar">${initials}</div>
        <div>
          <div class="user-name">${user.name.split(' ')[0]}</div>
          <div class="user-role">${roleLabel} • Sair</div>
        </div>
      </div>
    </div>
  `;

  // Buscar contagem de alertas críticos
  API.get('/alerts?limit=100').then(alerts => {
    const critical = alerts.filter(a => a.severity === 'critical').length;
    const badge = document.getElementById('alert-badge');
    if (badge && critical > 0) {
      badge.textContent = critical;
      badge.style.display = 'block';
    }
  }).catch(() => {});
}

// ── WebSocket Connection ──────────────────────────────────────
function connectWebSocket(handlers = {}) {
  if (typeof io === 'undefined') return null;
  const socket = io({ auth: { token: TokenManager.get() } });
  socket.on('readings:update', handlers.onReadings || (() => {}));
  socket.on('alert:new',       handlers.onAlert    || (() => {}));
  socket.on('whatsapp:qr',     handlers.onWAQR     || (() => {}));
  socket.on('whatsapp:ready',  handlers.onWAReady  || (() => {}));
  return socket;
}

// CSS animation for toast-out
const style = document.createElement('style');
style.textContent = `@keyframes toast-out { to { transform: translateX(120%); opacity: 0; } }`;
document.head.appendChild(style);
