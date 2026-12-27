// Reads the optional Google Maps link pasted for home delivery.
export const isPoint = v => /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(v || '');

// Returns "lat,lng", or the link itself when a Google Maps link carries no coordinates, or ''.
export function readMapLink(text) {
  // A link pasted without https:// (or with http://) is completed, so it stays clickable in WhatsApp.
  const found = String(text).match(/https?:\/\/\S+/i)?.[0] || String(text).match(/(?:^|\s)((?:(?:www|maps)\.)?(?:google\.(?:com|co\.in)|maps\.app\.goo\.gl|goo\.gl)\/\S*)/i)?.[1];
  const raw = found && 'https://' + found.replace(/^https?:\/\//i, '');
  let u; try { u = new URL(raw) } catch { return '' }
  const h = u.hostname.replace(/^www\./, '');
  const short = h === 'maps.app.goo.gl' ? u.pathname.length > 8 : h === 'goo.gl' && /^\/maps\/.{6,}/.test(u.pathname);
  const full = /^maps\.google\.(com|co\.in)$/.test(h) || (/^google\.(com|co\.in)$/.test(h) && /^\/maps(\/|$)/.test(u.pathname));
  if (!short && !full) return '';
  let s = u.href; try { s = decodeURIComponent(s) } catch {}
  const n = '(-?\\d{1,3}\\.\\d+)', pair = n + ',[+ ]*' + n;
  // !3d!4d is the place's own pin; @ is only the middle of the screen, so it comes last.
  for (const p of ['!3d' + n + '!4d' + n, '[?&](?:q|query|ll|destination)=(?:loc:)?' + pair, '/(?:search|place|dir)/' + pair, '@' + pair]) {
    const m = s.match(new RegExp(p));
    if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) return `${(+m[1]).toFixed(6)},${(+m[2]).toFixed(6)}`;
  }
  return u.href.length <= 120 ? u.href : '';
}
