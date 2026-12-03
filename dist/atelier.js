(() => {
  const products = document.getElementById('products');
  const search = document.getElementById('collection-search');
  const summary = () => {
    const cards = [...products.querySelectorAll(':scope > article')];
    document.getElementById('metric-products').textContent = String(cards.length);
    let selling = 0, sold = 0;
    for (const card of cards) for (const select of card.querySelectorAll('.sale-grid select')) {
      if (select.value === 'selling' || select.value === 'reserved') selling++;
      if (select.value === 'sold') sold++;
    }
    document.getElementById('metric-selling').textContent = String(selling);
    document.getElementById('metric-sold').textContent = String(sold);
    const query = search.value.trim().toLocaleLowerCase();
    let visible = 0;
    for (const card of cards) {
      card.hidden = !card.querySelector('h3').textContent.toLocaleLowerCase().includes(query);
      if (!card.hidden) visible++;
    }
    document.getElementById('search-empty').hidden = !query || visible > 0 || cards.length === 0;
  };
  search.addEventListener('input', summary);
  products.addEventListener('change', summary);
  new MutationObserver(summary).observe(products, {childList:true});
  summary();
  const nav = [...document.querySelectorAll('.top nav a')];
  const sections = nav.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  let pending = false;
  const highlight = () => {
    pending = false;
    const offset = innerWidth <= 900 ? 160 : 90;
    let current = sections[0];
    for (const section of sections) if (section.getBoundingClientRect().top <= offset) current = section;
    for (const link of nav) {
      const active = link.getAttribute('href') === '#' + current.id;
      link.classList.toggle('is-active',active);
      if (active) link.setAttribute('aria-current','location'); else link.removeAttribute('aria-current');
    }
  };
  addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(highlight);}},{passive:true});
  highlight();
  document.querySelectorAll('a[href="#direct-panel"]').forEach(link=>link.addEventListener('click',()=>{document.getElementById('direct-panel').open=true;}));
})();
