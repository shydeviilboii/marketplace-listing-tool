function listingSource(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('HTTPS 상품 링크를 입력해 주세요.');
  const routes = [
    { key: 'bunjang', host: 'm.bunjang.co.kr', match: /^\/products\/\d+\/?$/ },
    { key: 'bunjang', host: 'bunjang.co.kr', match: /^\/products\/\d+\/?$/ },
    { key: 'bunjang', host: 'www.bunjang.co.kr', match: /^\/products\/\d+\/?$/ },
    { key: 'joongna', host: 'web.joongna.com', match: /^\/product\/\d+\/?$/ },
    { key: 'fruits', host: 'fruitsfamily.com', match: /^\/product\/[a-z0-9]+(?:\/[^/]+)?\/?$/i },
    { key: 'fruits', host: 'www.fruitsfamily.com', match: /^\/product\/[a-z0-9]+(?:\/[^/]+)?\/?$/i },
  ];
  const route = routes.find(route => url.hostname === route.host && route.match.test(url.pathname));
  if (!route) throw Error('번개장터·중고나라·후루츠의 상품 상세 링크를 입력해 주세요.');
  return { key: route.key, url: url.origin + url.pathname };
}

// Self-contained so the same reader can run in a source-page bookmark.
function readListing(doc, source) {
  const meta = name => doc.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.content?.trim() || '';
  const nodes = [];
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const type = value['@type'];
    if (type === 'Product' || Array.isArray(type) && type.includes('Product')) nodes.push(value);
    if (value['@graph']) visit(value['@graph']);
    if (value.mainEntity) visit(value.mainEntity);
    if (value.itemListElement) visit(value.itemListElement);
    if (value.item) visit(value.item);
  }
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try { visit(JSON.parse(script.textContent)); } catch {}
  }
  const product = nodes[0] || {};
  const offer = Array.isArray(product.offers) ? product.offers[0] : product.offers || {};
  const bunjang = /(^|\.)bunjang\.co\.kr$/.test(new URL(source).hostname);
  const joongna = new URL(source).hostname === 'web.joongna.com';
  let joongnaData = {};
  if (joongna) {
    const productId = new URL(source).pathname.match(/\/product\/(\d+)/)?.[1];
    // Decode Next's serialized text as JSON only. Never execute page scripts.
    for (const script of doc.querySelectorAll('script')) {
      const match = script.textContent.match(/self\.__next_f\.push\((\[[\s\S]*\])\)\s*;?\s*$/);
      if (!match) continue;
      try {
        const payload = JSON.parse(match[1]);
        if (typeof payload[1] !== 'string') continue;
        const text = payload[1];
        const marker = new RegExp('"productSeq"\\s*:\\s*' + productId + '(?=[,}])').exec(text);
        if (!marker) continue;
        const segment = text.slice(marker.index).split(/"productSeq"\s*:/).slice(1,2).join('');
        const property = name => {
          const token = new RegExp('"' + name + '"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")').exec(segment);
          return token ? JSON.parse(token[1]) : '';
        };
        const description = property('productDescription');
        if (description) { joongnaData = {description, title:property('productTitle')}; break; }
      } catch {}
    }
  }
  const productName = bunjang ? doc.querySelector('[class*="_productName_"]') : null;
  let title = joongnaData.title || productName?.textContent?.trim() || product.name || doc.querySelector('h1')?.textContent?.trim() || meta('og:title') || '';
  function elementText(element) {
    if (typeof element.innerText === 'string' && element.getClientRects?.().length) return element.innerText;
    function text(node) {
      if (node.nodeType === 3) return node.textContent;
      if (node.nodeType !== 1 || ['SCRIPT','STYLE','NOSCRIPT'].includes(node.tagName)) return '';
      if (node.tagName === 'BR') return '\n';
      const content = Array.from(node.childNodes, text).join('');
      return ['P','DIV','LI'].includes(node.tagName) ? content + '\n' : content;
    }
    return text(element).replace(/\n$/, '');
  }
  function descriptionText(value) {
    if (typeof value !== 'string') return '';
    if (/<(?:br|p|div|span|ul|li)\b[^>]*>/i.test(value)) {
      const parsed = new DOMParser().parseFromString(value, 'text/html');
      return elementText(parsed.body);
    }
    return value.replace(/\r\n?/g, '\n');
  }
  const joongnaBody = joongna ? doc.querySelector('article p.whitespace-pre-line.break-all') : null;
  const body = joongnaBody || (bunjang ? doc.querySelector('p[class*="_description_"]') : null) || doc.querySelector('[itemprop="description"]:not(meta),[data-testid="product-description"],[data-testid="product-content"],main pre,article pre,main [class*="whitespace-pre"],article [class*="whitespace-pre"],main [style*="white-space: pre"],article [style*="white-space: pre"]');
  let description = joongna
    ? (joongnaBody ? elementText(joongnaBody) : descriptionText(joongnaData.description || product.description || ''))
    : body ? elementText(body) : descriptionText(product.description || meta('og:description') || meta('description'));
  let price = String(offer.price || meta('product:price:amount') || '');
  if (productName) {
    const priceElement = Array.from(productName.parentElement?.children || []).find(el =>
      el !== productName && /^\s*[\d,]+\s*원\s*$/.test(el.textContent));
    if (priceElement) price = priceElement.textContent.replace(/[^\d]/g,'');
  }
  if (bunjang && /^(번개장터|Bunjang)$/i.test(title.trim())) title = '';
  if (bunjang && description.includes('직거래부터 택배거래까지 쉽고 안전하게, 취향 기반 중고거래 플랫폼')) description = '';
  const images = Array.isArray(product.image) ? product.image : product.image ? [product.image] : [];
  for (const image of doc.querySelectorAll('meta[property="og:image"],meta[property="og:image:url"]')) {
    images.push(image.content);
  }
  for (const image of doc.querySelectorAll('img[itemprop="image"],[itemtype*="schema.org/Product"] img')) {
    images.push(image.currentSrc || image.src);
  }
  if (bunjang) {
    for (const image of doc.querySelectorAll('a[href*="media-viewer"] img')) images.push(image.currentSrc || image.src);
  }
  const photos = [...new Set(images.map(value => {
    try {
      const raw = value && typeof value === 'object' ? value.url || value.contentUrl : value;
      if (typeof raw !== 'string' || !raw.trim()) return '';
      const url = new URL(raw, source);
      return url.protocol === 'https:' && !/\/web\/ui\/og-image\./.test(url.pathname) ? url.href : '';
    } catch { return ''; }
  }).filter(Boolean))].slice(0,30);
  return {
    kind: 'market-listing', version: 1, source, title: String(title),
    description: String(description || ''), price,
    brand: typeof product.brand === 'string' ? product.brand : product.brand?.name || '',
    images: photos,
  };
}

