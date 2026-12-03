// PIOCHES MIRACLES
// Règles : 3 propositions (classique, par type, chanceuse) composées de vraies cartes du jeu.
// Une pioche coûte de l'énergie (⚡ max 3, +1 toutes les 4 h) ou un ticket de pioche.
// Au lancement, l'ordre des cartes est mélangé ET enregistré : recharger la page reprend la même pioche
// (impossible de relancer le tirage). Chaque position a la même chance (1/n).
const PW=[55,28,11,4.5,1.3,.2],LUCK=[20,26,26,17,8,3];
function wdraw(list,w,n){const out=[],L=[...list];while(out.length<n&&L.length){const cnt=R.map((_,i)=>L.filter(c=>c.rarity==i).length),ws=L.map(c=>(w[c.rarity]||0)/cnt[c.rarity]);let x=Math.random()*ws.reduce((a,v)=>a+v,0),i=0;for(;i<L.length-1;i++){x-=ws[i];if(x<0)break}out.push(L.splice(i,1)[0])}return out}
function mkOffer(kind){let L=S.cards,lab="Pioche classique",ic="✦",cost=1,w=PW,c="#7c5cff",d="Toutes les cartes du jeu";
 if(kind=="type"){const ts=Object.keys(TYPES).filter(t=>S.cards.filter(x=>x.type==t).length>=3);if(!ts.length)return null;const t=ts[rnd(ts.length)];L=S.cards.filter(x=>x.type==t);lab=`Pioche ${TYPES[t].n}`;ic=TYPES[t].s;c=TYPES[t].c;d=`Uniquement des cartes ${TYPES[t].s} ${TYPES[t].n}`}
 if(kind=="luck"){if(!S.cards.some(x=>x.rarity>=2))return null;lab="Pioche chanceuse";ic="🍀";cost=2;w=LUCK;c="#e8a82a";d="Au moins une carte Rare ou mieux"}
 const n=Math.min(5,L.length);if(n<3)return null;const cards=wdraw(L,w,n);
 if(kind=="luck"&&!cards.some(x=>x.rarity>=2)){const rr=L.filter(x=>x.rarity>=2&&!cards.includes(x));cards[cards.length-1]=rr[rnd(rr.length)]}
 return{id:"o"+Date.now().toString(36)+rnd(1e6),kind,lab,ic,c,d,cost,cards:cards.map(x=>x.id)}}
const valid=o=>o&&o.cards.filter(id=>S.cards.some(c=>c.id==id)).length==o.cards.length;
function offers(){const p=pioState(),slot=Math.floor(Date.now()/PIO.slot);if(p.slot!==slot){p.slot=slot;p.offers=[]}
 p.offers=(p.offers||[]).filter(valid);["classic","type","luck"].forEach(k=>{if(!p.offers.some(o=>o.kind==k)){const o=mkOffer(k);if(o)p.offers.push(o)}});
 p.offers.sort((a,b)=>["classic","type","luck"].indexOf(a.kind)-["classic","type","luck"].indexOf(b.kind));return p.offers}
const cById=id=>S.cards.find(c=>c.id==id);

function vPio(){const p=pioState(),O=offers(),nx=p.e<PIO.max?left(p.t+PIO.per-Date.now()):"";save();
return`${backB()}<div class="shead q-pio"><span class="shi">🔮</span><div><h2>Pioches miracles</h2><small>Une carte cachée parmi celles proposées : choisis bien !</small></div></div>
<div class="energy"><div class="en">${[...Array(PIO.max)].map((_,i)=>`<i class="${i<p.e?"on":""}">⚡</i>`).join("")}</div><small>${p.e<PIO.max?`+1 énergie dans <b>${nx}</b>`:"Énergie au maximum"}</small>${S.inv.pt?`<span class="tkc">${ITEMS.pt.i} ×${S.inv.pt}</span>`:""}</div>
${O.length?O.map(oItem).join(""):`<div class="empty"><div class="ic">🔮</div><h2>Pas encore de pioche</h2><p>Il faut au moins 3 cartes dans le jeu pour proposer une pioche miracle.</p><a class="btn glow" href="creer-cartes.html?v=card">Créer des cartes</a></div>`}
${O.length?`<p class="dnote"><small>Nouvelles propositions dans ${left((Math.floor(Date.now()/PIO.slot)+1)*PIO.slot-Date.now())}. Chaque carte cachée a la même chance d’être choisie.</small></p>`:""}`}
function oItem(o){const p=pioState(),canE=p.e>=o.cost,canT=!canE&&S.inv.pt>0;
return`<section class="woff" style="--c:${o.c}"><div class="woh"><span class="woi">${o.ic}</span><div><b>${esc(o.lab)}</b><small>${o.d} · ${o.cards.length} cartes</small></div></div><div class="wrow">${o.cards.map(id=>`<div class="wmini">${card(cById(id))}</div>`).join("")}</div><button class="btn glow wgo" ${canE||canT?"":"disabled"} onclick="startPick('${o.id}')">${canT?`Piocher avec ${ITEMS.pt.i}`:`Piocher <small>${"⚡".repeat(o.cost)}</small>`}</button></section>`}

