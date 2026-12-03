// CONNEXION · CRÉATION DE COMPTE · RÉCUPÉRATION — dialogue avec server.js (/api/*)
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const qs=new URLSearchParams(location.search),next=/^[a-z0-9-]+\.html(\?[A-Za-z0-9=&_.%-]*)?$/i.test(qs.get("next")||"")?qs.get("next"):"booster.html";
const GHERR={denied:"Autorisation refusée sur GitHub. Tu peux réessayer ou utiliser un mot de passe.",state:"La connexion GitHub a expiré ou a été interrompue. Réessaie.",config:"La connexion GitHub n’est pas configurée sur ce serveur.",exchange:"GitHub n’a pas validé la connexion. Réessaie dans un instant.",failed:"Connexion GitHub impossible. Réessaie.",rate:"Trop de tentatives. Réessaie dans quelques minutes."};
let ghBusy=0,mode=qs.get("mode")||"login",msg=qs.get("expired")?{t:"Ta session a expiré. Reconnecte-toi.",k:"info"}:qs.get("gherror")?{t:GHERR[qs.get("gherror")]||GHERR.failed}:null,errs={},busy=0,code="",v={id:"",pseudo:"",email:"",claim:1};
const H={"Content-Type":"application/json","X-FTCG":"1"};
async function api(u,b){try{const r=await fetch(u,{method:"POST",headers:H,credentials:"same-origin",body:JSON.stringify(b)});let j={};try{j=await r.json()}catch(e){}return{ok:r.ok,status:r.status,j}}catch(e){return{ok:false,status:0,j:{error:"Serveur injoignable. Vérifie ta connexion et que le serveur est lancé."}}}}
const legacy=()=>{try{const o=JSON.parse(localStorage.getItem("ftcg"));return o&&Array.isArray(o.cards)&&(o.cards.length||o.coins!=null)?o:null}catch(e){return null}};

/* Migration : les données d'avant les comptes sont attribuées au 1er compte qui les réclame (copie conservée) */
async function copyIDB(from,to){if(indexedDB.databases){const l=await indexedDB.databases();if(!l.some(d=>d.name===from))return}
 const src=await new Promise(ok=>{const r=indexedDB.open(from);r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)});if(!src)return;
 if(!src.objectStoreNames.contains("img")){src.close();return}
 const all=await new Promise(ok=>{const t=src.transaction("img","readonly"),s=t.objectStore("img"),k=s.getAllKeys(),vv=s.getAll();t.oncomplete=()=>ok({k:k.result,v:vv.result});t.onerror=()=>ok(null)});src.close();if(!all||!all.k.length)return;
 const dst=await new Promise((ok,ko)=>{const r=indexedDB.open(to,1);r.onupgradeneeded=()=>r.result.createObjectStore("img");r.onsuccess=()=>ok(r.result);r.onerror=()=>ko(r.error)});
 await new Promise(ok=>{const t=dst.transaction("img","readwrite"),s=t.objectStore("img");all.k.forEach((k,i)=>{if(!/^art-/.test(k))return;s.put(all.v[i],k)});t.oncomplete=t.onerror=ok});dst.close()}
async function claim(uid){const raw=localStorage.getItem("ftcg");if(!raw)return;
 localStorage.setItem("ftcg:"+uid,raw);localStorage.setItem("ftcg_ts:"+uid,String(Date.now()));localStorage.setItem("ftcg_backup_pre_accounts",raw);
 try{await copyIDB("ftcg-media","ftcg-media-"+uid)}catch(e){console.warn("Images non migrées",e)}localStorage.removeItem("ftcg")}
const enter=(u)=>{localStorage.setItem("ftcg_uid",u.id);localStorage.setItem("ftcg_pseudo",u.pseudo);localStorage.setItem("ftcg_avatar",u.avatar||"");location.replace(next)};

