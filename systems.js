// =====================================================================
// SYSTÈMES DE JEU partagés par toutes les pages (chargé après core.js)
//  - gains / dépenses de pièces, ajout de cartes à la collection
//  - inventaire d'objets (tickets)
//  - journal des transactions
//  - défis hebdomadaires (progression branchée sur les événements du jeu)
// Données persistées dans S (localStorage "ftcg"), comme le reste du jeu.
// =====================================================================
S.inv=Object.assign({bt:0,pt:0},S.inv||{});S.tx=Array.isArray(S.tx)?S.tx:[];

const ITEMS={bt:{n:"Ticket booster",i:"🎟",d:"Ouvre gratuitement un paquet du booster de ton choix"},pt:{n:"Ticket de pioche",i:"🔮",d:"Une pioche miracle sans dépenser d’énergie"}};
const PRICE=[40,80,180,400,900,2000];           // prix boutique par rareté
const fmtN=n=>Number(n).toLocaleString("fr-FR");

/* ---------- journal ---------- */
function logTx(k,l,a){S.tx.unshift({t:Date.now(),k,l,a:a||0});if(S.tx.length>120)S.tx.length=120}

/* ---------- monnaie, objets, cartes ---------- */
function spend(n,why){n=Math.round(n);if(!(n>0)||S.coins<n)return false;S.coins-=n;if(why)logTx("spend",why,-n);ev("spend",{n});return true}
function earn(n,why){n=Math.round(n);if(!(n>0))return;S.coins+=n;if(why)logTx("earn",why,n)}
function gain(c,src){const nw=!S.own[c.id];S.own[c.id]=(S.own[c.id]||0)+1;ev("card",{c,nw,src});return nw}
function giveItem(k,n=1){S.inv[k]=(S.inv[k]||0)+n}
function useItem(k){if(!(S.inv[k]>0))return false;S.inv[k]--;return true}
const coinsUI=()=>{const e=$("#coins");if(e)e.textContent=fmtN(S.coins)};

/* ---------- défis hebdomadaires ---------- */
function weekStart(d=new Date()){const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x}
const dKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const weekKey=()=>dKey(weekStart());
const weekEnd=()=>{const w=weekStart();w.setDate(w.getDate()+7);return w};
function left(ms){ms=Math.max(0,ms);const d=Math.floor(ms/864e5),h=Math.floor(ms/36e5)%24,m=Math.floor(ms/6e4)%60;return d?`${d} j ${h} h`:h?`${h} h ${String(m).padStart(2,"0")} min`:`${m} min`}
function seeded(str){let h=1779033703^str.length;for(let i=0;i<str.length;i++){h=Math.imul(h^str.charCodeAt(i),3432918353);h=h<<13|h>>>19}return()=>{h=Math.imul(h^h>>>16,2246822507);h=Math.imul(h^h>>>13,3266489909);return((h^=h>>>16)>>>0)/4294967296}}

// Modèles. on = événement écouté ; f = filtre ; amt = progresse de e.n au lieu de 1 ; need = conditions pour être tiré au sort.
const DEF={
 open:{ic:"📦",t:"Grand déballage",d:g=>`Ouvre ${g} paquets de boosters`,g:[5,8],on:"open",amt:1,r:{c:150},need:()=>S.boosters.length>0},
 win:{ic:"⚔",t:"Champion de la semaine",d:g=>`Remporte ${g} combats avec ton champion`,g:[3,5],on:"win",r:{bt:1},need:()=>S.cards.length>=2},
 type:{ic:"✴",t:"Maître élémentaire",d:(g,p)=>`Remporte ${g} combat${g>1?"s":""} avec un champion de type ${TYPES[p].s} ${TYPES[p].n}`,g:[1,2],on:"win",f:(e,p)=>e.c.type==p,r:{c:200},param:()=>Object.keys(TYPES).filter(t=>S.cards.some(c=>c.type==t))},
 fam:{ic:"👪",t:"Esprit de famille",d:(g,p)=>`Remporte ${g} combat avec un champion de la famille « ${esc((S.fam.find(f=>f.id==p)||{name:"supprimée"}).name)} »`,g:[1,1],on:"win",f:(e,p)=>e.c.fam==p,r:{bt:1},param:()=>S.fam.filter(f=>S.cards.some(c=>c.fam==f.id)).map(f=>f.id)},
 rare:{ic:"💎",t:"Chasseur de raretés",d:g=>`Obtiens ${g} carte${g>1?"s":""} Rare ou mieux`,g:[1,3],on:"card",f:e=>e.c.rarity>=2,r:{card:2},need:()=>S.cards.some(c=>c.rarity>=2)},
 epic:{ic:"🌟",t:"Coup de chance",d:()=>`Obtiens une carte Épique ou mieux`,g:[1,1],on:"card",f:e=>e.c.rarity>=3,r:{c:300},need:()=>S.cards.some(c=>c.rarity>=3)},
 nouv:{ic:"🗂",t:"Collectionneur",d:g=>`Obtiens ${g} cartes que tu ne possédais pas encore`,g:[2,4],on:"card",f:e=>e.nw,r:{pt:1},need:()=>S.cards.filter(c=>!S.own[c.id]).length>=2},
 pioche:{ic:"🔮",t:"Main innocente",d:g=>`Fais ${g} pioches miracles`,g:[2,3],on:"pioche",r:{c:120},need:()=>S.cards.length>=3},
 buy:{ic:"🛒",t:"Bon client",d:g=>`Achète ${g} carte${g>1?"s":""} à la Boutique`,g:[1,2],on:"buy",r:{pt:1},need:()=>S.cards.length>0},
 spend:{ic:"🪙",t:"Grand dépensier",d:g=>`Dépense ${fmtN(g)} pièces`,g:[4,8],gm:100,on:"spend",amt:1,r:{bt:1}}
};
function genWeek(key,prev=[]){const rnd=seeded(key+"|defis-v1"),ks=Object.keys(DEF).sort(()=>rnd()-.5),list=[...prev];
 for(const k of ks){if(list.length>=5)break;if(list.some(x=>x.k==k))continue;const T=DEF[k];let p=null;
  if(T.param){const o=T.param();if(!o.length)continue;p=o[Math.floor(rnd()*o.length)]}else if(T.need&&!T.need())continue;
  if(T.on=="win"&&list.filter(y=>DEF[y.k].on=="win").length>=2)continue; // au plus 2 défis de combat
  const g=(T.g[0]+Math.floor(rnd()*(T.g[1]-T.g[0]+1)))*(T.gm||1);list.push({id:key+"-"+k,k,p,g,v:0,cl:0})}
 return{key,list}}
