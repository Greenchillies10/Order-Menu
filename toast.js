// Shows whatever is written to #msg as a toast that closes itself: 4s for normal messages, 8s for errors and warnings.
(() => {
  const source = document.getElementById('msg');
  const NORMAL = /^(Published|Exported|Import finished|Test sent|Sending|Choose your printer|Online order settings saved|Records are saved)|paid by (Cash|UPI)\.$/;
  const style = document.createElement('style');
  style.textContent = `#msg{position:absolute!important;width:1px;height:1px;min-height:0!important;overflow:hidden;clip-path:inset(50%)}
#toast{position:fixed;left:10px;right:10px;bottom:calc(90px + env(safe-area-inset-bottom,0px));max-width:560px;margin:auto;z-index:30;display:flex;align-items:center;gap:8px;background:var(--card);color:var(--ink);border:2px solid var(--leaf);border-radius:10px;padding:6px 6px 6px 12px;box-shadow:0 4px 18px #0004;font-weight:600;transition:opacity .3s,transform .3s}
#toast.bad{border-color:var(--red);color:var(--red)}#toast.away{opacity:0;transform:translateY(8px);pointer-events:none;visibility:hidden;transition:opacity .3s,transform .3s,visibility 0s .3s}
#toast span{flex:1;min-width:0;overflow-wrap:anywhere}#toast button{width:44px;min-height:44px;padding:0;margin:0;flex:none;border:0;background:none;color:inherit;font-size:1.4rem}`;
  const toast = document.createElement('div');
  toast.id = 'toast'; toast.className = 'away';
  toast.innerHTML = '<span></span><button type="button" aria-label="Close message">×</button>';
  document.head.append(style); document.body.append(toast);
  let timer;
  const hide = () => { clearTimeout(timer); toast.classList.add('away') };
  const show = () => {
    const text = source.textContent.trim();
    if (!text || text === 'Loading…') return hide();
    const bad = !NORMAL.test(text);
    clearTimeout(timer);
    toast.firstChild.textContent = text;
    toast.className = bad ? 'bad' : '';
    timer = setTimeout(hide, bad ? 8000 : 4000);
  };
  toast.lastChild.onclick = hide;
  new MutationObserver(show).observe(source, { childList: true });
  show();
})();
