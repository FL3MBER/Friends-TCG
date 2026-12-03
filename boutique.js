// BOUTIQUE (marketplace locale)
// Stock quotidien de vraies cartes du jeu, 1 exemplaire par offre. Revente des doublons. Historique.
// ⚠ Sans serveur : tout est stocké dans ce navigateur (localStorage). Les règles empêchent les achats
//   incohérents dans le jeu, mais elles ne protègent pas contre une modification manuelle des données.
const SELL=.3,SLOTS=6,TKT_PRICE=150;
let TAB=new URLSearchParams(location.search).get("t")||"buy";
function shop(){const day=dKey(new Date());if(!S.shop||S.shop.day!==day||!Array.isArray(S.shop.items)){const L=[...S.cards],items=[];
  while(items.length<Math.min(SLOTS,S.cards.length)&&L.length){const cnt=R.map((_,i)=>L.filter(c=>c.rarity==i).length),ws=L.map(c=>DW[c.rarity]/cnt[c.rarity]);let x=Math.random()*ws.reduce((a,v)=>a+v,0),i=0;for(;i<L.length-1;i++){x-=ws[i];if(x<0)break}const c=L.splice(i,1)[0];items.push({id:"s"+day+"-"+items.length,cid:c.id,price:PRICE[c.rarity],sold:0})}
  if(items.length){const k=rnd(items.length);items[k].deal=1;items[k].price=Math.round(items[k].price*.75)}
  S.shop={day,items,tkt:0};save()}
 S.shop.items.forEach(it=>{if(!cById(it.cid))it.gone=1});return S.shop}
const cById=id=>S.cards.find(c=>c.id==id);
const nextDay=()=>{const d=new Date();d.setHours(24,0,0,0);return d};
const tabs=()=>`<div class="seg shtabs">${[["buy","🛒 Acheter"],["sell","♻ Revendre"],["log","🧾 Historique"]].map(t=>`<button class="${TAB==t[0]?"on":""}" onclick="TAB='${t[0]}';draw()">${t[1]}</button>`).join("")}</div>`;
function vShop(){return`${backB()}<div class="shead q-shop"><span class="shi">🛒</span><div><h2>Boutique</h2><small>Achète des cartes avec tes pièces, revends tes doublons</small></div></div>${tabs()}${TAB=="sell"?vSell():TAB=="log"?vLog():vBuy()}`}
function vBuy(){const sh=shop(),its=sh.items.filter(i=>!i.gone);
 if(!S.cards.length)return`<div class="empty"><div class="ic">🛒</div><h2>Boutique vide</h2><p>La boutique vend les cartes de ton jeu : crée-en d’abord dans l’Atelier.</p><a class="btn glow" href="creer-cartes.html?v=card">Créer une carte</a></div>`;
 return`<p class="shnote"><small>Nouveau stock dans <b>${left(nextDay()-Date.now())}</b> · 1 exemplaire par offre</small></p><div class="shgrid">${its.map(it=>{const c=cById(it.cid),n=S.own[c.id]||0;return`<div class="shit ${it.sold?"sold":""} ${it.deal?"deal":""}">${it.deal?`<span class="dealb">−25 %</span>`:""}${card(c)}<div class="shinfo"><b>${esc(c.name)}</b><span>${rIc(c.rarity)} ${R[c.rarity].n}</span><small>${n?`Tu en as ×${n}`:"Pas encore possédée"}</small></div>${it.sold?`<button class="btn" disabled>✓ Acheté</button>`:`<button class="btn ${S.coins>=it.price?"pri":""}" ${S.coins>=it.price?"":"disabled"} onclick="askBuy('${it.id}')">🪙 ${fmtN(it.price)}</button>`}</div>`}).join("")}</div>
 <h3>Objets</h3><div class="shobj panel"><span class="woi">${ITEMS.pt.i}</span><div><b>${ITEMS.pt.n}</b><small>${ITEMS.pt.d} · 1 par jour</small></div>${sh.tkt?`<button class="btn" disabled>✓ Acheté</button>`:`<button class="btn ${S.coins>=TKT_PRICE?"pri":""}" ${S.coins>=TKT_PRICE?"":"disabled"} onclick="buyTkt(this)">🪙 ${TKT_PRICE}</button>`}</div>
 <p class="dnote"><small>Les achats sont enregistrés sur cet appareil uniquement (pas de serveur).</small></p>`}
