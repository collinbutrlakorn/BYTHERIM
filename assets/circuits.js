/* ============================================================
   AAU programs don't have logos of their own, so each one wears its
   circuit's (circuitlogos/): EYBL, 3SSB, UAA, PRO16, and the AAU
   shield for programs outside the shoe circuits. The high school
   leagues' logos (EYBLS, OTE, GRIND, NEPSAC) live there too.

   Circuits.logo('MoKan Elite') -> path for the current theme ('' if
   the name isn't an AAU program). Circuits.team(name) -> logo + name.
   ============================================================ */
(function (root) {
  'use strict';
  const FILES = { EYBL: 'eybl', '3SSB': '3ssb', UAA: 'uaa', PUMA: 'pro16', IND: 'aau', EYBLS: 'eybls', OTE: 'ote', GRIND: 'grind', NEPSAC: 'nepsac' };
  const LABELS = { EYBL: 'EYBL', '3SSB': '3SSB', UAA: 'UAA', PRO16: 'PUMA', PUMA: 'PUMA', INDEPENDENT: 'IND', IND: 'IND' };
  const here = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
  const BASE = here ? here.replace(/assets\/[^/]*$/, '') + 'circuitlogos/' : 'circuitlogos/';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Programs the summer sim placed that aren't on the program list.
  const placed = new Map();
  const theme = () => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');

  function register(programs) { (programs || []).forEach(p => { if (p && p.name && FILES[p.circuit]) placed.set(p.name, p.circuit); }); }
  // The circuit of a program name, with or without "(EYBL)" after it.
  function keyOf(name) {
    const full = String(name || '').trim();
    const m = /^(.*?)\s*\(([^()]+)\)$/.exec(full);
    if (m && LABELS[m[2].toUpperCase()]) return LABELS[m[2].toUpperCase()];
    return placed.get(full) || (root.RecruitGen && root.RecruitGen.aauCircuit ? root.RecruitGen.aauCircuit(full) : '');
  }
  function src(key) {
    if (!FILES[key]) return '';
    return key === 'IND' ? `${BASE}aau.png` : `${BASE}${FILES[key]}-on-${theme()}.png`;
  }
  const logo = name => src(keyOf(name));
  function img(name) { const s = logo(name); return s ? `<img class="circ" src="${s}" alt="" loading="lazy" decoding="async">` : ''; }
  function team(name) { const i = img(name); return i ? `<span class="circ-team">${i}${esc(name)}</span>` : esc(name); }

  const api = { register, keyOf, src, logo, img, team, BASE };
  root.Circuits = api;

  if (typeof document !== 'undefined') {
    if (!document.getElementById('circStyles')) {
      const st = document.createElement('style');
      st.id = 'circStyles';
      st.textContent = '.circ{display:inline-block;width:1.75em;height:1.75em;object-fit:contain;vertical-align:-0.5em;margin-right:0.35em;flex:none}';
      (document.head || document.documentElement).appendChild(st);
    }
    // Logos already on the page follow the light/dark switch.
    if (typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => {
        document.querySelectorAll('img[src*="circuitlogos/"], img[src*="hslogos/"]').forEach(el => {
          const now = el.getAttribute('src').replace(/-on-(light|dark)\.png/, `-on-${theme()}.png`);
          if (now !== el.getAttribute('src')) el.setAttribute('src', now);
        });
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
