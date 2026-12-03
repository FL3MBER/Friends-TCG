// =====================================================================
// Client d'authentification — chargé en premier sur chaque page du jeu.
// La VRAIE protection est côté serveur (cookie de session HttpOnly + API /api/*).
// Ici : redirection vers la connexion, vérification de la session, synchronisation
// des données du compte (jeu + illustrations de boosters).
// Rien de sensible n'est stocké ici : seulement l'identifiant public du compte (indice d'affichage).
// =====================================================================
(function(){
 const ls=localStorage,uid=ls.getItem("ftcg_uid")||"",page=(location.pathname.split("/").pop()||"index.html")+location.search;
 const A=window.AUTH={uid,pseudo:ls.getItem("ftcg_pseudo")||"",avatar:/^https:\/\/avatars\.githubusercontent\.com\//.test(ls.getItem("ftcg_avatar")||"")?ls.getItem("ftcg_avatar"):"",key:"ftcg:"+uid,tsKey:"ftcg_ts:"+uid,lastKey:"ftcg_sync:"+uid,ok:!!uid};
 const safeNext=n=>/^[a-z0-9-]+\.html(\?[A-Za-z0-9=&_.%-]*)?$/i.test(n||"")?n:"booster.html";
 A.safeNext=safeNext;
 const toLogin=(exp)=>location.replace("login.html?"+(exp?"expired=1&":"")+"next="+encodeURIComponent(safeNext(page)));
 if(!uid){document.documentElement.style.visibility="hidden";toLogin(false);return}
 const H={"Content-Type":"application/json","X-FTCG":"1"};
 A.api=async(m,u,b)=>{let r;try{r=await fetch(u,{method:m,headers:H,credentials:"same-origin",body:b===undefined?undefined:JSON.stringify(b)})}catch(e){return{ok:false,status:0,off:true,j:null}}
  let j=null;try{j=await r.json()}catch(e){}if(r.status===401&&!/^\/api\/(login|register|recover)/.test(u))A.expired();return{ok:r.ok,status:r.status,j}};
 A.expired=()=>{ls.removeItem("ftcg_uid");ls.removeItem("ftcg_pseudo");ls.removeItem("ftcg_avatar");toLogin(true)};
 const lts=()=>+ls.getItem(A.tsKey)||0;
 // Appareil sans copie locale de ce compte (1re visite, après déconnexion) : on récupère la sauvegarde du serveur
 // AVANT que le jeu ne démarre (requête synchrone, rare et brève). Sans cela, une partie vierge écraserait la sauvegarde.
 if(!ls.getItem(A.key)){try{const x=new XMLHttpRequest();x.open("GET","/api/save",false);x.setRequestHeader("X-FTCG","1");x.send();
   if(x.status===401){A.expired();return}
   if(x.status===200){const j=JSON.parse(x.responseText);if(j&&j.data){ls.setItem(A.key,JSON.stringify(j.data));ls.setItem(A.tsKey,String(j.ts));ls.setItem(A.lastKey,String(j.ts))}}
   else A.noPull=true}catch(e){A.noPull=true}}
 A.touch=()=>{if(A.noPull)return;ls.setItem(A.tsKey,String(Date.now()));clearTimeout(A.t);A.t=setTimeout(A.push,900)};
 A.push=async()=>{const raw=ls.getItem(A.key);if(!raw)return false;const ts=lts()||Date.now();
  let r;try{r=await fetch("/api/save",{method:"PUT",headers:H,credentials:"same-origin",body:'{"ts":'+ts+',"data":'+raw+'}'})}catch(e){return false}
  if(r.status===401){A.expired();return false}if(r.ok){ls.setItem(A.lastKey,String(ts));return true}return false};
 A.pull=async()=>{const r=await A.api("GET","/api/save");if(!r.ok||!r.j||!r.j.data)return false;ls.setItem(A.key,JSON.stringify(r.j.data));ls.setItem(A.tsKey,String(r.j.ts));ls.setItem(A.lastKey,String(r.j.ts));return true};
 // illustrations de boosters (vrais PNG) : copie serveur pour retrouver ses boosters sur un autre appareil
 A.mediaUp=(k,b)=>{if(!/^art-/.test(k))return;fetch("/api/media/"+encodeURIComponent(k),{method:"PUT",headers:{"X-FTCG":"1","Content-Type":"image/png"},credentials:"same-origin",body:b}).catch(()=>{})};
 A.mediaDel=k=>{if(/^art-/.test(k))fetch("/api/media/"+encodeURIComponent(k),{method:"DELETE",headers:{"X-FTCG":"1"},credentials:"same-origin"}).catch(()=>{})};
 A.mediaGet=async k=>{try{const r=await fetch("/api/media/"+encodeURIComponent(k),{credentials:"same-origin"});return r.ok?await r.blob():null}catch(e){return null}};
 A.syncMedia=async()=>{try{if(typeof S==="undefined"||typeof IDB==="undefined")return;const r=await A.api("GET","/api/media");if(!r.ok)return;const have=new Set(r.j.keys);
  for(const b of S.boosters){if(b.art&&!have.has(b.art)){const bl=await IDB.get(b.art);if(bl)A.mediaUp(b.art,bl)}}}catch(e){}};
 A.logout=async(force)=>{clearTimeout(A.t);let synced=await A.push();if(!synced&&!force)return false;
  await fetch("/api/logout",{method:"POST",headers:H,credentials:"same-origin"}).catch(()=>{});
  if(synced){ls.removeItem(A.key);ls.removeItem(A.tsKey);ls.removeItem(A.lastKey);try{indexedDB.deleteDatabase("ftcg-media-"+uid)}catch(e){}}
  ls.removeItem("ftcg_uid");ls.removeItem("ftcg_pseudo");ls.removeItem("ftcg_avatar");location.replace("login.html");return true};
 // Vérification de la session + synchronisation au chargement de chaque page
 (async()=>{const r=await A.api("GET","/api/me");if(!r.ok)return;const u=r.j.user;
  if(u.id!==uid){ls.setItem("ftcg_uid",u.id);ls.setItem("ftcg_pseudo",u.pseudo);return location.reload()}
  A.user=u;if((u.avatar||"")!==(ls.getItem("ftcg_avatar")||""))ls.setItem("ftcg_avatar",u.avatar||"");if(u.pseudo!==A.pseudo){ls.setItem("ftcg_pseudo",u.pseudo);A.pseudo=u.pseudo}
  const L=lts();
  if(u.saveTs>L){if(sessionStorage.getItem("ftcg_pulled")!==String(u.saveTs)&&await A.pull()){sessionStorage.setItem("ftcg_pulled",String(u.saveTs));location.reload()}}
  else if(L>u.saveTs&&ls.getItem(A.key)&&!(A.noPull&&u.saveTs>0))A.push();
  addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&A.t){clearTimeout(A.t);A.push()}});
 })();
})();
