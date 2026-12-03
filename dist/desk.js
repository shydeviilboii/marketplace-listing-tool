const markets = {
  bunjang: { name: '번개장터', origin: 'https://m.bunjang.co.kr', create: '/products/new', product: /^\/products\/\d+\/?$/ },
  joongna: { name: '중고나라', origin: 'https://web.joongna.com', create: '/product/form?type=regist', product: /^\/product\/\d+\/?$/ },
};
const appMarkets = {
  fruits: {
    name: '후루츠', origin: 'https://fruitsfamily.com',
    product: /^\/product\/[a-z0-9]+(?:\/[^/]+)?\/?$/i,
    guide: 'https://intercom.help/fruits-family-co/ko/articles/10574948',
  },
  daangn: {
    name: '당근', origin: 'https://www.daangn.com',
    product: /^\/(?:kr\/buy-sell\/[^/]+|articles\/\d+)\/?$/,
    guide: 'https://www.daangn.com/wv/faqs/28',
  },
};
const $ = id => document.getElementById(id);
function validLink(value, market) {
  try {
    const link = new URL(value);
    return link.origin === market.origin && market.product.test(link.pathname) ? link.origin + link.pathname : null;
  } catch { return null; }
}
async function copyText(text, status) {
  const fallback = $('copy-fallback');
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = '복사했어요.';
  } catch {
    const field = fallback.querySelector('textarea');
    field.value = text;
    fallback.showModal();
    field.select();
    status.textContent = '열린 창에서 텍스트를 복사해 주세요.';
  }
}
function action(tag, text, kind = 'soft') {
  const el = document.createElement(tag);
  el.className = kind;
  el.textContent = text;
  if (tag === 'button') el.type = 'button';
  return el;
}
function render(rows, name) {
  const result = normalizeRows(rows);
  $('message').textContent = result.total
    ? `${name} · ${result.total}개 중 ${result.products.length}개 가져왔어요.`
    : '열 제목 아래에 상품을 입력해 주세요.';
  $('errors').replaceChildren(...result.errors.map(error => {
    const li = document.createElement('li');
    li.textContent = error;
    return li;
  }));
  $('errors').hidden = !result.errors.length;
  addManagedProducts(result.products);
}
function renderProduct(product) {
  const article = document.createElement('article');
  article.className = 'item';
  const title = document.createElement('h3');
  title.textContent = product.title;
  const prices = document.createElement('p');
  const priceLabels = Object.entries(markets).map(([key, market]) => `${market.name} ${won.format(product.prices[key])}원`);
  for (const [key, market] of Object.entries(appMarkets)) {
    const amount = product.prices[key];
    priceLabels.push(amount ? `${market.name} ${won.format(amount)}원` : `${market.name} 가격 미입력`);
  }
  prices.textContent = priceLabels.join(' · ');
  const controls = document.createElement('div');
  controls.className = 'actions';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const previews = [];
  const sharedPrice = product.prices.bunjang === product.prices.joongna;
  for (const [key, market] of Object.entries(markets)) {
    const variant = sharedPrice ? '' : market.name + ' ';
    if (!sharedPrice || key === 'bunjang') {
      const description = formatListing(product, product.prices[key]);
      const preview = document.createElement('details');
      const label = document.createElement('summary');
      label.textContent = variant + '판매글 미리보기';
      const content = document.createElement('p');
      content.textContent = description;
      const plain = action('button', variant + '설명 복사');
      plain.onclick = () => copyText(description, status);
      preview.append(label, content, plain);
      previews.push(preview);
      const copy = action('button', variant + '상품 코드 복사', 'primary');
      // Keep version 1 codes compatible with Safari bookmarks already installed.
      const payload = JSON.stringify({ version: 1, title: product.title, description, prices: product.prices });
      copy.onclick = () => copyText(payload, status);
      controls.append(copy);
    }
    const existing = validLink(product.links[key], market);
    const link = action('a', `${market.name} ${existing ? '등록글' : '판매 양식'}`);
    link.href = existing ?? market.origin + market.create;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    controls.append(link);
  }
  const appPreviews = Object.entries(appMarkets).map(([key, market]) => renderAppPreview(product, key, market, status));
  article.append(title, prices, managementControls(product), ...previews, controls, ...appPreviews, status);
  return article;
}

function renderAppPreview(product, key, market, status) {
  const preview = document.createElement('details');
  const label = document.createElement('summary');
  label.textContent = key === 'fruits' ? '후루츠 등록용' : `${market.name} 앱 등록용`;
  const amount = product.prices[key];
  const description = formatListing(product, amount);
  const content = document.createElement('p');
  content.textContent = description;
  const actions = document.createElement('div');
  actions.className = 'actions';
  const copyTitle = action('button', '제목 복사');
  copyTitle.onclick = () => copyText(product.title, status);
  const copyDescription = action('button', '설명 복사');
  copyDescription.onclick = () => copyText(description, status);
  actions.append(copyTitle, copyDescription);
  if (amount) {
    const copyPrice = action('button', '가격 복사');
    copyPrice.onclick = () => copyText(String(amount), status);
    actions.append(copyPrice);
    if (key === 'fruits') {
      const code = action('button', '후루츠 상품 코드 복사', 'primary');
      const payload = JSON.stringify({ version: 1, title: product.title, description, prices: product.prices });
      code.onclick = () => copyText(payload, status);
      const upload = action('a', '후루츠 판매 양식');
      upload.href = market.origin + '/upload';
      upload.target = '_blank';
      upload.rel = 'noopener noreferrer';
      actions.append(code, upload);
    }
  }
  const listing = validLink(product.links[key], market);
  const link = action('a', `${market.name} ${listing ? '등록글' : '등록 안내'}`);
  link.href = listing ?? market.guide;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  actions.append(link);
  preview.append(label, content, actions);
  return preview;
}

