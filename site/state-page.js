/* The pages of single states (fence-kits-….html): the fences chosen for the state with their prices, and the example. STATE is set in the page. */
renderChrome('shop');track('view_state_page',{state:STATE.id});
function statePage(){
 const R=(Prices.data||{}).retail||{},of=id=>CATALOG.styles.find(s=>s.id===id);
 $('#sStyles').innerHTML=STATE.styles.map(of).filter(Boolean).map(s=>{const p=s.variants.map(v=>R[v.sku]).filter(x=>x!=null);return `<a class="card" href="product.html?style=${s.id}"><img src="${src(s.photo)}" alt="${esc(s.name)} composite fence" loading="lazy"><b>${esc(s.name)}</b><span>${p.length?'from '+usd(Math.min(...p)):esc(T('price.quote'))}</span></a>`}).join('');
 const [id,h,ft]=STATE.example,s=of(id),v=s&&s.variants.find(v=>v.height===h),n=Math.ceil(ft/6);
 $('#sExample').innerHTML=v?`${ft} feet ÷ 6 = <b>${n} kits</b> of ${esc(s.name)}, ${h} feet tall${R[v.sku]!=null?`: ${n} × ${usd(R[v.sku])} = <b>${usd(n*R[v.sku])}</b>`:''}. Gates, end posts and delivery are extra.`:'';
}
statePage();Prices.load().then(statePage);
