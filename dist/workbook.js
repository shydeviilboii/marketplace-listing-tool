const sheetHeaders = [
  '상품번호', '상품명', '가격', '브랜드/모델명', '사이즈', '상태', '특이사항',
  '번개장터 가격', '중고나라 가격', '번개장터 링크', '중고나라 링크', '색상', '거래 방법', '후루츠 가격', '후루츠 링크', '당근 가격', '당근 링크',
];

const listingClosing = `쿨거래시 무료배송
편하게 연락주세요

[주의사항]

새상품 표기가 되어있지 않는 한 중고 의류이며, 사진에 나온 구성품이 전부 입니다.

제품 상태 상세 설명은 사진과 글로 설명 드리고있습니다. 사용감이 있는 제품일 수 있습니다.

상품 출고 후에는 환불이 어렵습니다.

상태에 민감하신 분들은 구매하시기 전에 확인 부탁드립니다.`;

const won = new Intl.NumberFormat('ko-KR');

function formatListing(item, price) {
  if (typeof item.originalDescription === 'string') return item.originalDescription;
  const fields = [
    ['브랜드/모델명', item.brandModel], ['사이즈', item.size], ['색상', item.color],
    ['상태', item.condition], ['가격', price ? `${won.format(price)}원` : ''],
    ['거래 방법', item.trade], ['특이사항', item.notes],
  ];
  const lines = fields.map(([label, value]) => `*   ${label} :${value ? ' ' + value : ''}`);
  return `${lines.join('\n')}\n\n${listingClosing}`;
}

function parseDelimited(text) {
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { value += '"'; index++; }
      else if (quoted || !value) quoted = !quoted;
      else value += char;
    } else if (!quoted && (char === delimiter || char === '\r' || char === '\n')) {
      row.push(value);
      value = '';
      if (char !== delimiter) {
        if (char === '\r' && text[index + 1] === '\n') index++;
        rows.push(row);
        row = [];
      }
    } else value += char;
  }
  if (quoted) throw Error('닫히지 않은 따옴표가 있어요.');
  if (value || row.length) rows.push([...row, value]);
  return rows;
}

async function readWorkbook(buffer) {
  const bytes = new Uint8Array(buffer);
  const data = new DataView(buffer);
  const decoder = new TextDecoder();
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) &&
    (data.getUint32(end, true) !== 0x06054b50 || end + 22 + data.getUint16(end + 20, true) !== bytes.length)) end--;
  if (end < Math.max(0, bytes.length - 65557)) throw Error('읽을 수 있는 XLSX 파일이 아니에요.');
  let offset = data.getUint32(end + 16, true);
  const files = new Map();
  for (let index = 0; index < data.getUint16(end + 10, true); index++) {
    if (data.getUint32(offset, true) !== 0x02014b50) throw Error('엑셀 파일 구조를 확인해 주세요.');
    const nameLength = data.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    files.set(name, {
      method: data.getUint16(offset + 10, true),
      length: data.getUint32(offset + 20, true),
      size: data.getUint32(offset + 24, true),
      local: data.getUint32(offset + 42, true),
    });
    offset += 46 + nameLength + data.getUint16(offset + 30, true) + data.getUint16(offset + 32, true);
  }
  async function xml(name, optional = false) {
    const file = files.get(name);
    if (!file && optional) return null;
    if (!file || file.size > 16_000_000 || ![0, 8].includes(file.method)) throw Error('엑셀 시트를 읽을 수 없어요.');
    const start = file.local + 30 + data.getUint16(file.local + 26, true) + data.getUint16(file.local + 28, true);
    let content = bytes.subarray(start, start + file.length);
    if (file.method === 8) {
      if (typeof DecompressionStream === 'undefined') throw Error('이 브라우저에서는 CSV로 내려받아 올려 주세요.');
      const stream = new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      content = await new Response(stream).arrayBuffer();
    }
    const doc = new DOMParser().parseFromString(decoder.decode(content), 'application/xml');
    if (doc.querySelector('parsererror')) throw Error('엑셀 시트의 데이터 형식이 올바르지 않아요.');
    return doc;
  }
  const book = await xml('xl/workbook.xml');
  const tabs = [...book.getElementsByTagNameNS('*', 'sheet')];
  const tab = tabs.find(el => el.getAttribute('name') === '상품') ?? tabs[0];
  if (!tab) throw Error('엑셀 파일에 시트가 없어요.');
  const relId = [...tab.attributes].find(attr => attr.localName === 'id')?.value;
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const target = [...rels.getElementsByTagNameNS('*', 'Relationship')].find(el => el.getAttribute('Id') === relId)?.getAttribute('Target');
  if (!target) throw Error('상품 시트를 찾을 수 없어요.');
  const sheet = await xml(new URL(target, 'https://xlsx.invalid/xl/workbook.xml').pathname.slice(1));
  const shared = await xml('xl/sharedStrings.xml', true);
  const richText = node => [...node.getElementsByTagNameNS('*', 't')].map(el => el.textContent).join('');
  const sharedStrings = shared ? [...shared.getElementsByTagNameNS('*', 'si')].map(richText) : [];
  return [...sheet.getElementsByTagNameNS('*', 'row')].map(element => {
    const row = [];
    for (const cell of element.getElementsByTagNameNS('*', 'c')) {
      const letters = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
      if (!letters) continue;
      const column = [...letters].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const node = cell.getElementsByTagNameNS('*', 'v')[0];
      const kind = cell.getAttribute('t');
      if (kind === 'inlineStr') row[column] = richText(cell);
      else if (kind === 's') row[column] = sharedStrings[Number(node?.textContent)] ?? '';
      else row[column] = node?.textContent ?? '';
    }
    row.line = element.getAttribute('r');
    return row;
  });
}