/* ---------- vues ---------- */
const fld=(id,lab,type,val,ph,ac)=>`<label class="fl ${errs[id]?"bad":""}"><span>${lab}</span><input id="${id}" type="${type}" value="${esc(val)}" placeholder="${ph||""}" autocomplete="${ac||"off"}" ${type=="email"?'inputmode="email" autocapitalize="none" spellcheck="false"':""} ${id=="id"||id=="pseudo"?'autocapitalize="none" spellcheck="false"':""}>${errs[id]?`<em>${esc(errs[id])}</em>`:""}</label>`;
const pwf=(id,lab,ac)=>`<label class="fl ${errs[id]?"bad":""}"><span>${lab}</span><div class="pwr"><input id="${id}" type="password" autocomplete="${ac}" placeholder="••••••••"><button type="button" class="eye" aria-label="Afficher le mot de passe" onclick="eye('${id}',this)">👁</button></div>${errs[id]?`<em>${esc(errs[id])}</em>`:""}</label>`;
function eye(id,b){const i=$("#"+id);i.type=i.type=="password"?"text":"password";b.classList.toggle("on",i.type=="text")}
const brand=`<div class="brand"><img src="assets/etoile-filante.png" alt=""><div><h1>FRIENDS TCG</h1><small>Collectionne · Combats · Amis</small></div><img src="assets/etoile.png" alt=""></div>`;
const GHI=`<svg viewBox="0 0 16 16" aria-hidden="true" width="22" height="22" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>`;
function ghStart(){if(ghBusy)return;const c=$("#ghclaim");if(c&&c.checked&&legacy())localStorage.setItem("ftcg_claim","1");else localStorage.removeItem("ftcg_claim");ghBusy=1;msg=null;render();location.href="/api/auth/github/start?next="+encodeURIComponent(next)}
const ghBlock=()=>`<button type="button" class="ghb" onclick="ghStart()" ${ghBusy?"disabled":""}>${ghBusy?'<span class="spin sm"></span>Redirection vers GitHub…':GHI+"Continuer avec GitHub"}</button>${legacy()?`<label class="ck gck"><input type="checkbox" id="ghclaim" checked> <span>Si c’est une première connexion, récupérer la progression présente sur cet appareil (${legacy().cards.length} carte${legacy().cards.length>1?"s":""})</span></label>`:""}<div class="or"><span>ou avec un mot de passe</span></div>`;
const alertB=()=>msg?`<div class="amsg ${msg.k||"err"}" role="alert">${esc(msg.t)}</div>`:"";
function body(){
 if(mode=="code")return`<h2>Ton code de récupération</h2><p class="lead">Note-le <b>maintenant</b> et garde-le précieusement : c’est le seul moyen de retrouver ton compte si tu oublies ton mot de passe. Il ne sera plus affiché.</p><div class="codebox" id="cd">${esc(code)}</div><div class="r2b"><button class="btn" onclick="navigator.clipboard&&navigator.clipboard.writeText(code).then(()=>{msg={t:'Code copié.',k:'ok'};render()},()=>{})">📋 Copier</button><button class="btn glow main" onclick="go()">J’ai noté mon code</button></div>${alertB()}`;
 if(mode=="recover")return`<h2>Mot de passe oublié</h2><p class="lead">Saisis ton e-mail, ton code de récupération et un nouveau mot de passe.</p><form id="f" novalidate>${fld("email","Adresse e-mail","email",v.email,"toi@exemple.fr","email")}${fld("code","Code de récupération","text","","XXXX-XXXX-XXXX-XXXX","off")}${pwf("password","Nouveau mot de passe","new-password")}${alertB()}<button class="btn glow big" ${busy?"disabled":""}>${busy?"…":"Réinitialiser"}</button></form><button class="lnk" onclick="to('login')">‹ Retour à la connexion</button>`;
 if(mode=="register")return`<form id="f" novalidate>${fld("pseudo","Pseudonyme","text",v.pseudo,"3 à 20 caractères","username")}${fld("email","Adresse e-mail","email",v.email,"toi@exemple.fr","email")}${pwf("password","Mot de passe","new-password")}${pwf("password2","Confirmer le mot de passe","new-password")}<p class="hint">8 caractères minimum, avec au moins une lettre et un chiffre.</p>${legacy()?`<label class="ck"><input type="checkbox" id="claim" ${v.claim?"checked":""}> <span>Récupérer la progression déjà présente sur cet appareil (${legacy().cards.length} carte${legacy().cards.length>1?"s":""}, ${legacy().coins??0} 🪙)</span></label>`:""}${alertB()}<button class="btn glow big" ${busy?"disabled":""}>${busy?"Création…":"Créer mon compte"}</button></form>`;
 return`<form id="f" novalidate>${fld("id","Pseudonyme ou e-mail","text",v.id,"ton pseudo","username")}${pwf("password","Mot de passe","current-password")}${alertB()}<button class="btn glow big" ${busy?"disabled":""}>${busy?"Connexion…":"Se connecter"}</button></form><button class="lnk" onclick="to('recover')">Mot de passe oublié ?</button>`}
function render(){const t=mode=="login"||mode=="register";
 $("#m").innerHTML=`${brand}<section class="apan">${t?ghBlock():""}${t?`<div class="seg"><button class="${mode=="login"?"on":""}" onclick="to('login')">Connexion</button><button class="${mode=="register"?"on":""}" onclick="to('register')">Créer un compte</button></div>`:""}<div class="abody">${body()}</div></section><p class="afoot">Tes données sont rattachées à ton compte et protégées par le serveur.</p>`;
 const f=$("#f");if(f)f.onsubmit=submit;if(mode=="login"&&!msg&&!errs.id)setTimeout(()=>{const i=$("#id");i&&i.focus()},50)}
