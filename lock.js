/* 앱 전체가 app.bin에 암호로 묶여 있고, 공유 링크의 열쇠로만 풀림. 열쇠는 이 기기에만 남김 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = /^[\w-]{22,64}$/;
  const keyFrom = (t) => { const k = (String(t).match(/#\/join\/([\w-]+)/) || [])[1] || ''; return KEY.test(k) ? k : ''; };
  const saved = (n) => { try { const k = JSON.parse(localStorage.getItem(n)); return KEY.test(k || '') ? k : ''; } catch { return ''; } };
  let file = null, started = false, busy = false;

  async function unlock(key) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), 'HKDF', false, ['deriveKey']);
    const aes = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: file.slice(0, 16), info: new TextEncoder().encode('trip-app') }, raw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let zip;
    try { zip = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: file.slice(16, 28) }, aes, file.slice(28)); } catch { return null; } // 열쇠가 다름
    return new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }
  function start(app, key) {
    started = true;
    try { localStorage.setItem('we_key', JSON.stringify(key)); } catch { /* 저장 불가 환경 */ }
    const css = document.createElement('style'), js = document.createElement('script');
    css.textContent = app.css; js.textContent = app.js;
    $('lock-style').replaceWith(css);
    document.body.innerHTML = app.html;
    document.body.append(js);
  }
  const say = (t) => { $('lock').hidden = false; $('lock-msg').textContent = t; };

  async function open(asked) {
    if (started || busy) return;
    busy = true;
    try {
      const keys = [...new Set([asked, saved('we_key'), saved('we_room')])].filter(Boolean);
      const tried = asked || location.hash.startsWith('#/join/');
      if (!keys.length) { say(tried ? '링크가 잘렸어요. 다시 받아 주세요.' : ''); return; }
      if (!window.DecompressionStream || !crypto.subtle) { say('이 브라우저에서는 열 수 없어요. 휴대폰을 업데이트하거나 다른 브라우저로 열어 주세요.'); return; }
      if (!file) {
        const r = await fetch('app.bin');
        if (!r.ok) throw new Error(r.status);
        file = await r.arrayBuffer();
      }
      for (const k of keys) {
        const app = await unlock(k);
        if (!app) continue;
        // 새로 받은 링크가 틀렸으면 앱이 그렇게 알리도록 열쇠를 뺀 주소로 둠
        if (asked && k !== asked) history.replaceState(null, '', '#/join/');
        start(app, k);
        return;
      }
      say('맞지 않는 링크예요. 다시 받아 주세요.');
    } catch { file = null; say('앱을 불러오지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.'); } finally { busy = false; }
  }
  $('lock-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const k = keyFrom(new FormData(e.target).get('link'));
    if (!k) { say('링크를 다시 확인해 주세요.'); return; }
    history.replaceState(null, '', `#/join/${k}`);
    open(k);
  });
  window.addEventListener('hashchange', () => { if (!started && keyFrom(location.hash)) open(keyFrom(location.hash)); });
  open(keyFrom(location.hash));
})();