function askBuy(id){const it=shop().items.find(x=>x.id==id),c=it&&cById(it.cid);if(!c||it.sold)return draw();
 $("#ov").innerHTML=`<div class="ov" onclick="if(event.target==this)this.remove()"><div class="buyc flip">${card(c,{big:1})}<div class="panel"><b>Acheter « ${esc(c.name)} » ?</b><div class="bline"><span>Prix</span><b>🪙 ${fmtN(it.price)}</b></div><div class="bline"><span>Solde après achat</span><b>🪙 ${fmtN(S.coins-it.price)}</b></div><div class="r2b"><button class="btn" onclick="$('#ov').innerHTML=''">Annuler</button><button class="btn glow" id="bbtn" onclick="buy('${it.id}')">Acheter</button></div></div></div></div>`;tilt($("#ov"))}
// Transaction : toutes les vérifications avant toute modification ; l'offre est marquée vendue dans la même opération.
function buy(id){const b=$("#bbtn");if(b)b.disabled=true;const sh=shop(),it=sh.items.find(x=>x.id==id),c=it&&cById(it.cid);
 let err=!it||!c?"Cette offre n’existe plus.":it.sold?"Cette carte a déjà été achetée.":S.coins<it.price?"Solde insuffisant.":"";
 if(err){$("#ov").innerHTML="";draw();return toast(err,1)}
 it.sold=1;spend(it.price,`Achat : ${c.name}`);gain(c,"shop");ev("buy");save();coinsUI();
 $("#ov").innerHTML="";burst();draw();toast(`✦ « ${c.name} » ajoutée à ta collection`)}
function buyTkt(el){if(el)el.disabled=true;const sh=shop();if(sh.tkt)return draw();if(!spend(TKT_PRICE,`Achat : ${ITEMS.pt.n}`)){draw();return toast("Solde insuffisant.",1)}sh.tkt=1;giveItem("pt");save();coinsUI();draw();toast(`${ITEMS.pt.i} ${ITEMS.pt.n} ajouté à ton inventaire`)}
function vSell(){const l=S.cards.filter(c=>(S.own[c.id]||0)>1).sort((a,b)=>b.rarity-a.rarity);
 return`<p class="shnote"><small>Seuls les doublons se revendent : tu gardes toujours au moins 1 exemplaire. Rachat à ${SELL*100} % du prix boutique.</small></p>${l.length?`<div class="shgrid">${l.map(c=>`<div class="shit">${card(c,{cnt:1})}<div class="shinfo"><b>${esc(c.name)}</b><span>${rIc(c.rarity)} ${R[c.rarity].n}</span><small>${S.own[c.id]-1} doublon${S.own[c.id]>2?"s":""}</small></div><button class="btn pri" onclick="sell('${c.id}',this)">Revendre +🪙 ${Math.round(PRICE[c.rarity]*SELL)}</button></div>`).join("")}</div>`:`<div class="empty"><div class="ic">♻</div><h2>Aucun doublon</h2><p>Ouvre des boosters ou fais des pioches miracles pour en obtenir.</p></div>`}`}
function sell(id,el){if(el)el.disabled=true;const c=cById(id);if(!c||(S.own[id]||0)<2){draw();return toast("Plus de doublon à revendre.",1)}S.own[id]--;const v=Math.round(PRICE[c.rarity]*SELL);earn(v,`Revente : ${c.name}`);save();coinsUI();draw();toast(`+${v} 🪙 · « ${c.name} » revendue`)}
function vLog(){return S.tx.length?`<div class="panel txl">${S.tx.map(t=>`<div class="tx"><span><b>${esc(t.l)}</b><small>${new Date(t.t).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"})}</small></span>${t.a?`<b class="${t.a>0?"pos":"neg"}">${t.a>0?"+":"−"}${fmtN(Math.abs(t.a))} 🪙</b>`:"<b>🎁</b>"}</div>`).join("")}</div>`:`<div class="empty"><div class="ic">🧾</div><h2>Aucune transaction</h2><p>Tes achats, ventes et récompenses apparaîtront ici.</p></div>`}
VIEW=vShop;start();