async function collectSourceListing() {
  const possible = [
    location.href,
    document.querySelector('link[rel="canonical"]')?.href,
    document.querySelector('meta[property="og:url"]')?.content,
  ].filter(Boolean);
  let source;
  for (const url of possible) {
    try { source = listingSource(url); break; } catch {}
  }
  if (!source) {
    alert('상품 상세 페이지에서 실행해 주세요. 현재 주소: ' + location.origin + location.pathname);
    return;
  }
  document.getElementById('market-listing-export')?.remove();
  let data;
  let errorMessage = '';
  try {
    data = readListing(document, source.url);
    for (let attempt=0; attempt<24 && (!data.title || !data.description); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 250));
      data = readListing(document, source.url);
    }
    if (!data.title || !data.description) errorMessage = '상품 본문을 자동으로 읽지 못했어요. 페이지 로딩을 확인하고 설명 영역을 선택해 주세요.';
  }
  catch (error) {
    data = {kind:'market-listing',version:1,source:source.url,title:'',price:'',description:'',images:[]};
    errorMessage = '자동 읽기 오류 · ' + error.message + '. 제목·가격을 입력하고 설명 영역을 선택해 주세요.';
  }
  const host = document.createElement('aside');
  host.id = 'market-listing-export';
  host.style.cssText = 'position:fixed;right:12px;bottom:12px;width:min(400px,calc(100vw - 24px));z-index:2147483647';
  const shadow = host.attachShadow({mode:'open'});
  shadow.innerHTML = `<style>
    section{background:#161616;color:#fafafa;border:1px solid #777;border-radius:12px;padding:16px;font:16px system-ui;max-height:75vh;overflow:auto}
    textarea,input{box-sizing:border-box;width:100%;background:#080808;color:white;font:16px system-ui;margin:4px 0 10px;padding:6px;border:1px solid #777}
    textarea{height:120px;white-space:pre-wrap}
    button{font:inherit;padding:7px 10px;margin:3px 7px 3px 0;cursor:pointer}
    p{margin:8px 0;line-height:1.5}
    label{display:block}
    [hidden]{display:none!important}
  </style><section><strong>상품 가져오기</strong>
  <label>상품명<input id="title"></label>
  <label>가격<input id="price" inputmode="numeric"></label>
  <label>설명 원문<textarea id="description"></textarea></label>
  <button id="pick">설명 영역 선택</button><button id="copy">가져온 코드 복사</button><button id="close">닫기</button>
  <textarea id="output" aria-label="가져온 코드" readonly hidden></textarea>
  <p id="status" role="status"></p></section>`;
  document.body.append(host);
  shadow.getElementById('title').value = data.title;
  shadow.getElementById('price').value = data.price;
  shadow.getElementById('description').value = data.description;
  shadow.getElementById('status').textContent = errorMessage || '설명과 줄바꿈을 확인해 주세요. 본문이 다르면 설명 영역 선택을 눌러 주세요.';
  let selecting = false;
  const pick = event => {
    if (event.composedPath().includes(host)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const element = event.target.closest('article p.whitespace-pre-line.break-all,pre,[itemprop="description"],[data-testid="product-description"],[data-testid="product-content"],[class*="whitespace-pre"]') || event.target;
    const text = element.innerText ?? element.textContent ?? '';
    shadow.getElementById('description').value = text;
    stopSelecting();
    shadow.getElementById('status').textContent = '선택한 영역을 가져왔어요. 설명 전체가 맞는지 확인해 주세요.';
  };
  function stopSelecting() {
    selecting = false;
    document.removeEventListener('click',pick,true);
    shadow.getElementById('pick').textContent = '설명 영역 선택';
  }
  shadow.getElementById('pick').onclick = () => {
    if (selecting) { stopSelecting(); return; }
    selecting = true;
    document.addEventListener('click',pick,true);
    shadow.getElementById('pick').textContent = '선택 취소';
    shadow.getElementById('status').textContent = '상품의 설명 본문을 한 번 눌러 주세요.';
  };
  shadow.getElementById('copy').onclick = async () => {
    data.title = shadow.getElementById('title').value;
    data.price = shadow.getElementById('price').value.replace(/[원,\s]/g,'');
    data.description = shadow.getElementById('description').value;
    const output = shadow.getElementById('output');
    output.value = JSON.stringify(data);
    try {
      await navigator.clipboard.writeText(output.value);
      shadow.getElementById('status').textContent = '복사했어요. 마켓 등록 도구의 가져온 코드 칸에 붙여넣으세요.';
    } catch {
      output.hidden = false; output.focus(); output.select();
      shadow.getElementById('status').textContent = '아래 코드 전체를 직접 복사해 주세요.';
    }
  };
  shadow.getElementById('close').onclick = () => { stopSelecting(); host.remove(); };
}

