// Password screen. Guests type the password from their invitation; it picks which events they see
// (see `passwords` in event-data.js). The page's own script (data-then) only loads once they're in.
// Passwords are case-sensitive. The device remembers the password, so guests type it once. Change passwords with tools/set-passwords.py.
(() => {
  const W = window.WEDDING;
  const me = document.currentScript;
  const then = me.dataset.then;
  const KEY = 'pa-invite';
  const store = {
    get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* private mode: works for this visit */ } },
    clear() { try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch (e) { /* nothing stored */ } },
  };

  // "Use a different password" links anywhere on the page
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-signout]')) return;
    e.preventDefault();
    store.clear();
    location.replace(location.pathname);
  });

  function run(code) {
    if (code) history.replaceState(null, '', location.pathname + location.search + '#' + code);
    const s = document.createElement('script');
    s.src = then;
    document.body.appendChild(s);
  }

  // Quiet reset for the couple: open any page with ?reset on the end to see the password screen again
  if (new URLSearchParams(location.search).has('reset')) { store.clear(); history.replaceState(null, '', location.pathname); }

  if (!W.passwords) { run(''); return; }          // no passwords set: open to everyone
  const saved = store.get();
  if (saved && W.invites[saved]) { run(saved); return; }

  const root = document.documentElement;
  root.classList.add('gated');
  const gate = document.createElement('div');
  gate.className = 'gate';
  gate.innerHTML = `
    <div class="gate-card">
      <img class="gate-floral" src="art/floral-roses.webp" width="400" height="110" alt="">
      <p class="label">The wedding of</p>
      <h1 class="gate-names">${W.couple.first} <span class="amp">&amp;</span> ${W.couple.second}</h1>
      <p class="gate-date">August 2027</p>
      <form class="gate-form" novalidate>
        <label for="gate-pw">Please enter the password from your invitation</label>
        <div class="pw-wrap">
          <input id="gate-pw" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required>
          <button class="pw-toggle" type="button" aria-label="Show password" aria-pressed="false" aria-controls="gate-pw">
            <svg class="eye-open" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.2"/></svg>
            <svg class="eye-shut" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.2"/><path d="M3 3l18 18"/></svg>
          </button>
        </div>
        <button class="btn btn-primary" type="submit">Enter</button>
        <p class="error" id="gate-error" role="alert" hidden></p>
      </form>
    </div>`;
  document.body.appendChild(gate);
  const input = gate.querySelector('#gate-pw');
  const error = gate.querySelector('#gate-error');
  setTimeout(() => input.focus(), 50);

  // eye button: show or hide what's typed (passwords are case-sensitive, so it helps to check)
  const toggle = gate.querySelector('.pw-toggle');
  toggle.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    input.focus();
  });

  async function digest(text) {
    const bytes = new TextEncoder().encode('palak-achal:' + text.trim()); // capitals must match
    const buf = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  gate.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    error.hidden = true;
    if (!input.value.trim()) { error.textContent = 'Please enter your password.'; error.hidden = false; return; }
    let code;
    try { code = W.passwords[await digest(input.value)]; } catch (err) { code = null; }
    if (!code || !W.invites[code]) {
      error.textContent = 'That password doesn’t match. Please check your invitation and try again.';
      error.hidden = false;
      input.select();
      return;
    }
    store.set(code);
    gate.classList.add('leaving');
    root.classList.remove('gated');
    setTimeout(() => gate.remove(), 700);
    run(code);
  });
})();
