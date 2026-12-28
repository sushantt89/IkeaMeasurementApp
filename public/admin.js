'use strict';
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let me = null, people = [], appUrl = location.origin;

  /* ---------- helpers ---------- */
  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      method: opts.method || (opts.body ? 'POST' : 'GET'), credentials: 'include',
      headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const j = await res.json().catch(() => ({}));
    if (res.status === 401) { location.href = '/admin'; throw new Error('Signed out'); }
    if (!res.ok) {
      const d = Array.isArray(j.details) && j.details[0] ? j.details[0].message : '';
      throw new Error(d || j.error || `Something went wrong (${res.status})`);
    }
    return j;
  }
  let toastT;
  const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };
  const ask = (msg, yes) => new Promise((res) => {
    $('#modalMsg').textContent = msg; $('#modalYes').textContent = yes;
    $('#modalYes').className = 'btn primary' + (/delete|turn off/i.test(yes) ? ' danger-btn' : '');
    $('#modalYes').style.background = /delete|turn off/i.test(yes) ? 'var(--red)' : ''; $('#modalYes').style.borderColor = $('#modalYes').style.background;
    $('#modal').classList.add('on'); setTimeout(() => $('#modalNo').focus(), 0);
    const done = (v) => { $('#modal').classList.remove('on'); $('#modalYes').onclick = $('#modalNo').onclick = null; res(v); };
    $('#modalYes').onclick = () => done(true); $('#modalNo').onclick = () => done(false);
  });
  const ago = (d) => {
    if (!d) return 'Never';
    const s = (Date.now() - new Date(d).getTime()) / 1000;
    if (s < 90) return 'Just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 86400 * 7) return `${Math.round(s / 86400)} days ago`;
    return new Date(d).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const mb = (b) => (b / 1048576 < 0.1 ? '<0.1' : (b / 1048576).toFixed(1)) + ' MB';
  const initials = (p) => ((p.name || p.email).trim().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('') || '?').toUpperCase();
  const newPassword = () => {
    const words = 'tape level joist stud plumb chalk brick tile beam sill rafter lintel grout bevel datum'.split(' ');
    const n = new Uint32Array(3); crypto.getRandomValues(n);
    return `${words[n[0] % words.length]}-${words[n[1] % words.length]}-${100 + (n[2] % 900)}`;
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy didn’t work. Select the text and copy it yourself.'); } };

  /* ---------- load ---------- */
  async function load() {
    try {
      const [m, o, u] = await Promise.all([api('/auth/me'), api('/admin/overview'), api('/admin/users')]);
      me = m.user; people = u.items; if (o.appUrl) appUrl = o.appUrl;
      $('#uPeople').textContent = o.users;
      $('#uPeopleNote').textContent = o.users === o.active ? (o.users === 1 ? 'person' : 'people') : `people, ${o.users - o.active} turned off`;
      $('#uHouses').textContent = o.houses; $('#uRooms').textContent = o.rooms; $('#uPhotos').textContent = o.photos;
      $('#uPhotosNote').textContent = o.photos ? `photos, ${mb(o.photoBytes)}` : 'photos';
      render();
    } catch (e) {
      $('#rows').innerHTML = `<tr><td colspan="5" class="empty">${esc(e.message)}</td></tr>`;
    }
  }
  function render() {
    const q = $('#search').value.trim().toLowerCase();
    const list = people.filter((p) => !q || (p.name || '').toLowerCase().includes(q) || p.email.includes(q));
    $('#rows').innerHTML = list.length ? list.map((p) => `
      <tr class="${p.active ? '' : 'off'}">
        <td><div class="who"><span class="avatar" aria-hidden="true">${esc(initials(p))}</span><span style="min-width:0"><b>${esc(p.name || p.email)}${p.id === me.id ? '<span class="you">You</span>' : ''}</b><small>${esc(p.email)}</small></span></div></td>
        <td data-k="Access"><span class="pill ${p.role === 'admin' ? 'admin' : ''}">${p.role === 'admin' ? 'Admin' : 'Member'}</span> <span class="pill ${p.active ? 'on' : 'offp'}">${p.active ? 'Active' : 'Turned off'}</span></td>
        <td data-k="Measured" class="num">${p.houses} ${p.houses === 1 ? 'house' : 'houses'}, ${p.rooms} ${p.rooms === 1 ? 'room' : 'rooms'}, ${p.photos} ${p.photos === 1 ? 'photo' : 'photos'}</td>
        <td data-k="Last signed in" class="num">${esc(ago(p.lastLoginAt))}</td>
        <td class="act" style="text-align:right"><button class="btn sm" data-manage="${p.id}">Manage</button></td>
      </tr>`).join('') : `<tr><td colspan="5" class="empty">${q ? 'No one matches that search.' : 'No people yet. Add the first one.'}</td></tr>`;
  }

  /* ---------- drawer ---------- */
  const open = (title, html) => {
    $('#dTitle').textContent = title; $('#dBody').innerHTML = html;
    $('#scrim').classList.add('on'); $('#drawer').classList.add('on');
    setTimeout(() => { const f = $('#dBody').querySelector('input,select,button'); if (f) f.focus(); }, 60);
  };
  const close = () => { $('#scrim').classList.remove('on'); $('#drawer').classList.remove('on'); };
  $('#dClose').addEventListener('click', close);
  $('#scrim').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#drawer').classList.contains('on')) close(); });
  const fail = (msg) => { const e = $('#dBody').querySelector('.err'); if (e) { e.textContent = msg; e.classList.add('on'); } };

  function addForm() {
    open('Add person', `
      <div class="err" role="alert"></div>
      <form id="addForm" novalidate>
        <label>Name<input id="aName" autocomplete="off" maxlength="120" placeholder="e.g. Sam Taylor"></label>
        <label>Email<input id="aEmail" type="email" autocomplete="off" maxlength="200" required placeholder="sam@example.com"></label>
        <label>Access<select id="aRole"><option value="user">Member: measures their own houses</option><option value="admin">Admin: also manages people</option></select></label>
        <label>Password<span class="inline"><input id="aPass" type="text" autocomplete="new-password" maxlength="200" value="${esc(newPassword())}"><button type="button" class="btn" id="aGen">New</button></span></label>
        <p style="color:var(--graphite);font-size:13.5px;margin:-6px 0 16px">At least 8 characters. It’s temporary: they’ll be asked to choose their own the first time they sign in.</p>
        <div class="foot"><button type="button" class="btn" id="aCancel">Cancel</button><button type="submit" class="btn primary">Create account</button></div>
      </form>`);
    $('#aGen').onclick = () => { $('#aPass').value = newPassword(); };
    $('#aCancel').onclick = close;
    $('#addForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = { name: $('#aName').value.trim(), email: $('#aEmail').value.trim(), role: $('#aRole').value, password: $('#aPass').value };
      try {
        const { user } = await api('/admin/users', { body });
        const details = `Room Measure: ${appUrl}\nEmail: ${user.email}\nTemporary password: ${body.password}\nYou’ll choose your own password when you first sign in.`;
        open('Account created', `
          <div class="done"><p><b>${esc(user.name || user.email)}</b> can sign in now. Send them these details:</p><pre>${esc(details)}</pre>
          <button class="btn primary" id="cpy">Copy sign-in details</button></div>
          <div class="foot"><button class="btn" id="another">Add another person</button><button class="btn" id="fin">Done</button></div>`);
        $('#cpy').onclick = () => copy(details);
        $('#another').onclick = addForm; $('#fin').onclick = close;
        load();
      } catch (err) { fail(err.message); }
    };
  }

  function manage(id) {
    const p = people.find((x) => x.id === id); if (!p) return;
    const self = p.id === me.id;
    open(p.name || p.email, `
      <div class="err" role="alert"></div>
      <form id="editForm" novalidate>
        <label>Name<input id="eName" maxlength="120" value="${esc(p.name)}"></label>
        <label>Email<input id="eEmail" type="email" maxlength="200" value="${esc(p.email)}"></label>
        <label>Access<select id="eRole" ${self ? 'disabled' : ''}><option value="user" ${p.role === 'user' ? 'selected' : ''}>Member: measures their own houses</option><option value="admin" ${p.role === 'admin' ? 'selected' : ''}>Admin: also manages people</option></select></label>
        <div class="toggle"><span><b>Can sign in</b><small>${self ? 'You can’t turn off your own account.' : 'Turning this off signs them out everywhere. Their houses are kept.'}</small></span>
          <span class="switch"><input type="checkbox" id="eActive" ${p.active ? 'checked' : ''} ${self ? 'disabled' : ''} aria-label="Can sign in"><i></i></span></div>
        <div class="foot"><button type="submit" class="btn primary">Save changes</button></div>
      </form>
      <div class="block"><h4>Set a new password</h4><p>${self ? 'Your other devices stay signed in.' : 'They’ll be signed out everywhere, sign in with this temporary password, then choose their own.'}</p>
        <form id="pwForm" class="inline" novalidate><input id="ePass" type="text" autocomplete="new-password" maxlength="200" value="${esc(newPassword())}" aria-label="New password"><button class="btn" type="submit">Set password</button></form></div>
      ${self ? '' : `<div class="block"><h4>Sign out everywhere</h4><p>Ends their sessions on every phone and computer. Their password stays the same.</p><button class="btn" id="eOut">Sign out everywhere</button></div>
      <div class="block"><h4>Delete account</h4><p>Deletes ${esc(p.name || p.email)} with ${p.houses} ${p.houses === 1 ? 'house' : 'houses'}, ${p.rooms} ${p.rooms === 1 ? 'room' : 'rooms'} and ${p.photos} ${p.photos === 1 ? 'photo' : 'photos'}. This can’t be undone.</p><button class="btn danger" id="eDel">Delete account</button></div>`}
      <p style="color:var(--graphite);font-size:13px;margin-top:18px">Added ${esc(new Date(p.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }))}. Last signed in: ${esc(ago(p.lastLoginAt).toLowerCase())}. Photos use ${mb(p.photoBytes)}.</p>`);
    $('#editForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = { name: $('#eName').value.trim(), email: $('#eEmail').value.trim() };
      if (!self) { body.role = $('#eRole').value; body.active = $('#eActive').checked; }
      if (!self && p.active && body.active === false && !(await ask(`Turn off ${p.name || p.email}? They’ll be signed out everywhere and can’t sign in until you turn the account back on.`, 'Turn off'))) return;
      try { await api(`/admin/users/${id}`, { method: 'PATCH', body }); toast('Changes saved'); close(); load(); } catch (err) { fail(err.message); }
    };
    $('#pwForm').onsubmit = async (e) => {
      e.preventDefault();
      const password = $('#ePass').value;
      try {
        await api(`/admin/users/${id}/password`, { body: { password } });
        const details = `Room Measure: ${appUrl}\nEmail: ${p.email}\nTemporary password: ${password}\nYou’ll choose your own password when you sign in.`;
        open('Password set', `<div class="done"><p>Send ${esc(p.name || p.email)} the new password:</p><pre>${esc(details)}</pre><button class="btn primary" id="cpy">Copy sign-in details</button></div><div class="foot"><button class="btn" id="fin">Done</button></div>`);
        $('#cpy').onclick = () => copy(details); $('#fin').onclick = close;
      } catch (err) { fail(err.message); }
    };
    if (!self) {
      $('#eOut').onclick = async () => {
        if (!(await ask(`Sign ${p.name || p.email} out on every device?`, 'Sign out everywhere'))) return;
        try { await api(`/admin/users/${id}/signout`, { body: {} }); toast('Signed out everywhere'); } catch (err) { fail(err.message); }
      };
      $('#eDel').onclick = async () => {
        if (!(await ask(`Delete ${p.name || p.email} and everything they measured (${p.rooms} ${p.rooms === 1 ? 'room' : 'rooms'}, ${p.photos} ${p.photos === 1 ? 'photo' : 'photos'})? This can’t be undone.`, 'Delete account'))) return;
        try { await api(`/admin/users/${id}`, { method: 'DELETE' }); toast('Account deleted'); close(); load(); } catch (err) { fail(err.message); }
      };
    }
  }

  $('#addBtn').addEventListener('click', addForm);
  $('#search').addEventListener('input', render);
  $('#rows').addEventListener('click', (e) => { const b = e.target.closest('[data-manage]'); if (b) manage(b.dataset.manage); });
  load();
})();
