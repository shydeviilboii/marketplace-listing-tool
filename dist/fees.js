const feePolicies = {
  bunjang: { basisPoints: 600n, exemptThrough: 0n },
  joongna: { basisPoints: 250n, exemptThrough: 20000n },
  fruits: { basisPoints: 385n, exemptThrough: 0n },
  daangn: { basisPoints: 0n, exemptThrough: 0n },
};

const rateScale = 10_000n;

function estimateSettlement(amount, policy, buyerPays = false) {
  const fee = amount <= policy.exemptThrough ? 0n
    : (amount * policy.basisPoints + rateScale / 2n) / rateScale;
  return { fee, net: buyerPays ? amount : amount - fee };
}

function estimateListingPrice(target, policy, buyerPays = false) {
  if (buyerPays) return { price: target, fee: estimateSettlement(target, policy, true).fee };
  if (target <= policy.exemptThrough) return { price: target, fee: 0n };

  // For taxable prices, the rounded settlement never decreases as the price rises.
  const netRate = rateScale - policy.basisPoints;
  let low = target;
  let high = (target * rateScale + netRate - 1n) / netRate;
  while (low < high) {
    const middle = (low + high) / 2n;
    if (estimateSettlement(middle, policy).net < target) low = middle + 1n;
    else high = middle;
  }
  return { price: low, fee: estimateSettlement(low, policy).fee };
}

function bindFeeInput(input, error, invalidMessage, render) {
  function update() {
    const value = input.value.trim();
    const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value);
    const amount = valid ? BigInt(value.replaceAll(',', '')) : 0n;
    const invalid = Boolean(value) && amount === 0n;
    error.textContent = invalid ? invalidMessage : '';
    input.setAttribute('aria-invalid', String(invalid));
    render(amount || null);
  }
  input.addEventListener('input', update);
  update();
  return update;
}

function displayWon(amount) {
  return amount == null ? '—' : `${won.format(amount)}원`;
}

const fruitsPayer = document.getElementById('fee-fruits-payer');
const buyerPaysFee = market => market === 'fruits' && fruitsPayer.value === 'buyer';

for (const market of document.querySelectorAll('.fee-market[data-market]')) {
  const key = market.dataset.market;
  const policy = feePolicies[key];
  const feeOutput = market.querySelector('[data-fee]');
  const netOutput = market.querySelector('[data-net]');
  const update = bindFeeInput(market.querySelector('input'), market.querySelector('.fee-error'),
    '판매가를 1원 이상의 정수로 입력해 주세요.', amount => {
      const settlement = amount ? estimateSettlement(amount, policy, buyerPaysFee(key)) : null;
      feeOutput.textContent = displayWon(settlement?.fee);
      netOutput.textContent = displayWon(settlement?.net);
    });
  if (key === 'fruits') fruitsPayer.addEventListener('change', update);
}

const targetMarkets = Array.from(document.querySelectorAll('[data-target-market]'), market => ({
  key: market.dataset.targetMarket,
  priceOutput: market.querySelector('[data-price]'),
  feeOutput: market.querySelector('[data-fee]'),
}));
const updateTarget = bindFeeInput(document.getElementById('fee-target-price'), document.getElementById('fee-target-error'),
  '목표 정산액을 1원 이상의 정수로 입력해 주세요.', amount => {
    for (const { key, priceOutput, feeOutput } of targetMarkets) {
      const listing = amount ? estimateListingPrice(amount, feePolicies[key], buyerPaysFee(key)) : null;
      priceOutput.textContent = displayWon(listing?.price);
      feeOutput.textContent = displayWon(listing?.fee);
    }
  });
fruitsPayer.addEventListener('change', updateTarget);