function parseListingFields(data) {
  const fields = { '상품명': data.title, '가격': data.price, '설명 원문': data.description };
  const labelPattern = /(?:^|[\r\n*•])\s*(브랜드\s*\/\s*모델명|브랜드|사이즈|색상|상태|가격|거래\s*방법|특이사항)\s*[:：]\s*/g;
  const footer = /쿨거래시\s*무료배송|편하게\s*연락주세요|\[주의사항\]/.exec(data.description);
  const content = footer ? data.description.slice(0, footer.index) : data.description;
  const bodyPrice = /(?:^|[\r\n*•])\s*(?:판매\s*)?가격\s*[:：]\s*(?:₩\s*)?(\d{1,3}(?:,\d{3})+|\d+)\s*(?:원)?(?=\s|$|[*•])/.exec(content);
  if (bodyPrice) fields['가격'] = bodyPrice[1].replace(/,/g,'');
  const matches = Array.from(content.matchAll(labelPattern));
  if (new Set(matches.map(match=>match[1].replace(/\s/g,''))).size < 3) return fields;
  for (let index=0;index<matches.length;index++) {
    const match = matches[index];
    const end = matches[index+1]?.index ?? content.length;
    const value = content.slice(match.index+match[0].length,end).trim();
    const label = match[1].replace(/\s/g,'');
    const name = label==='브랜드' || label==='브랜드/모델명' ? '브랜드/모델명' : label==='거래방법' ? '거래 방법' : label;
    if (name==='가격') {
      if (!fields['가격']) fields['가격']=value.replace(/[원,\s]/g,'');
    } else fields[name] = value;
  }
  fields.templateMatched = true;
  return fields;
}