let importVersion = 0;
async function loadRows(load, name) {
  const version = ++importVersion;
  $('message').textContent = '불러오는 중…';
  try {
    const rows = await load();
    if (version === importVersion) render(rows, name);
  } catch (error) {
    if (version === importVersion) $('message').textContent = `가져오지 못했어요. ${error.message}`;
  }
}
$('upload').onchange = event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  loadRows(async () => {
    if (file.size > 15_000_000) throw Error('파일 크기는 15MB 이하여야 해요.');
    return /\.xlsx$/i.test(file.name) ? readWorkbook(await file.arrayBuffer()) : parseDelimited(await file.text());
  }, file.name);
};
$('parse').onclick = () => loadRows(() => parseDelimited($('paste').value), '붙여넣은 시트');
$('sample').onclick = () => loadRows(() => [
  sheetHeaders, ['예시-01', '빈티지 블랙 워크 재킷', '85000', '예시 브랜드 / 워크 재킷', 'L', '소매 끝에 사용감', '예시 사진에서 상태를 확인해 주세요.', '', '82000', '', '', '블랙', '택배 거래', '89000']
], '예시 상품');
$('direct-form').onsubmit = event => {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  const originalDescription = $('original-mode').checked ? fields.get('설명 원문') : null;
  if (originalDescription !== null) fields.set('특이사항', originalDescription);
  const row = sheetHeaders.map(header => fields.get(header) ?? '');
  const { products, errors } = normalizeRows([sheetHeaders, row]);
  const product = products[0];
  const result = $('direct-product');
  const message = $('direct-message');
  if (!product) {
    result.replaceChildren();
    message.textContent = errors[0]?.replace(/^2행 · /, '') || '상품 정보를 입력해 주세요.';
    return;
  }
  if (originalDescription !== null) product.originalDescription = originalDescription;
  addManagedProducts([product]);
  const card = renderProduct(product);
  card.querySelector('details').open = true;
  result.replaceChildren(card);
  message.textContent = '판매글을 만들었어요.';
};
$('copy-script').onclick = () => copyText('javascript:' + encodeURIComponent(`(${marketplaceForm.toString()})();void 0`), $('setup-status'));
document.querySelector('.top a[href="#setup"]').onclick = () => { $('setup').open = true; };

function updateDescriptionMode() {
  const original = $('original-mode').checked;
  $('original-description-field').hidden = !original;
  for (const field of document.querySelectorAll('#direct-form .template-field')) field.hidden = original;
}
$('original-mode').addEventListener('change', updateDescriptionMode);
updateDescriptionMode();