const to=m=>{mode=m;msg=null;errs={};render()};
function read(){["id","pseudo","email"].forEach(k=>{const e=$("#"+k);if(e)v[k]=e.value});const c=$("#claim");if(c)v.claim=c.checked?1:0}
async function submit(e){e.preventDefault();if(busy)return;read();errs={};msg=null;const val=k=>($("#"+k)||{}).value||"";
 if(mode=="login"){const pw=val("password");if(!v.id.trim())errs.id="Saisis ton pseudonyme ou ton e-mail.";if(!pw)errs.password="Saisis ton mot de passe.";if(Object.keys(errs).length)return render();
  busy=1;render();const r=await api("/api/login",{id:v.id,password:pw});busy=0;
  if(!r.ok){msg={t:r.j.error||"Connexion impossible."};return render()}return enter(r.j.user)}
 if(mode=="register"){const p=val("password");
  if(!v.pseudo.trim())errs.pseudo="Choisis un pseudonyme.";else if(!/^[\p{L}\p{N}_.-]{3,20}$/u.test(v.pseudo.trim()))errs.pseudo="3 à 20 caractères : lettres, chiffres, _ . -";
  if(!v.email.trim())errs.email="Saisis ton adresse e-mail.";else if(!/^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/.test(v.email.trim()))errs.email="Adresse e-mail invalide.";
  if(!p)errs.password="Choisis un mot de passe.";else if(p.length<8)errs.password="8 caractères minimum.";else if(!/\p{L}/u.test(p)||!/\d/.test(p))errs.password="Au moins une lettre et un chiffre.";
  if(!errs.password&&p!==val("password2"))errs.password2="Les mots de passe ne correspondent pas.";if(!val("password2")&&!errs.password2)errs.password2="Confirme ton mot de passe.";
  if(Object.keys(errs).length)return render();
  busy=1;render();const r=await api("/api/register",{pseudo:v.pseudo,email:v.email,password:p});busy=0;
  if(!r.ok){if(r.j.field)errs[r.j.field]=r.j.error;else msg={t:r.j.error||"Création impossible."};return render()}
  if(v.claim&&legacy())await claim(r.j.user.id);localStorage.setItem("ftcg_uid",r.j.user.id);localStorage.setItem("ftcg_pseudo",r.j.user.pseudo);code=r.j.recoveryCode;mode="code";return render()}
 if(mode=="recover"){const p=val("password"),cd=val("code");if(!v.email.trim())errs.email="Saisis ton adresse e-mail.";if(!cd.trim())errs.code="Saisis ton code de récupération.";if(!p)errs.password="Choisis un nouveau mot de passe.";if(Object.keys(errs).length)return render();
  busy=1;render();const r=await api("/api/recover",{email:v.email,code:cd,password:p});busy=0;
  if(!r.ok){if(r.j.field)errs[r.j.field]=r.j.error;else msg={t:r.j.error||"Récupération impossible."};return render()}
  code=r.j.recoveryCode;localStorage.removeItem("ftcg_uid");mode="code2";msg={t:"Mot de passe modifié. Voici ton NOUVEAU code de récupération (l’ancien n’est plus valable).",k:"ok"};mode="code";window.go=()=>{mode="login";code="";msg={t:"Tu peux te connecter avec ton nouveau mot de passe.",k:"ok"};render()};return render()}}
function go(){location.replace(next)}
// déjà connecté ? (session valide) → direct au jeu
addEventListener("pageshow",e=>{if(e.persisted&&ghBusy){ghBusy=0;render()}});
// retour de GitHub : le serveur a déjà ouvert la session (cookie) ; on récupère le compte et, pour un NOUVEAU compte, la progression locale éventuelle
(async()=>{if(qs.get("gh")){render();const r=await fetch("/api/me",{credentials:"same-origin",headers:{"X-FTCG":"1"}});
  if(!r.ok){msg={t:GHERR.failed};return render()}const u=(await r.json()).user;
  if(qs.get("gh")==="new"&&localStorage.getItem("ftcg_claim")==="1"&&legacy()){localStorage.setItem("ftcg_uid",u.id);await claim(u.id)}
  localStorage.removeItem("ftcg_claim");return enter(u)}
 render();if(qs.get("expired")||qs.get("gherror"))return;try{const r=await fetch("/api/me",{credentials:"same-origin",headers:{"X-FTCG":"1"}});if(r.ok){const j=await r.json();enter(j.user)}}catch(e){}})();
