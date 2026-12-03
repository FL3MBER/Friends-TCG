// MON COMPTE — informations du compte connecté + déconnexion
let U=null,msg="";
const dt=t=>new Date(t).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"});
function vAcc(){const have=S.cards.filter(c=>S.own[c.id]).length,ps=AUTH.pseudo||"?",u=U||{},last=+localStorage.getItem(AUTH.lastKey)||0;
return`<a class="back dark" href="booster.html">‹ Retour</a><div class="shead"><span class="shi accav">${AUTH.avatar?`<img src="${esc(AUTH.avatar)}" alt="">`:esc(ps.charAt(0).toUpperCase())}</span><div><h2>Mon compte</h2><small>Tes données sont rattachées à ce compte</small></div></div>
<div class="panel acc"><div class="arow"><span>Pseudonyme</span><b>${esc(u.pseudo||ps)}</b></div>${u.github?`<div class="arow"><span>Compte GitHub</span><b>@${esc(u.github)}</b></div>`:""}<div class="arow"><span>Adresse e-mail</span><b>${u.email?esc(u.email):u.github?"non communiquée":"…"}</b></div><div class="arow"><span>Membre depuis</span><b>${u.created?dt(u.created):"…"}</b></div><div class="arow"><span>Cartes possédées</span><b>${have} / ${S.cards.length}</b></div><div class="arow"><span>Pièces</span><b>${fmtN(S.coins)} 🪙</b></div><div class="arow"><span>Dernière synchronisation</span><b>${last?new Date(last).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}):"en attente"}</b></div></div>
${msg?`<div class="amsg err" role="alert">${esc(msg)}</div>`:""}
<button class="btn danger big" onclick="out()">Se déconnecter</button>
<p class="dnote"><small>Ta progression est enregistrée sur le serveur et retrouvée à ta prochaine connexion, sur n’importe quel appareil.</small></p>`}
async function out(){const b=$(".btn.danger");b.disabled=true;b.textContent="Synchronisation…";const ok=await AUTH.logout(false);
 if(!ok){b.disabled=false;b.textContent="Se déconnecter";if(confirm("La dernière sauvegarde n’a pas pu être envoyée au serveur (connexion ?). Te déconnecter quand même ? Tes données restent sur cet appareil."))AUTH.logout(true)}}
VIEW=vAcc;start();
(async()=>{for(let i=0;i<20&&!AUTH.user;i++)await new Promise(r=>setTimeout(r,150));if(AUTH.user){U=AUTH.user;draw()}})();