async function convertPhoto(blob, format) {
  const source = URL.createObjectURL(blob);
  const image = new Image();
  try {
    await new Promise((resolve,reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error('이미지를 열 수 없어요.'));
      image.src = source;
    });
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context || !canvas.width || !canvas.height) throw Error('이미지를 변환할 수 없어요.');
    if (format === 'jpg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0,0,canvas.width,canvas.height);
    }
    context.drawImage(image,0,0);
    const type = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const result = await new Promise(resolve => canvas.toBlob(resolve,type,0.95));
    if (!result || result.type !== type) throw Error('선택한 형식으로 저장할 수 없어요.');
    return result;
  } finally {
    URL.revokeObjectURL(source);
  }
}

function downloadPhoto(blob, filename) {
  const source = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = source;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(source),60000);
}

let importedPhotos = [];
let linkRequest = 0;
const importStatus = $('link-status');
function acceptListing(data) {
  if (data.kind !== 'market-listing' || data.version !== 1 ||
      typeof data.title !== 'string' || typeof data.description !== 'string' ||
      typeof data.price !== 'string') throw Error('상품 가져오기 코드 전체를 붙여넣어 주세요.');
  const source = listingSource(data.source);
  if (source.key === 'bunjang' && data.title.trim()==='번개장터' &&
      data.description.includes('취향 기반 중고거래 플랫폼')) {
    throw Error('번개장터 기본 소개를 읽어온 코드예요. 새 가져오기 북마크로 상품 페이지에서 다시 가져와 주세요.');
  }
  if (!data.title.trim() && !data.description.trim()) throw Error('상품 본문을 읽지 못한 코드예요. 상품 페이지에서 새 가져오기 북마크를 실행해 주세요.');
  const fields = parseListingFields(data);
  const form = $('direct-form');
  for (const field of form.elements) {
    if (field.name && field.type !== 'checkbox') field.value = fields[field.name] || '';
  }
  $('original-mode').checked = !fields.templateMatched;
  updateDescriptionMode();
  form.closest('details').open = true;
  $('direct-product').replaceChildren();
  $('direct-message').textContent = fields.templateMatched
    ? '판매글을 항목별로 나눴어요. 가격과 내용을 확인한 뒤 판매글 만들기를 눌러 주세요.'
    : '설명 원문과 가격을 확인한 뒤 판매글 만들기를 눌러 주세요.';
  importedPhotos = [...new Set((Array.isArray(data.images) ? data.images : []).filter(url => {
    try { return typeof url === 'string' && new URL(url).protocol === 'https:' && !new URL(url).username && !new URL(url).password; } catch { return false; }
  }))].slice(0,30);
  $('link-photos').replaceChildren(...importedPhotos.map((url,index) => {
    const item = document.createElement('div');
    const image = document.createElement('img');
    image.src = url; image.alt = `상품 사진 ${index+1}`; image.loading = 'lazy'; image.referrerPolicy='no-referrer';
    const jpg = action('button', 'JPG 준비');
    const png = action('button', 'PNG 준비');
    const share = action('button', '공유창에서 사진에 저장');
    share.hidden = true;
    const fileSave = action('button', '파일로 저장');
    fileSave.hidden = true;
    let prepared = null;
    let sharing = false;
    share.onclick = async () => {
      if (!prepared || sharing) return;
      sharing = true;
      share.disabled = jpg.disabled = png.disabled = true;
      try {
        await navigator.share({files:[prepared]});
        status.textContent = '공유창을 닫았어요. 사진 앱에서 저장 결과를 확인해 주세요.';
      } catch (error) {
        status.textContent = error.name === 'AbortError' ? '공유를 취소했어요. 저장하려면 다시 눌러 주세요.'
          : '공유창을 열지 못했어요. 다시 시도하거나 파일로 저장을 선택해 주세요.';
      } finally {
        sharing = false;
        share.disabled = jpg.disabled = png.disabled = false;
      }
    };
    fileSave.onclick = () => {
      if (!prepared) return;
      downloadPhoto(prepared,prepared.name);
      status.textContent = '파일 저장을 요청했어요.';
    };
    const original = action('a', '원본 열기');
    original.href = url; original.target='_blank';original.rel='noopener noreferrer'; original.referrerPolicy='no-referrer';
    const status = document.createElement('p');status.setAttribute('role','status');
    const selectedFile = document.createElement('input');
    selectedFile.type = 'file';
    selectedFile.accept = 'image/*';
    selectedFile.setAttribute('aria-label', `사진 ${index+1}의 원본 파일 선택`);
    const fileHelp = document.createElement('label');
    fileHelp.hidden = true;
    fileHelp.append('원본을 저장했다면 파일을 선택해 변환하세요.',selectedFile);
    let localPhoto = null;
    selectedFile.onchange = () => {
      localPhoto = selectedFile.files[0] || null;
      prepared = null;
      share.hidden = fileSave.hidden = true;
      status.textContent = localPhoto ? '파일을 선택했어요. JPG 또는 PNG 준비를 누르세요.' : '';
    };
    async function save(format) {
      jpg.disabled = png.disabled = true;
      prepared = null;
      share.hidden = fileSave.hidden = true;
      status.textContent = `${format.toUpperCase()}로 변환하는 중…`;
      try {
        let blob = localPhoto;
        if (!blob) {
          const response = await fetch(url, {credentials:'omit',signal:AbortSignal.timeout(20000)});
          const type = response.headers.get('content-type') || '';
          if (!response.ok || !type.startsWith('image/')) throw Error();
          blob = await response.blob();
        }
        const converted = await convertPhoto(blob,format);
        prepared = new File([converted],`product-photo-${index+1}.${format}`,{type:converted.type});
        const canShare = Boolean(navigator.share && navigator.canShare?.({files:[prepared]}));
        share.hidden = !canShare;
        fileSave.hidden = false;
        status.textContent = canShare
          ? '준비됐어요. 공유창에서 사진에 저장을 누른 뒤 ‘이미지 저장’을 선택하세요.'
          : '이 브라우저에서는 파일로 저장을 눌러 저장할 수 있어요.';
      } catch {
        fileHelp.hidden = false;
        status.textContent = '사진을 직접 읽거나 변환하지 못했어요. 원본 열기에서 이미지를 저장한 뒤 파일을 선택해 다시 변환해 주세요.';
      } finally {
        jpg.disabled = png.disabled = false;
      }
    }
    jpg.onclick = () => save('jpg');
    png.onclick = () => save('png');
    item.append(image,jpg,png,share,fileSave,original,status,fileHelp);
    return item;
  }));
  $('link-photo-section').hidden = !importedPhotos.length;
  importStatus.textContent = `상품 정보를 입력칸에 가져왔어요. 사진 ${importedPhotos.length}장 확인됨.`;
  $('source-url').value=source.url;
}
$('source-form').onsubmit = async event => {
  event.preventDefault();
  const request=++linkRequest;
  $('source-open').hidden=true;
  try {
    const source=listingSource($('source-url').value.trim());
    const link=$('source-open'); link.href=source.url;link.hidden=false;
    importStatus.textContent='상품 링크를 읽는 중…';
    const response=await fetch(source.url,{credentials:'omit',signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw Error();
    const doc=new DOMParser().parseFromString(await response.text(),'text/html');
    const data=readListing(doc,source.url);
    if (!data.title || !data.description) throw Error();
    if(request===linkRequest)acceptListing(data);
  } catch(error) {
    if(request!==linkRequest)return;
    importStatus.textContent=$('source-open').hidden ? error.message
      : '직접 가져오기가 제한됐어요. 상품 페이지를 열어 ‘상품 가져오기’ 북마크를 실행한 뒤 코드를 아래에 붙여넣으세요.';
  }
};
$('source-code-import').onclick = () => {
  linkRequest++;
  try {acceptListing(JSON.parse($('source-code').value));}
  catch(error){importStatus.textContent=error instanceof SyntaxError?'가져온 코드 전체를 붙여넣어 주세요.':error.message;}
};
$('source-bookmark').onclick=()=>{
  const code=`javascript:${encodeURIComponent(`(()=>{const listingSource=${listingSource.toString()};const readListing=${readListing.toString()};(${collectSourceListing.toString()})();})();void 0`)}`;
  copyText(code,$('source-bookmark-status'));
};

$('source-reset').onclick = () => {
  linkRequest++;
  $('source-form').reset();
  $('source-code').value = '';
  $('source-open').hidden = true;
  $('source-open').removeAttribute('href');
  $('source-bookmark-status').textContent = '';
  $('direct-form').reset();
  updateDescriptionMode();
  $('direct-product').replaceChildren();
  $('direct-message').textContent = '';
  importedPhotos = [];
  $('link-photos').replaceChildren();
  $('link-photo-section').hidden = true;
  importStatus.textContent = '입력 내용과 가져온 상품을 비웠어요. 새 상품 링크를 입력해 주세요.';
  $('source-url').focus();
};
