(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = null;
  try { token = localStorage.getItem('onair_token'); } catch (_) {}
  let genres = [];
  const charts = {};

  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      ...opts,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { logout(); throw new Error(data.error || 'Нужна авторизация'); }
    if (!res.ok) throw new Error(data.error || 'Ошибка ' + res.status);
    return data;
  }

  /* ---------- auth ---------- */
  function setToken(t) { token = t; try { t ? localStorage.setItem('onair_token', t) : localStorage.removeItem('onair_token'); } catch (_) {} }
  function logout() { setToken(null); $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    $('#loginError').textContent = '';
    try {
      const r = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } });
      if (r.user.role !== 'admin') { $('#loginError').textContent = 'У этого аккаунта нет прав администратора'; return; }
      setToken(r.token);
      start();
    } catch (err) { $('#loginError').textContent = err.message; }
  });
  $('#logoutBtn').addEventListener('click', logout);

  async function start() {
    try {
      const me = await api('/auth/me');
      if (me.role !== 'admin') return logout();
      $('#meName').textContent = me.email;
      $('#login').classList.add('hidden');
      $('#app').classList.remove('hidden');
      genres = await api('/genres');
      route();
    } catch (_) { logout(); }
  }

  /* ---------- router ---------- */
  function route() {
    const view = (location.hash || '#dashboard').slice(1);
    document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
    ($('#view-' + view) || $('#view-dashboard')).classList.remove('hidden');
    document.querySelectorAll('.sidebar nav a').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    ({ dashboard: loadStats, movies: loadMovies, genres: loadGenres, users: loadUsers }[view] || loadStats)();
  }
  window.addEventListener('hashchange', () => token && route());

  /* ---------- dashboard ---------- */
  const fmt = (n) => (n ?? 0).toLocaleString('ru-RU');
  function chart(id, type, labels, datasets, opts = {}) {
    if (!window.Chart) return;
    charts[id]?.destroy();
    charts[id] = new Chart($('#' + id), {
      type, data: { labels, datasets },
      options: {
        plugins: { legend: { display: false } },
        scales: { x: { ticks: { color: '#8b93a7', maxTicksLimit: 10 }, grid: { color: '#2a3040' } },
                  y: { beginAtZero: true, ticks: { color: '#8b93a7', precision: 0 }, grid: { color: '#2a3040' } } },
        ...opts,
      },
    });
  }

  async function loadStats() {
    const s = await api('/admin/stats?days=' + $('#statsDays').value);
    const t = s.totals;
    const k = [
      ['Фильмов', t.movies, `${fmt(t.published)} опубликовано`],
      ['Пользователей', t.users, `+${fmt(t.new_users_period)} за период`],
      ['Просмотров всего', t.views, `${fmt(t.views_today)} за сутки`],
      ['Просмотров за период', t.views_period, ''],
      ['Средний рейтинг', t.avg_rating ?? '—', `${fmt(t.ratings)} оценок`],
      ['В избранном', t.favorites, ''],
    ];
    $('#kpis').innerHTML = k.map(([l, v, sub]) =>
      `<div class="kpi"><div class="l">${esc(l)}</div><div class="v">${typeof v === 'number' ? fmt(v) : esc(v)}</div><div class="muted">${esc(sub)}</div></div>`).join('');

    const short = (d) => d.slice(5).split('-').reverse().join('.');
    chart('viewsChart', 'line', s.views_by_day.map((r) => short(r.date)),
      [{ data: s.views_by_day.map((r) => r.count), borderColor: '#e5383b', backgroundColor: 'rgba(229,56,59,.15)', fill: true, tension: .3, pointRadius: 0 }]);
    chart('usersChart', 'bar', s.users_by_day.map((r) => short(r.date)),
      [{ data: s.users_by_day.map((r) => r.count), backgroundColor: '#5b8def', borderRadius: 4 }]);
    chart('genresChart', 'bar', s.genres.map((g) => g.name),
      [{ data: s.genres.map((g) => g.views), backgroundColor: '#e5383b', borderRadius: 4 }]);

    $('#topMovies').innerHTML = '<tr><th>#</th><th>Фильм</th><th>Просмотры</th></tr>' +
      (s.top_movies.map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m.title)}</td><td>${fmt(m.views)}</td></tr>`).join('') ||
       '<tr><td colspan="3" class="muted">Пока нет просмотров</td></tr>');
    $('#topRated').innerHTML = '<tr><th>#</th><th>Фильм</th><th>Рейтинг</th><th>Голосов</th></tr>' +
      (s.top_rated.map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m.title)}</td><td>★ ${m.rating}</td><td>${fmt(m.votes)}</td></tr>`).join('') ||
       '<tr><td colspan="4" class="muted">Пока нет оценок</td></tr>');
  }
  $('#statsDays').addEventListener('change', loadStats);

  /* ---------- movies ---------- */
  let searchTimer;
  $('#movieSearch').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(loadMovies, 300); });

  async function loadMovies() {
    const q = $('#movieSearch').value.trim();
    const r = await api('/admin/movies?limit=200' + (q ? '&search=' + encodeURIComponent(q) : ''));
    $('#moviesTable').innerHTML =
      '<tr><th></th><th>Название</th><th>Год</th><th>Жанры</th><th>Статус</th><th>Просмотры</th><th>Рейтинг</th><th></th></tr>' +
      (r.items.map((m) => `<tr>
        <td>${m.poster_url ? `<img class="thumb" src="${esc(m.poster_url)}" alt="">` : '<div class="thumb"></div>'}</td>
        <td><b>${esc(m.title)}</b><div class="muted">/${esc(m.slug)}</div></td>
        <td>${esc(m.year ?? '')}</td>
        <td>${m.genres.map((g) => `<span class="badge">${esc(g.name)}</span>`).join('')}</td>
        <td>${m.is_published ? '<span class="badge ok">опубликован</span>' : '<span class="badge">черновик</span>'}
            ${m.is_featured ? '<span class="badge red">featured</span>' : ''}</td>
        <td>${fmt(m.views_count)}</td>
        <td>${m.rating ? '★ ' + m.rating : '—'}</td>
        <td class="row"><button class="btn small" data-edit="${m.id}">Изменить</button>
            <button class="btn small danger" data-del="${m.id}" data-title="${esc(m.title)}">Удалить</button></td>
      </tr>`).join('') || '<tr><td colspan="8" class="muted">Фильмов пока нет — добавьте первый</td></tr>');
  }

  $('#moviesTable').addEventListener('click', async (e) => {
    const edit = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-del]');
    if (edit) openMovie(await api('/admin/movies/' + edit.dataset.edit));
    if (del && confirm(`Удалить «${del.dataset.title}»? Это действие необратимо.`)) {
      await api('/admin/movies/' + del.dataset.del, { method: 'DELETE' });
      loadMovies();
    }
  });

  const dlg = $('#movieDialog');
  const form = $('#movieForm');
  let editingId = null;

  function openMovie(m = null) {
    editingId = m?.id || null;
    form.reset();
    $('#movieError').textContent = '';
    $('#movieFormTitle').textContent = m ? 'Редактировать фильм' : 'Новый фильм';
    const sel = new Set((m?.genres || []).map((g) => g.id));
    $('#genreChecks').innerHTML = genres.map((g) =>
      `<label><input type="checkbox" value="${g.id}" ${sel.has(g.id) ? 'checked' : ''}>${esc(g.name)}</label>`).join('');
    if (m) {
      for (const el of form.elements) {
        if (!el.name || !(el.name in m)) continue;
        if (el.type === 'checkbox') el.checked = !!m[el.name];
        else el.value = m[el.name] ?? '';
      }
    }
    updatePreview();
    dlg.showModal();
  }
  function updatePreview() {
    const url = form.elements.poster_url.value;
    $('#posterPreview').src = url;
    $('#posterPreview').classList.toggle('hidden', !url);
  }
  form.elements.poster_url.addEventListener('input', updatePreview);
  $('#addMovieBtn').addEventListener('click', () => openMovie());
  $('#cancelMovie').addEventListener('click', () => dlg.close());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {};
    for (const el of form.elements) {
      if (!el.name) continue;
      body[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
    }
    if (!body.slug) delete body.slug;
    body.genre_ids = [...$('#genreChecks').querySelectorAll('input:checked')].map((i) => +i.value);
    try {
      await api('/admin/movies' + (editingId ? '/' + editingId : ''), { method: editingId ? 'PUT' : 'POST', body });
      dlg.close();
      loadMovies();
    } catch (err) { $('#movieError').textContent = err.message; }
  });

  /* ---------- genres ---------- */
  async function loadGenres() {
    genres = await api('/genres');
    $('#genresTable').innerHTML = '<tr><th>Название</th><th>Slug</th><th>Фильмов</th><th></th></tr>' +
      genres.map((g) => `<tr><td>${esc(g.name)}</td><td class="muted">${esc(g.slug)}</td><td>${g.movies_count}</td>
        <td><button class="btn small danger" data-gdel="${g.id}" data-name="${esc(g.name)}">Удалить</button></td></tr>`).join('');
  }
  $('#genreForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/admin/genres', { method: 'POST', body: { name: e.target.name.value } });
      e.target.reset();
      loadGenres();
    } catch (err) { alert(err.message); }
  });
  $('#genresTable').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-gdel]');
    if (b && confirm(`Удалить жанр «${b.dataset.name}»?`)) {
      await api('/admin/genres/' + b.dataset.gdel, { method: 'DELETE' });
      loadGenres();
    }
  });

  /* ---------- users ---------- */
  async function loadUsers() {
    const users = await api('/admin/users');
    $('#usersTable').innerHTML = '<tr><th>ID</th><th>Имя</th><th>Email</th><th>Роль</th><th>Просмотров</th><th>Регистрация</th><th></th></tr>' +
      users.map((u) => `<tr><td>${u.id}</td><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
        <td>${u.role === 'admin' ? '<span class="badge red">admin</span>' : '<span class="badge">user</span>'}</td>
        <td>${fmt(u.views_count)}</td><td>${new Date(u.created_at).toLocaleDateString('ru-RU')}</td>
        <td><button class="btn small" data-role="${u.role === 'admin' ? 'user' : 'admin'}" data-uid="${u.id}">
          ${u.role === 'admin' ? 'Снять админа' : 'Сделать админом'}</button></td></tr>`).join('');
  }
  $('#usersTable').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-uid]');
    if (!b) return;
    try { await api(`/admin/users/${b.dataset.uid}/role`, { method: 'PATCH', body: { role: b.dataset.role } }); loadUsers(); }
    catch (err) { alert(err.message); }
  });

  token ? start() : logout();
})();
