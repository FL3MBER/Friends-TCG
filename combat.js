// COMBATS
function vF(){const mine=S.cards.filter(c=>S.own[c.id]);return`<p><small>Types : 🔥>🌿>💧>🔥 · 🐉 fort contre 🔥💧🌿 · 🌑 fort contre 🐉 · 🔥 fort contre 🌑</small></p><p>Choisis 2 cartes que tu possèdes (${fsel.length}/2).</p><div class="grid" id="pickg">${mine.map(c=>`<div class="${fsel.includes(c.id)?"sel":""}" data-p="${c.id}">${card(c)}</div>`).join("")||`<div class="empty" style="grid-column:1/-1"><div class="ic">⚔</div><h2>Aucun combattant</h2><p>Ouvre des boosters pour obtenir des cartes.</p></div>`}</div><div class="fbar"><button class="btn pri big" ${fsel.length<2?"disabled":""} onclick="fight()">⚔ Combattre${fsel.length<2?` (${fsel.length}/2)`:""}</button></div><div id="fight"></div><p><small>${S.hf.length} combats · ${S.hf.slice(-3).reverse().map(esc).join(" · ")}</small></p>`}
function fbind(){document.querySelectorAll("[data-p]").forEach(e=>e.onclick=()=>{const id=e.dataset.p;fsel=fsel.includes(id)?fsel.filter(x=>x!=id):fsel.length<2?[...fsel,id]:[fsel[1],id];draw()})}
function mk(c){const b=R[c.rarity].b;return{c,hp:Math.round(c.hp*b),max:Math.round(c.hp*b),atk:c.atk*b,def:c.def*b,sh:c.ab=="bouclier"}}
function turn(a,d,L){let s="";if(a.c.ab=="soin"&&a.hp<a.max){const h=Math.round(a.max*.12);a.hp=Math.min(a.max,a.hp+h);L.push(`💚 ${a.c.name} se soigne de ${h}`)}
if(a.c.ab=="brulure"){d.hp-=5;L.push(`🔥 ${d.c.name} brûle (-5)`)}
if(d.hp<=0)return;if(d.c.ab=="esquive"&&Math.random()<.2){L.push(`💨 ${d.c.name} esquive !`);return}
const m=(TC[a.c.type]||{})[d.c.type]||1;let dm=Math.max(1,Math.round((a.atk*(.85+Math.random()*.3)-d.def*.5)*m));s=m>1?" Super efficace !":m<1?" Peu efficace…":"";if(a.c.ab=="crit"&&Math.random()<.25){dm*=2;s+=" CRITIQUE !"}if(d.sh){dm=Math.ceil(dm/2);d.sh=false;s+=" (bouclier)"}
d.hp-=dm;if(a.c.ab=="vol"){a.hp=Math.min(a.max,a.hp+Math.round(dm/2))}L.push(`⚔ ${a.c.name} inflige ${dm} à ${d.c.name}${s}`)}
function fight(){const A=mk(S.cards.find(c=>c.id==fsel[0])),B=mk(S.cards.find(c=>c.id==fsel[1])),steps=[];let[x,y]=A.atk>=B.atk?[A,B]:[B,A],t=0;
steps.push({L:["Combat engagé !"],a:A.hp,b:B.hp});while(A.hp>0&&B.hp>0&&t++<60){const L=[];turn(x,y,L);if(y.hp>0)turn(y,x,L);steps.push({L,a:Math.max(0,A.hp),b:Math.max(0,B.hp),hit:L.length?1:0})}
const w=A.hp>0?A:B;S.hf.push(`${A.c.name} vs ${B.c.name} → ${w.c.name}`);S.coins+=30;const mx=[A.max,B.max];
$("#fight").innerHTML=`<div class="fgrid"><div id="fa" class="fside">${card(A.c)}<div class="bar"><i id="ba" style="width:100%"></i></div><b class="hp" id="ta">${A.hp} PV</b></div><div class="vs">⚡</div><div id="fb" class="fside">${card(B.c)}<div class="bar"><i id="bb" style="width:100%"></i></div><b class="hp" id="tb">${B.hp} PV</b></div></div><div class="log panel" id="lg"></div><h2 id="win"></h2>`;$("#fight").scrollIntoView({behavior:"smooth",block:"start"});
let i=0;const iv=setInterval(()=>{const s=steps[i++];if(!s){clearInterval(iv);$("#win").textContent=`🏆 ${w.c.name} gagne ! (+30 🪙)`;$("#win").classList.add("flash");save();$("#coins").textContent="🪙 "+S.coins;return}
$("#lg").innerHTML+=s.L.map(l=>`<div>${l}</div>`).join("");$("#lg").scrollTop=1e9;$("#ba").style.width=s.a/mx[0]*100+"%";$("#bb").style.width=s.b/mx[1]*100+"%";$("#ta").textContent=s.a+" PV";$("#tb").textContent=s.b+" PV";
["fa","fb"].forEach(k=>{$("#"+k).classList.remove("fx")});void $("#fa").offsetWidth;if(s.hit){$("#fa").classList.add("fx");$("#fb").classList.add("fx")}},800)}

VIEW=vF;AFTER=fbind;draw();