function normalizeRows(rows) {
  rows = rows.filter(row => row.some(cell => String(cell ?? '').trim()));
  if (!rows.length) throw Error('가져올 상품이 없어요.');
  const columns = rows[0].map(cell => String(cell ?? '').trim());
  const index = name => columns.indexOf(name);
  if (['상품명', '가격'].some(name => index(name) < 0)) throw Error('첫 줄에 상품명과 가격 열을 입력해 주세요.');
  const counts = new Map();
  const parsed = rows.slice(1).map((row, position) => {
    const get = name => String(row[index(name)] ?? '').trim();
    const id = get('상품번호');
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    return {
      line: row.line || position + 2, id, title: get('상품명'), price: get('가격'),
      brandModel: get('브랜드/모델명') || [get('브랜드'), get('모델명')].filter(Boolean).join(' / '),
      size: get('사이즈'), color: get('색상'), condition: get('상태'),
      trade: get('거래 방법') || get('거래방법'),
      notes: [...new Set([get('특이사항'), get('설명')].filter(Boolean))].join('\n'), bunjang: get('번개장터 가격'),
      joongna: get('중고나라 가격'), fruits: get('후루츠 가격'), daangn: get('당근 가격'),
      links: { bunjang: get('번개장터 링크'), joongna: get('중고나라 링크'), fruits: get('후루츠 링크'), daangn: get('당근 링크') },
    };
  });
  const parsePrice = value => {
    const numbers = value.replace(/[₩원,\s]/g, '');
    return /^\d+$/.test(numbers) && Number.isSafeInteger(Number(numbers)) && Number(numbers) > 0 ? Number(numbers) : 0;
  };
  const errors = [];
  const products = [];
  for (const item of parsed) {
    const prices = {
      bunjang: parsePrice(item.bunjang || item.price),
      joongna: parsePrice(item.joongna || item.price),
      fruits: parsePrice(item.fruits || item.price),
      daangn: parsePrice(item.daangn || item.price),
    };
    const problems = [
      !item.title && '상품명 누락', (!prices.bunjang || !prices.joongna) && '가격 확인',
      item.fruits && !prices.fruits && '후루츠 가격 확인',
      item.daangn && !prices.daangn && '당근 가격 확인',
      ![item.brandModel, item.size, item.color, item.condition, item.trade, item.notes].some(Boolean) && '설명 또는 상품 정보 필요',
      item.id && counts.get(item.id) > 1 && '상품번호 중복',
    ].filter(Boolean);
    if (problems.length) errors.push(`${item.line}행 · ${problems.join(', ')}`);
    else products.push({ ...item, prices });
  }
  return { products, errors, total: parsed.length };
}
