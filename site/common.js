/* Shared: header, footer, analytics stub. Requires data.js. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* Analytics stub (spec §19): events go to dataLayer; connect GA4/GTM later. */
function track(event,data={}){(window.dataLayer=window.dataLayer||[]).push({event,...data})}

function toast(msg,link){let t=$('#toast');if(!t){t=document.createElement('div');t.id='toast';t.setAttribute('role','status');document.body.appendChild(t)}
 t.innerHTML=esc(msg)+(link?` <a href="${link[1]}">${esc(link[0])}</a>`:'');t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),4000)}

const LOGO='<a class="brand" href="index.html" aria-label="FenceSets home"><img src="img/logo.svg" alt=""><span class="bt">Fence<em>Sets</em></span></a>';
function renderChrome(active){
 const nav=[['shop.html','Shop','shop'],['contractors.html','Contractors','contractors'],['support.html','Support','support']];
 const h=$('#hdr');if(h)h.innerHTML=`<div class="wrap hbar">${LOGO}
  <nav class="nav" aria-label="Main">${nav.map(([u,t,k])=>`<a href="${u}"${k===active?' aria-current="page"':''}>${t}</a>`).join('')}</nav>
  ${active==='quote'?'':'<a class="btn hq" href="quote.html">Get a Quote</a>'}
 </div>`;
 const f=$('#ftr');if(f)f.innerHTML=`<div class="wrap fgrid">
  <div>${LOGO}<p class="mute small" style="margin-top:12px">Complete composite fence kits.<br>One box = one fence section.</p></div>
  <div><h4>Shop</h4><a href="shop.html?style=privacy">Privacy Fence</a><a href="shop.html?style=semi-open">Semi-Open Fence</a><a href="shop.html?style=decorative">Decorative Fence</a><a href="calculator.html">Fence Calculator</a><a href="quote.html">Get a Quote</a></div>
  <div><h4>Contractors</h4><a href="contractors.html">Contractor Program</a><a href="contractors.html#apply">Apply</a><a href="wpc-fence-catalog.pdf" target="_blank" rel="noopener">Catalog (PDF)</a></div>
  <div><h4>Support</h4><a href="support.html#install">Installation</a><a href="support.html#shipping">Shipping</a><a href="support.html#warranty">Warranty &amp; Returns</a><a href="support.html#faq">FAQ</a><a href="support.html#contact">Contact</a></div>
 </div><div class="wrap fbot small mute">© ${new Date().getFullYear()} FenceSets · a brand of United Source Group LLC · 1746 Watterson Trail, Jeffersontown, KY 40299</div>`;
}

/* swatch row */
const swatches=(cols,sel,name)=>`<div class="sw" role="radiogroup" aria-label="Color">${cols.map(([n,h],i)=>`<label class="swc" title="${n}"><input type="radio" name="${name}" value="${n}"${(sel?sel===n:i===0)?' checked':''}><i style="background:${h}"></i><span>${n}</span></label>`).join('')}</div>`;
const dots=cols=>`<div class="dots" aria-label="${cols.length} colors">${cols.map(([n,h])=>`<i style="background:${h}" title="${n}"></i>`).join('')}</div>`;
