// DÉFIS HEBDOMADAIRES (logique : systems.js)
function vDef(){const W=ensureWeek(),ready=defReady(),done=W.list.filter(x=>x.cl).length;
return`${backB()}<div class="shead q-def"><span class="shi">🏅</span><div><h2>Défis de la semaine</h2><small>Nouveaux défis dans <b id="dleft">${left(weekEnd()-Date.now())}</b> · lundi 0 h</small></div></div>
<div class="dsum"><span><b>${done}</b>/${W.list.length} récupérés</span>${ready?`<button class="btn glow sm" onclick="claimAll()">Tout récupérer (${ready})</button>`:""}</div>
${W.list.length?`<div class="dlist">${W.list.map(dItem).join("")}</div>`:`<div class="empty"><div class="ic">🏅</div><h2>Aucun défi disponible</h2><p>Les défis dépendent de ton jeu : crée des cartes et un booster dans l’Atelier, de nouveaux défis s’ajouteront automatiquement.</p></div>`}
<p class="dnote"><small>La progression est enregistrée sur cet appareil. Chaque récompense ne peut être récupérée qu’une fois.</small></p>`}
function dItem(x){const T=DEF[x.k],pc=Math.round(x.v/x.g*100),ok=x.v>=x.g;
return`<div class="dc2 ${x.cl?"cl":ok?"ok":""}"><div class="dico">${T.ic}</div><div class="dbody"><b>${T.t}</b><small>${T.d(x.g,x.p)}</small><div class="dbar"><i style="width:${pc}%"></i><span>${fmtN(x.v)} / ${fmtN(x.g)}</span></div></div><div class="drew"><small>Récompense</small><b>${rText(T.r)}</b>${x.cl?`<span class="dok">✓ Récupéré</span>`:`<button class="btn ${ok?"glow sm":""}" ${ok?"":"disabled"} onclick="doClaim('${x.id}',this)">${ok?"Récupérer":"En cours"}</button>`}</div></div>`}
function doClaim(id,el){if(el)el.disabled=true;const r=claim(id);if(!r)return draw();burst();coinsUI();draw();
 if(r.card){$("#ov").innerHTML=`<div class="ov" onclick="this.remove()"><div class="flip fx${r.card.rarity}" style="text-align:center;color:#fff">${card(r.card,{big:1})}<p>Nouvelle carte gagnée !</p><button class="btn pri">Super</button></div></div>`;tilt($("#ov"))}else toast("🎁 Tu reçois "+r.msg)}
function claimAll(){const l=ensureWeek().list.filter(x=>x.v>=x.g&&!x.cl);const m=l.map(x=>claim(x.id)).filter(Boolean).map(r=>r.msg);if(m.length)toast("🎁 Tu reçois : "+m.join(" · "));burst();coinsUI();draw()}
VIEW=vDef;start();setInterval(()=>{const e=$("#dleft");if(!e)return;if(S.wk&&S.wk.key!==weekKey())return draw();e.textContent=left(weekEnd()-Date.now())},30000);
