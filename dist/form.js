function marketplaceForm() {
  const markets = {
    'm.bunjang.co.kr': { name: '번개장터', path: '/products/new', key: 'bunjang' },
    'web.joongna.com': { name: '중고나라', path: '/product/form', key: 'joongna' },
    'fruitsfamily.com': { name: '후루츠', path: '/upload', key: 'fruits' },
    'www.fruitsfamily.com': { name: '후루츠', path: '/upload', key: 'fruits' },
  };
  const market = markets[location.hostname];
  if (!market || location.pathname.replace(/\/$/, '') !== market.path ||
      (market.key === 'joongna' && new URLSearchParams(location.search).get('type') !== 'regist')) {
    alert('로그인한 뒤 번개장터·중고나라·후루츠의 새 상품 등록 화면에서 실행해 주세요.');
    return;
  }
  const panelId = 'market-listing-desk-form';
  const previous = document.getElementById(panelId);
  if (previous) { previous.cleanup ? previous.cleanup() : previous.remove(); return; }
  const host = document.createElement('aside');
  host.id = panelId;
  host.style.cssText = 'position:fixed;bottom:12px;right:12px;width:min(390px,calc(100vw - 24px));z-index:2147483647';
  const ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = `<style>
    :host{color-scheme:dark;color:#f5f5f5;font:15px system-ui;line-height:1.55;
      --surface:#141414;--raised:#202020;--control:#101010;--border:#393939;
      --control-border:#6b6b6b;--text:#f5f5f5;--muted:#b7b7b7;--primary:#f5f5f5;--on-primary:#111}
    section{background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:14px;box-shadow:0 6px 32px #0008;padding:16px;max-height:calc(100dvh - 24px);overflow-y:auto;box-sizing:border-box}
    header{display:flex;align-items:center;justify-content:space-between;gap:12px}
    p{line-height:1.5;margin:8px 0;color:var(--muted)}
    textarea,select,button{font:inherit}
    textarea,select{box-sizing:border-box;min-width:0;max-width:100%;background:var(--control);color:var(--text);border:1px solid var(--control-border);border-radius:6px;padding:8px;font-size:16px}
    textarea{width:100%;min-height:65px;resize:vertical}
    textarea::placeholder{color:var(--muted);opacity:1}
    option{background:var(--control);color:var(--text)}
    button{cursor:pointer;background:var(--primary);color:var(--on-primary);border:1px solid var(--primary);border-radius:6px;padding:7px 10px;margin:4px 0;min-height:44px}
    header button{background:var(--raised);color:var(--text);border-color:var(--control-border);flex-shrink:0}
    button:disabled{cursor:wait;opacity:.6}
    button:focus-visible,textarea:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid var(--text);outline-offset:3px}
    details{margin-top:8px}
    summary{cursor:pointer;font-weight:650}
    label{display:grid;grid-template-columns:4em minmax(0,1fr);align-items:center;margin:5px 0}
    [hidden]{display:none}
    .popup-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0}
    .popup-tools label{display:flex;gap:8px;align-items:center}
    input[type=range]{width:120px;accent-color:var(--text)}
    #restore{background:var(--raised);color:var(--text);border-color:var(--control-border);border-radius:99px;padding:12px 16px}
  </style><button id="restore" hidden>자동 입력 열기</button><section><header><strong>마켓 등록 도구 · 자동 입력 v2</strong><button id="close" aria-label="닫기">닫기</button></header>
  <div class="popup-tools"><button id="collapse" type="button">접기</button><label>크기 <input id="popup-scale" aria-label="팝업 크기" type="range" min="60" max="150" step="10" value="100"><output id="scale-value">100%</output></label></div>
  <p>복사한 상품 코드를 아래에 붙여넣어 주세요.</p>
  <textarea id="payload" aria-label="상품 코드" spellcheck="false"></textarea>
  <button id="apply">판매 양식에 입력</button>
  <details><summary>입력 칸 맞추기</summary><div id="mapping"></div></details>
  <p id="result" role="status"></p></section>`;
  document.body.append(host);
  const section = ui.querySelector('section');
  const scaleInput = ui.getElementById('popup-scale');
  let desiredScale = 100;
  try { const stored = Number(localStorage.getItem('market-popup-scale')); if(stored>=60 && stored<=150) desiredScale=stored; } catch {}
  let collapsed = false;
  function resizePopup() {
    const scale = Math.min(desiredScale/100, (window.innerWidth-24)/390);
    host.style.width = collapsed ? 'auto' : `${390*scale}px`;
    section.style.width = '390px'; section.style.zoom = String(scale);
    section.style.maxHeight = `${(window.innerHeight-24)/scale}px`;
    scaleInput.value=String(desiredScale); ui.getElementById('scale-value').textContent=`${Math.round(scale*100)}%`;
  }
  scaleInput.oninput=()=>{ desiredScale=Number(scaleInput.value);resizePopup();try{localStorage.setItem('market-popup-scale',String(desiredScale));}catch{} };
  ui.getElementById('collapse').onclick=()=>{collapsed=true;section.hidden=true;ui.getElementById('restore').hidden=false;resizePopup();};
  ui.getElementById('restore').onclick=()=>{collapsed=false;section.hidden=false;ui.getElementById('restore').hidden=true;resizePopup();};
  resizePopup();
  window.addEventListener('resize',resizePopup);
  const removePanel=()=>{window.removeEventListener('resize',resizePopup);host.remove();};
  host.cleanup=removePanel;

  const fields = [
    ['title', '제목', /상품\s*(?:의\s*)?(명|이름|제목)|판매할\s*상품|어떤\s*상품|제목|타이틀|^(?:name|title)$|product[_-]?(?:name|title)|item[_-]?(?:name|title)|goods[_-]?name/i],
    ['price', '가격', /판매\s*(?:가|금액)|가격|금액|price|amount/i],
    ['description', '설명', /상품\s*(설명|소개)|상세\s*(설명|내용)|자세히|설명|^description$|^content$|productdescription/i],
  ];
  function metadata(input) {
    const labelledBy = (input.getAttribute('aria-labelledby') || '').split(/\s+/)
      .map(id => document.getElementById(id)?.textContent?.trim());
    return [input.placeholder, input.getAttribute('aria-label'), input.name, input.id,
      input.getAttribute('data-testid'), ...labelledBy,
      ...Array.from(input.labels || [], label => label.textContent.trim()).filter(text => text.length < 100)]
      .filter(Boolean);
  }
  function nearbyLabels(input) {
    const labels = [];
    // Many marketplace forms use a sibling heading instead of a linked <label>.
    for (let parent = input.parentElement, depth = 0; parent && depth < 3; parent = parent.parentElement, depth++) {
      for (const child of parent.children) {
        if (child === input || child.contains(input) || child.querySelector('input, textarea, [contenteditable="true"]')) continue;
        const text = child.textContent.trim();
        if (text && text.length < 45) labels.push(text);
      }
      if (parent.querySelectorAll('input, textarea, [contenteditable="true"]').length > 1) break;
    }
    return labels;
  }
  function candidates() {
    return [...document.querySelectorAll('input, textarea, [contenteditable="true"]')].filter(input => {
      if (!input.getClientRects().length || input.disabled || input.readOnly) return false;
      if (input.tagName !== 'INPUT') return true;
      const identity = [input.placeholder, input.name, input.id, input.getAttribute('aria-label')].filter(Boolean).join(' ');
      return ['text', 'number', 'tel', ''].includes(input.type) &&
        !/검색|search|휴대폰|전화번호|인증번호|password|email/i.test(identity);
    });
  }
  function fieldScore(input, key, match) {
    const own = metadata(input);
    const near = nearbyLabels(input);
    let score = own.some(text => match.test(text)) ? 100 : near.some(text => match.test(text)) ? 55 : 0;
    const identifiers = [input.name, input.id].filter(Boolean);
    const exact = { title: /^(?:name|title|(?:product|item|goods)[_-]?(?:name|title))$/i,
      price: /^(?:(?:product|item|goods|sale)[_-]?)?(?:price|amount)$/i,
      description: /^(?:description|content|(?:product|item|goods)[_-]?(?:description|content))$/i };
    if (identifiers.some(text => exact[key].test(text))) score += 100;
    const numeric = input.type === 'number' || /^(?:numeric|decimal)$/.test(input.inputMode || '');
    const multiline = input.tagName === 'TEXTAREA' || input.isContentEditable;
    if (key === 'price' && numeric) score += 35;
    if (key === 'title' && (numeric || input.isContentEditable)) return 0;
    if (key === 'description' && multiline && score) score += 15;
    if (key === 'price' && multiline) return 0;
    // A description's hint can mention a product name or price too.
    if (key !== 'description' && own.some(text => /설명|description|content/i.test(text))) return 0;
    return score;
  }
  function automaticTarget(inputs, key, match) {
    const ranked = inputs.map(input => ({ input, score: fieldScore(input, key, match) }))
      .filter(item => item.score > 0).sort((a, b) => b.score - a.score);
    return ranked.length && (ranked.length === 1 || ranked[0].score > ranked[1].score) ? ranked[0].input : null;
  }
  function renderMappings(previous) {
    const inputs = candidates();
    const selects = new Map();
    const mapping = ui.getElementById('mapping');
    mapping.replaceChildren();
    for (const [key, label, match] of fields) {
      const row = document.createElement('label');
      row.append(label);
      const select = document.createElement('select');
      select.add(new Option('자동 찾기', 'auto'));
      const selected = previous?.selects.get(key)?.select;
      const previousInput = selected?.value !== 'auto' ? previous?.inputs[Number(selected?.value)] : null;
      inputs.forEach((input, index) => select.add(new Option(
        metadata(input).join(' · ').slice(0, 95) || `입력 칸 ${index + 1} (${input.tagName.toLowerCase()})`,
        String(index))));
      select.value = previousInput && inputs.includes(previousInput) ? String(inputs.indexOf(previousInput)) : 'auto';
      select.addEventListener('change', () => {
        const input = inputs[Number(select.value)];
        if (select.value !== 'auto' && input?.isConnected) input.scrollIntoView({ block: 'center' });
      });
      row.append(select);
      mapping.append(row);
      selects.set(key, { select, match });
    }
    return { inputs, selects };
  }
  let mapping = renderMappings();
  ui.querySelector('details').addEventListener('toggle', event => {
    if (event.target.open) mapping = renderMappings(mapping);
  });
  ui.getElementById('close').onclick = removePanel;
  ui.getElementById('apply').onclick = async () => {
    const result = ui.getElementById('result');
    const payload = ui.getElementById('payload');
    let data;
    try { data = JSON.parse(payload.value); } catch { result.textContent = '상품 코드 전체를 다시 붙여넣어 주세요.'; return; }
    if (data?.version !== 1 || !data.title || !data.description) {
      result.textContent = '도구에서 생성한 상품 코드를 사용해 주세요.';
      return;
    }
    const price = data.prices?.[market.key];
    if (!Number.isSafeInteger(price) || price < 1) { result.textContent = '가격이 올바르지 않아요.'; return; }
    const inputs = candidates();
    const chosen = fields.map(([key, label]) => {
      const { select, match } = mapping.selects.get(key);
      const automatic = automaticTarget(inputs, key, match);
      const manual = mapping.inputs[Number(select.value)];
      const target = select.value !== 'auto' ? (inputs.includes(manual) ? manual : null)
        : automatic;
      return { key, label, target };
    });
    const values = { title: data.title, description: data.description, price: String(price) };
    const failed = [];
    const written = [];
    const button = ui.getElementById('apply');
    button.disabled = true;
    result.textContent = '제목·가격·설명을 입력하고 확인하는 중…';
    for (const { key, label, target } of chosen) {
      if (!target || chosen.filter(field => field.target === target).length > 1) { failed.push(label); continue; }
      const value = values[key];
      if (target.maxLength > 0 && value.length > target.maxLength) { failed.push(label); continue; }
      try {
        target.focus();
        if (target.isContentEditable) target.textContent = value;
        else {
          const prototype = target.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          Object.getOwnPropertyDescriptor(prototype, 'value').set.call(target, value);
        }
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
        target.blur();
        written.push({ key, label, target });
      } catch { failed.push(label); }
    }
    // Controlled inputs may clear a value on the next render. Check after that render.
    await new Promise(resolve => setTimeout(resolve, 250));
    const applied = [];
    for (const { key, label, target } of written) {
      const actual = target.isContentEditable ? target.textContent : target.value;
      const matches = key === 'price' ? Number(String(actual).replace(/[,\s원₩]/g, '')) === price
        : String(actual).replace(/\r\n/g, '\n') === String(values[key]).replace(/\r\n/g, '\n');
      if (!target.isConnected || !matches) failed.push(label);
      else applied.push(label);
    }
    button.disabled = false;
    const messages = [];
    if (failed.length) {
      if (applied.length) messages.push(`입력 확인 · ${applied.join(', ')}.`);
      messages.push(`입력 안 됨 · ${failed.join(', ')}. 아래 ‘입력 칸 맞추기’에서 해당 칸을 골라 다시 눌러 주세요.`);
      ui.querySelector('details').open = true;
    }
    else messages.push(`${market.name} 양식에 제목·가격·설명을 입력했어요.`);
    messages.push('사진과 카테고리 등 필수 항목을 확인한 뒤 사이트에서 등록해 주세요.');
    result.textContent = messages.join(' ');
  };
}
