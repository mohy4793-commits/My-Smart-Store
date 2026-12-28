(() => {
  if (document.getElementById('wasita-shein-btn')) return;

  const btn = document.createElement('button');
  btn.id = 'wasita-shein-btn';
  btn.textContent = '🌸 إرسال السعر الأحمر لـ متجري الذكي';
  Object.assign(btn.style, {
    position: 'fixed',
    bottom: '24px',
    left: '24px',
    zIndex: '999999',
    background: 'linear-gradient(135deg, #e11d48, #be123c)',
    color: '#fff',
    border: 'none',
    borderRadius: '999px',
    padding: '12px 20px',
    fontFamily: 'Cairo, Tahoma, sans-serif',
    fontWeight: 'bold',
    fontSize: '14px',
    cursor: 'pointer',
    boxShadow: '0 8px 25px rgba(225,29,72,0.35)',
  });

  function extractFromPage() {
    const title =
      document.querySelector('h1.product-intro__head-name')?.textContent?.trim() ||
      document.querySelector('meta[property="og:title"]')?.getAttribute('content') ||
      document.title;

    const skuEl = document.querySelector('.product-intro__head-sku')?.textContent || '';
    const skuMatch = (skuEl + ' ' + document.body.innerText.slice(0, 4000)).match(/\b(s[a-z]\d{9,18})\b/i);
    const sku = skuMatch ? skuMatch[1] : '';

    const priceSelectors = [
      '.product-intro__head-mainprice .discount',
      '.product-intro__head-mainprice .from',
      '.from.original',
      '[class*="discount-price"]',
      '[class*="sale-price"]',
    ];
    let redPriceText = '';
    for (const sel of priceSelectors) {
      const el = document.querySelector(sel);
      if (el && /\d/.test(el.textContent || '')) {
        redPriceText = el.textContent.trim();
        break;
      }
    }
    const redPrice = parseFloat((redPriceText || '').replace(/[^\d.]/g, '')) || 0;
    const imageUrl = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
    const currency = /SAR|ر\.س/i.test(redPriceText || document.body.innerText.slice(0, 2000)) ? 'SAR' : 'USD';

    return { title, sku, url: location.href, imageUrl, redPrice, currency };
  }

  btn.addEventListener('click', async () => {
    const data = extractFromPage();
    if (!data.redPrice) {
      const manual = prompt('أدخلي السعر الأحمر الظاهر أمامك (بالريال السعودي أو الدولار):');
      if (!manual) return;
      data.redPrice = parseFloat(manual) || 0;
    }
    btn.textContent = '⏳ جاري الإرسال...';
    try {
      const res = await fetch('http://localhost:3456/api/shein/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (json.ok && json.pricing) {
        alert(
          `تم الحساب بنجاح!\nالسعر النهائي: ${json.pricing.unit_sell_sar} ر.س (${json.pricing.unit_sell_yer} ر.ي)\nتم نسخ الرد الجاهز للحافظة.`
        );
        if (json.suggestedReply && navigator.clipboard) {
          await navigator.clipboard.writeText(json.suggestedReply).catch(() => {});
        }
      }
    } catch {
      alert('تأكدي أن تطبيق متجري الذكي يعمل على http://localhost:3456');
    } finally {
      btn.textContent = '🌸 إرسال السعر الأحمر لـ متجري الذكي';
    }
  });

  document.body.appendChild(btn);
})();