const inventoryKey = 'market-desk-inventory-v1';
const platformNames = {bunjang:'번개장터',joongna:'중고나라',fruits:'후루츠',daangn:'당근'};
const saleStates = {unlisted:'미등록',selling:'판매 중',reserved:'예약',sold:'판매 완료',removed:'내림 완료'};
let inventory = [];
let selectedProducts = new Set();
let priceUndo = null;
try {
  const saved = JSON.parse(localStorage.getItem(inventoryKey) || '[]');
  if (Array.isArray(saved)) inventory = saved.filter(p => p && p.uid && p.title && p.prices && p.links);
} catch { $('message').textContent = '저장된 목록을 읽지 못했어요. 새로 추가하는 상품은 계속 사용할 수 있어요.'; }
function saveInventory() {
  try { localStorage.setItem(inventoryKey, JSON.stringify(inventory)); return true; }
  catch { $('message').textContent = '저장 공간이 부족하거나 저장이 차단됐어요. 현재 변경은 이 화면에서만 유지돼요.'; return false; }
}
function addManagedProducts(products) {
  for (const product of products) {
    const previous = product.id && inventory.find(p => p.id === product.id);
    if (previous) { Object.assign(previous, product); product.uid = previous.uid; }
    else { product.uid = crypto.randomUUID(); product.saleStates = {}; inventory.push(product); }
  }
  priceUndo = null;
  saveInventory(); renderInventory();
}
function renderInventory() {
  $('count').textContent = `${inventory.length}개`;
  $('empty').hidden = !!inventory.length;
  $('products').replaceChildren(...inventory.map(renderProduct));
  $('selection-count').textContent = `${selectedProducts.size}개 선택`;
  $('undo-discount').disabled = !priceUndo;
}
function managementControls(product) {
  const box = document.createElement('div'); box.className = 'sale-management';
  const managed = inventory.find(p => p.uid === product.uid) || product;
  const selection = document.createElement('label');
  const check = document.createElement('input'); check.type = 'checkbox'; check.checked = selectedProducts.has(product.uid);
  check.onchange = () => { check.checked ? selectedProducts.add(product.uid) : selectedProducts.delete(product.uid); $('selection-count').textContent = `${selectedProducts.size}개 선택`; };
  selection.append(check, document.createTextNode('가격 인하 선택')); box.append(selection);
  const grid = document.createElement('div'); grid.className = 'sale-grid';
  for (const [key,name] of Object.entries(platformNames)) {
    const label = document.createElement('label'); label.append(document.createTextNode(name));
    const select = document.createElement('select'); select.setAttribute('aria-label', `${product.title} ${name} 판매 상태`);
    for (const [value,text] of Object.entries(saleStates)) select.add(new Option(text,value));
    select.value = managed.saleStates?.[key] || (managed.links[key] ? 'selling' : 'unlisted');
    select.onchange = () => { managed.saleStates = {...managed.saleStates,[key]:select.value}; saveInventory(); renderInventory(); };
    label.append(select); grid.append(label);
  }
  box.append(grid);
  const states = Object.keys(platformNames).map(key => [key, managed.saleStates?.[key] || (managed.links[key] ? 'selling' : 'unlisted')]);
  const pending = states.filter(([key,state]) => ['selling','reserved'].includes(state)).map(([key]) => platformNames[key]);
  if (states.some(([,state]) => state === 'sold') && pending.length) {
    const warning = document.createElement('p'); warning.className = 'sale-warning'; warning.textContent = `판매 완료 · ${pending.join(' · ')} 판매글을 내려 주세요.`; box.append(warning);
  }
  if (managed.priceChanged) { const note = document.createElement('p'); note.textContent = '가격이 변경됐어요. 등록된 판매글의 가격도 직접 수정해 주세요.'; box.append(note); }
  return box;
}
function discountedPrices(prices, kind, value) {
  if (!Number.isFinite(value) || value <= 0 || (kind === 'percent' && value >= 100)) throw Error('인하율은 0% 초과 100% 미만, 금액은 0원 초과로 입력해 주세요.');
  return Object.fromEntries(Object.entries(prices).map(([key,price]) => {
    if (!price) return [key,price];
    const next = Math.round(kind === 'percent' ? price * (1-value/100) : price-value);
    if (!Number.isSafeInteger(next) || next < 1) throw Error('인하 후 가격이 1원 미만인 상품이 있어요. 인하 폭을 줄여 주세요.');
    return [key,next];
  }));
}
$('select-all-products').onclick = () => { selectedProducts = new Set(inventory.map(p=>p.uid)); renderInventory(); };
$('deselect-products').onclick = () => { selectedProducts.clear(); renderInventory(); };
$('discount-form').onsubmit = event => {
  event.preventDefault();
  const targets = inventory.filter(p=>selectedProducts.has(p.uid));
  const message = $('discount-message');
  if (!targets.length) { message.textContent = '가격을 내릴 상품을 선택해 주세요.'; return; }
  try {
    const kind = $('discount-kind').value, amount = Number($('discount-amount').value);
    const changes = targets.map(p=>({uid:p.uid, prices:discountedPrices(p.prices,kind,amount)}));
    const table = $('discount-preview'); table.replaceChildren();
    for (let i=0;i<targets.length;i++) {
      const product = targets[i];
      const row = document.createElement('p');
      row.textContent = product.title + '\n' + Object.entries(platformNames).filter(([k])=>product.prices[k]).map(([k,n])=>`${n}: ${won.format(product.prices[k])}원 → ${won.format(changes[i].prices[k])}원`).join(' · ');
      if (typeof product.originalDescription === 'string') row.append(document.createTextNode('\n원문 설명에 적힌 가격은 유지되니 직접 확인해 주세요.'));
      table.append(row);
    }
    $('discount-dialog').showModal();
    $('confirm-discount').onclick = () => {
      priceUndo = targets.map(p=>({uid:p.uid,prices:{...p.prices},priceChanged:p.priceChanged}));
      for (const change of changes) { const p=inventory.find(p=>p.uid===change.uid); p.prices=change.prices; p.priceChanged=true; }
      saveInventory(); renderInventory(); $('direct-product').replaceChildren();
      $('discount-dialog').close(); message.textContent = `${targets.length}개 상품의 가격과 상품 코드를 갱신했어요. 등록된 판매글은 직접 수정해 주세요.`;
    };
  } catch(error) { message.textContent = error.message; }
};
$('undo-discount').onclick = () => {
  if (!priceUndo) return;
  for (const old of priceUndo) { const p=inventory.find(p=>p.uid===old.uid); if(p) {p.prices=old.prices;p.priceChanged=old.priceChanged;} }
  priceUndo=null; saveInventory();renderInventory();$('direct-product').replaceChildren();$('discount-message').textContent='직전 가격 인하를 되돌렸어요.';
};
renderInventory();