// Même semaine : la liste est conservée ; si elle est incomplète (jeu encore vide en début de semaine), elle est complétée sans rien effacer.
function ensureWeek(){const k=weekKey();if(!S.wk||S.wk.key!==k||!Array.isArray(S.wk.list)){S.wk=genWeek(k);save()}else if(S.wk.list.length<5){const n=genWeek(k,S.wk.list);if(n.list.length>S.wk.list.length){S.wk=n;save()}}return S.wk}
// Point d'entrée unique : chaque action du jeu signale un événement ici.
function ev(on,e={}){ensureWeek();let ch=0;S.wk.list.forEach(x=>{const T=DEF[x.k];if(!T||T.on!=on||x.cl||x.v>=x.g)return;if(T.f&&!T.f(e,x.p))return;x.v=Math.min(x.g,x.v+(T.amt?(e.n||1):1));ch=1;if(x.v>=x.g)setTimeout(()=>toast(`🏅 Défi accompli : ${T.t} — récompense à récupérer !`),400)});if(ch)save()}
const defReady=()=>ensureWeek().list.filter(x=>x.v>=x.g&&!x.cl).length;
const rText=r=>r.c?`${fmtN(r.c)} 🪙`:r.bt?`${r.bt} ${ITEMS.bt.i} ${ITEMS.bt.n}`:r.pt?`${r.pt} ${ITEMS.pt.i} ${ITEMS.pt.n}`:r.card?`1 carte ${R[r.card].n} ou mieux`:"";
// Récupération : vérifie l'état, verrouille AVANT de donner (impossible de réclamer deux fois)
function claim(id){const x=ensureWeek().list.find(y=>y.id==id);if(!x||x.cl||x.v<x.g)return null;const T=DEF[x.k],r=T.r;x.cl=1;let msg=rText(r),card=null;
 if(r.c)earn(r.c,"Défi : "+T.t);
 if(r.bt)giveItem("bt",r.bt);if(r.pt)giveItem("pt",r.pt);
 if(r.card){let l=S.cards.filter(c=>c.rarity>=r.card);if(!l.length&&S.cards.length){const m=Math.max(...S.cards.map(c=>c.rarity));l=S.cards.filter(c=>c.rarity==m)}
  if(l.length){card=l[rnd(l.length)];gain(card,"defi");msg=`la carte « ${card.name} »`}else{earn(200,"Défi : "+T.t+" (aucune carte disponible)");msg="200 🪙 (aucune carte disponible dans le jeu)"}}
 if(!r.c)logTx("reward",`Défi : ${T.t} → ${msg}`,0);save();return{msg,card}}

/* ---------- énergie des pioches miracles (rechargement dans le temps, persistant) ---------- */
const PIO={max:3,per:4*36e5,slot:12*36e5};
function pioState(){const p=S.pio=S.pio||{};const now=Date.now();if(typeof p.e!="number"){p.e=PIO.max;p.t=now}
 if(p.e>=PIO.max)p.t=now;else{const k=Math.floor((now-p.t)/PIO.per);if(k>0){p.e=Math.min(PIO.max,p.e+k);p.t=p.e>=PIO.max?now:p.t+k*PIO.per}}return p}
const pioEnergy=()=>pioState().e;

/* ---------- éléments d'interface partagés par les sous-pages de Boosters ---------- */
const backB=()=>`<a class="back dark" href="booster.html">‹ Retour aux boosters</a>`;