function startPick(id){const p=pioState();if(p.cur)return pickUI(true);const o=(p.offers||[]).find(x=>x.id==id);if(!o||!valid(o))return draw();
 if(p.e>=o.cost){if(p.e>=PIO.max)p.t=Date.now();p.e-=o.cost}else if(!useItem("pt"))return toast("Pas assez d’énergie.",1);else logTx("item",`${ITEMS.pt.n} utilisé`,0);
 const order=[...o.cards];for(let i=order.length-1;i>0;i--){const j=rnd(i+1);[order[i],order[j]]=[order[j],order[i]]}
 p.cur={lab:o.lab,c:o.c,show:o.cards,order};p.offers=p.offers.filter(x=>x!==o);save();pickUI(false)}
const back=()=>`<div class="card back"><div class="bk">✦</div></div>`;
function pickUI(resume){const cu=pioState().cur;if(!cu)return;const n=cu.order.length;
 $("#ov").innerHTML=`<div class="ov lt wov" style="--c:${cu.c}"><div class="wstage"><h3>${esc(cu.lab)}</h3><p id="wh">${resume?"Reprends ta pioche : choisis une carte !":"Mémorise les cartes…"}</p><div class="wz" id="wz">${(resume?cu.order:cu.show).map((id,j)=>`<div class="ws" data-j="${j}">${resume?back():card(cById(id))}</div>`).join("")}</div><div class="revbar"><button class="btn glow" id="wdone" style="display:none" onclick="$('#ov').innerHTML='';draw()">Terminer</button></div></div></div>`;
 const S_=[...document.querySelectorAll("#wz .ws")],arm=()=>{$("#wh").textContent="Choisis une carte !";S_.forEach(e=>{e.classList.add("pickable");e.onclick=()=>choose(+e.dataset.j)})};
 if(resume)return arm();
 setTimeout(()=>{S_.forEach((e,j)=>setTimeout(()=>{e.innerHTML=back();e.classList.remove("flip");void e.offsetWidth;e.classList.add("flip")},j*90));$("#wh").textContent="On mélange…"},1700);
 setTimeout(()=>{const z=$("#wz").getBoundingClientRect(),cx=z.left+z.width/2,cy=z.top+z.height/2;S_.forEach(e=>{const r=e.getBoundingClientRect();e.style.transform=`translate(${cx-r.left-r.width/2}px,${cy-r.top-r.height/2}px) rotate(${rnd(16)-8}deg)`})},1700+n*90+500);
 setTimeout(()=>S_.forEach(e=>e.classList.add("shuf")),1700+n*90+1100);
 setTimeout(()=>{S_.forEach(e=>{e.classList.remove("shuf");e.style.transform=""});setTimeout(arm,550)},1700+n*90+2300)}
function choose(j){const p=pioState(),cu=p.cur;if(!cu)return;const c=cById(cu.order[j]);
 p.cur=null;S.pio.last=Date.now();
 if(!c){save();toast("Cette carte n’existe plus : pioche annulée, énergie rendue.",1);p.e=Math.min(PIO.max,p.e+1);$("#ov").innerHTML="";return draw()}
 const nw=gain(c,"pioche");ev("pioche");logTx("pioche",`Pioche miracle : ${c.name}`,0);save();
 const S_=[...document.querySelectorAll("#wz .ws")];S_.forEach(e=>{e.onclick=null;e.classList.remove("pickable")});
 const me=S_[j];me.classList.remove("flip");void me.offsetWidth;me.className="ws won flip fx"+c.rarity;me.innerHTML=card(c);tilt(me);
 if(c.rarity>=3){document.body.classList.add("flash");setTimeout(()=>document.body.classList.remove("flash"),1000)}if(c.rarity>=4)burst();
 $("#wh").innerHTML=`Tu obtiens <b>${esc(c.name)}</b> ${rIc(c.rarity)}${nw?" · nouvelle carte !":""}`;
 setTimeout(()=>{S_.forEach((e,k)=>{if(k==j)return;e.classList.remove("flip");void e.offsetWidth;e.classList.add("flip","missed");e.innerHTML=card(cById(cu.order[k]))});$("#wdone").style.display=""},1100)}

VIEW=vPio;AFTER=()=>{if(pioState().cur&&!$("#ov .wov"))pickUI(true)};start();
setInterval(()=>{if(!$("#ov").innerHTML)draw()},60000);
