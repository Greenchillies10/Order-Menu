function isFakeIndianMobile(p) {
  if (!/^[6-9][0-9]{9}$/.test(p)) return true;
  if (/^(\d)\1{9}$/.test(p)) return true;
  if (/^(\d\d)\1{4}$/.test(p)) return true;
  const counts = {};
  for (const d of p) counts[d] = (counts[d] || 0) + 1;
  if (Math.max(...Object.values(counts)) >= 8) return true;
  const seq = '01234567890123456789', rev = '98765432109876543210';
  for (let i = 0; i <= 4; i++) {
    const sub = p.slice(i, i + 6);
    if (seq.includes(sub) || rev.includes(sub)) return true;
  }
  return ['9999900000', '9876500000', '9123456789'].includes(p);
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn || !/place order/i.test(btn.textContent || '')) return;
  const input = document.querySelector('input[type="tel"], input[placeholder*="phone" i], input[placeholder*="mobile" i]');
  if (!input) return;
  const digits = input.value.replace(/\D/g, '');
  if (digits.length === 10 && isFakeIndianMobile(digits)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    input.setCustomValidity('Please enter a valid 10-digit Indian mobile number');
    input.reportValidity();
  } else {
    input.setCustomValidity('');
  }
}, true);
