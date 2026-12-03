"use strict";
// =====================================================================
// Serveur Friends TCG — zéro dépendance (Node 18+). Lancer : node server.js
//  · fichiers statiques du jeu (liste blanche d'extensions, jamais data/ ni server.js)
//  · comptes : mots de passe hachés avec scrypt (sel aléatoire), jamais en clair
//  · sessions côté serveur : jeton aléatoire dans un cookie HttpOnly + SameSite=Lax,
//    seul son hachage SHA-256 est stocké ; expiration glissante de 30 jours
//  · données de jeu et illustrations : un dossier par compte, accessibles uniquement
//    avec la session de ce compte
//  · limitation des tentatives (connexion, récupération, inscriptions)
// Variables : PORT (8765), FTCG_DATA (dossier de données), TRUST_PROXY=1 derrière un proxy HTTPS.
// =====================================================================
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto");
// Variables d'environnement : lues aussi depuis un fichier .env local (jamais publié, ni servi)
try{for(const l of fs.readFileSync(path.join(__dirname,".env"),"utf8").split(/\r?\n/)){const m=/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);if(m&&!l.trim().startsWith("#")&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].replace(/^["']|["']$/g,"")}}catch(e){}
const ROOT=__dirname,DATA=path.resolve(process.env.FTCG_DATA||path.join(ROOT,"data")),PORT=+process.env.PORT||8765;
const SAVES=path.join(DATA,"saves"),MEDIA=path.join(DATA,"media");
const GH={id:process.env.GITHUB_CLIENT_ID||"",secret:process.env.GITHUB_CLIENT_SECRET||"",base:(process.env.BASE_URL||`http://localhost:${PORT}`).replace(/\/+$/,""),
 auth:process.env.GITHUB_AUTH_URL||"https://github.com/login/oauth/authorize",token:process.env.GITHUB_TOKEN_URL||"https://github.com/login/oauth/access_token",api:(process.env.GITHUB_API_URL||"https://api.github.com").replace(/\/+$/,"")};
fs.mkdirSync(SAVES,{recursive:true});fs.mkdirSync(MEDIA,{recursive:true});

/* ---------- stockage JSON atomique ---------- */
const rd=(f,d)=>{try{return JSON.parse(fs.readFileSync(path.join(DATA,f),"utf8"))}catch(e){return d}};
const atomic=(p,s)=>{const t=p+"."+process.pid+".tmp";fs.writeFileSync(t,s);fs.renameSync(t,p)};
const wr=(f,o)=>atomic(path.join(DATA,f),JSON.stringify(o));
let users=rd("users.json",[]),sess=rd("sessions.json",{});
{const now=Date.now();let c=0;for(const k in sess)if(sess[k].exp<now){delete sess[k];c++}if(c)wr("sessions.json",sess)}

/* ---------- mots de passe ---------- */
const scrypt=(pw,salt)=>new Promise((ok,ko)=>crypto.scrypt(String(pw).normalize("NFKC"),salt,64,{N:16384,r:8,p:1,maxmem:64<<20},(e,k)=>e?ko(e):ok(k)));
async function hashPw(pw){const s=crypto.randomBytes(16),k=await scrypt(pw,s);return"scrypt$"+s.toString("hex")+"$"+k.toString("hex")}
async function checkPw(pw,st){const [,s,h]=String(st).split("$");if(!s||!h)return false;const k=await scrypt(pw,Buffer.from(s,"hex")),b=Buffer.from(h,"hex");return b.length===k.length&&crypto.timingSafeEqual(k,b)}
let DUMMY="";hashPw("dummy-password-1").then(h=>DUMMY=h);
const CODE_AL="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode=()=>{const b=crypto.randomBytes(16);let s="";for(let i=0;i<16;i++)s+=CODE_AL[b[i]%32];return s.match(/.{4}/g).join("-")};
const normCode=c=>String(c||"").toUpperCase().replace(/[^A-Z0-9]/g,"");

/* ---------- validation ---------- */
const PSEUDO=/^[\p{L}\p{N}_.-]{3,20}$/u,EMAIL=/^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
const vPseudo=p=>typeof p==="string"&&PSEUDO.test(p.trim());
const vEmail=e=>typeof e==="string"&&e.length<=254&&EMAIL.test(e.trim());
function vPw(p,pseudo){if(typeof p!=="string")return"Mot de passe invalide.";if(p.length<8)return"Le mot de passe doit contenir au moins 8 caractères.";if(p.length>128)return"Mot de passe trop long (128 caractères maximum).";
 if(!/\p{L}/u.test(p)||!/\d/.test(p))return"Le mot de passe doit contenir au moins une lettre et un chiffre.";if(pseudo&&p.toLowerCase()===pseudo.toLowerCase())return"Le mot de passe ne doit pas être identique au pseudonyme.";return""}

/* ---------- limitation des tentatives ---------- */
const fails=new Map(),regs=new Map();
const wait=k=>{const f=fails.get(k);return f&&f.n>=5&&f.until>Date.now()?Math.ceil((f.until-Date.now())/1000):0};
const bad=k=>{const f=fails.get(k)||{n:0,until:0};f.n++;if(f.n>=5)f.until=Date.now()+Math.min(15*6e4,3e4*2**(f.n-5));fails.set(k,f)};
const good=k=>fails.delete(k);
setInterval(()=>{const n=Date.now();for(const[k,f]of fails)if(f.until<n&&f.n<5||f.until&&f.until<n-36e5)fails.delete(k);for(const[k,v]of regs)if(v.t<n)regs.delete(k)},6e5).unref();

/* ---------- sessions ---------- */
const sha=s=>crypto.createHash("sha256").update(s).digest("hex"),TTL=30*864e5;
function mkSession(uid){const t=crypto.randomBytes(32).toString("base64url");sess[sha(t)]={uid,exp:Date.now()+TTL};wr("sessions.json",sess);return t}
function getSession(req){const m=/(?:^|;\s*)ftcg_sid=([A-Za-z0-9_-]{20,80})/.exec(req.headers.cookie||"");if(!m)return null;const h=sha(m[1]),s=sess[h];if(!s)return null;
 if(s.exp<Date.now()){delete sess[h];wr("sessions.json",sess);return null}const u=users.find(x=>x.id===s.uid);if(!u)return null;
 let refreshed=false;if(s.exp-Date.now()<TTL-864e5){s.exp=Date.now()+TTL;wr("sessions.json",sess);refreshed=m[1]}return{u,h,refreshed}}
const isHttps=req=>!!req.socket.encrypted||(process.env.TRUST_PROXY&&req.headers["x-forwarded-proto"]==="https");
const cookie=(req,t,max=TTL/1000)=>`ftcg_sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(max)}${isHttps(req)||GH.base.startsWith("https:")?"; Secure":""}`;
const ip=req=>process.env.TRUST_PROXY?String(req.headers["x-forwarded-for"]||"").split(",")[0].trim()||req.socket.remoteAddress:req.socket.remoteAddress;

/* ---------- utilitaires HTTP ---------- */
const SEC={"X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin","X-Frame-Options":"DENY","Cache-Control":"no-store",
 "Content-Security-Policy":"default-src 'self'; img-src 'self' data: blob: https://avatars.githubusercontent.com; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"};
function send(res,code,obj,h={}){const b=typeof obj==="string"?obj:JSON.stringify(obj);res.writeHead(code,{...SEC,"Content-Type":"application/json; charset=utf-8",...h});res.end(b)}
const fail=(res,code,msg,extra={})=>send(res,code,{error:msg,...extra});
function body(req,max){return new Promise((ok,ko)=>{let n=0;const a=[];req.on("data",c=>{n+=c.length;if(n>max){ko(Object.assign(new Error("Données trop volumineuses."),{code:413}));req.destroy();return}a.push(c)});req.on("end",()=>ok(Buffer.concat(a)));req.on("error",ko)})}
async function json(req,max=64e3){try{const o=JSON.parse((await body(req,max)).toString("utf8"));if(!o||typeof o!=="object"||Array.isArray(o))throw 0;return o}catch(e){if(e&&e.code===413)throw e;throw Object.assign(new Error("Requête invalide."),{code:400})}}
const sameOrigin=req=>{const o=req.headers.origin;if(!o)return true;try{return new URL(o).host===req.headers.host}catch(e){return false}};
const pub=u=>({id:u.id,pseudo:u.pseudo,email:u.email||"",github:u.githubLogin||"",avatar:u.avatar||"",created:u.created,saveTs:u.saveTs||0});

/* ---------- Connexion avec GitHub (OAuth App, flux « authorization code » + state + PKCE) ----------
   · le navigateur est redirigé vers GitHub, qui renvoie un code à usage unique
   · le code est échangé contre un jeton CÔTÉ SERVEUR avec le secret client (jamais exposé au navigateur)
   · le jeton sert une seule fois à lire le profil public, puis il est jeté : il n'est stocké nulle part
   · aucune permission (scope) n'est demandée : seules les informations publiques du profil sont lues
   · le compte est reconnu par l'identifiant numérique GitHub (stable), jamais par l'e-mail ni le pseudo */
const oauth=new Map(),ghHits=new Map(),b64u=b=>Buffer.from(b).toString("base64url");
const same=(a,b)=>a.length===b.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const goto=(res,loc,h={})=>{res.writeHead(302,{...SEC,Location:loc,...h});res.end()};
const safeNext=n=>/^[a-z0-9-]+\.html(\?[A-Za-z0-9=&_.%-]*)?$/i.test(n||"")?n:"booster.html";
setInterval(()=>{const n=Date.now();for(const[k,v]of oauth)if(v.exp<n)oauth.delete(k);for(const[k,v]of ghHits)if(v.t<n)ghHits.delete(k)},6e4).unref();
async function ghRoute(req,res,url,r){
 const sec=isHttps(req)||GH.base.startsWith("https:")?"; Secure":"",clr=`ftcg_oauth=; HttpOnly; SameSite=Lax; Path=/api/auth/github; Max-Age=0${sec}`;
 const err=c=>goto(res,"/login.html?gherror="+c,{"Set-Cookie":clr});
 const I=ip(req),n=Date.now(),g=ghHits.get(I)||{c:0,t:n+6e5};if(g.c++>=40){ghHits.set(I,g);return err("rate")}ghHits.set(I,g);
 if(r==="auth/github/start"){
  if(!GH.id||!GH.secret)return err("config");
  const state=b64u(crypto.randomBytes(24)),ver=b64u(crypto.randomBytes(32)),chal=crypto.createHash("sha256").update(ver).digest("base64url");
  oauth.set(state,{next:safeNext(url.searchParams.get("next")),ver,exp:n+6e5});
  const q=new URLSearchParams({client_id:GH.id,redirect_uri:GH.base+"/api/auth/github/callback",state,code_challenge:chal,code_challenge_method:"S256"});
  return goto(res,GH.auth+"?"+q,{"Set-Cookie":`ftcg_oauth=${state}; HttpOnly; SameSite=Lax; Path=/api/auth/github; Max-Age=600${sec}`})}
 if(r==="auth/github/callback"){
  const st=url.searchParams.get("state")||"",ck=/(?:^|;\s*)ftcg_oauth=([A-Za-z0-9_-]{20,80})/.exec(req.headers.cookie||""),rec=oauth.get(st);oauth.delete(st);
  // anti-CSRF : le state renvoyé par GitHub doit correspondre à celui du cookie ET à celui mémorisé par le serveur
  if(!ck||!rec||rec.exp<n||!same(ck[1],st))return err("state");
  const e=url.searchParams.get("error");if(e)return err(e==="access_denied"?"denied":"failed");
  const code=url.searchParams.get("code")||"";if(!code||code.length>200)return err("failed");
  let tok="",p=null;
  try{const j=await(await fetch(GH.token,{method:"POST",headers:{Accept:"application/json","Content-Type":"application/json","User-Agent":"friends-tcg"},signal:AbortSignal.timeout(10000),
    body:JSON.stringify({client_id:GH.id,client_secret:GH.secret,code,redirect_uri:GH.base+"/api/auth/github/callback",code_verifier:rec.ver})})).json();tok=j&&typeof j.access_token==="string"?j.access_token:""}catch(x){return err("exchange")}
  if(!tok)return err("exchange");
  try{const r2=await fetch(GH.api+"/user",{headers:{Authorization:"Bearer "+tok,Accept:"application/vnd.github+json","User-Agent":"friends-tcg"},signal:AbortSignal.timeout(10000)});if(!r2.ok)return err("exchange");p=await r2.json()}catch(x){return err("exchange")}
  tok="";// le jeton GitHub n'est jamais conservé
  if(!p||!Number.isSafeInteger(p.id)||p.id<=0||typeof p.login!=="string"||!/^[A-Za-z0-9-]{1,39}$/.test(p.login))return err("failed");
  const email=vEmail(p.email)?p.email.trim():"",avatar=typeof p.avatar_url==="string"&&/^https:\/\/avatars\.githubusercontent\.com\/[\w\-./?=&%]{1,200}$/.test(p.avatar_url)?p.avatar_url:"";
  let u=users.find(x=>x.githubId===p.id),isNew=false;
  if(!u){let base=p.login.replace(/[^A-Za-z0-9_.-]/g,"").slice(0,20);if(base.length<3)base=(base+"-gh").slice(0,20);let ps=base;
   while(users.some(x=>x.pseudoLower===ps.toLowerCase()))ps=base.slice(0,16)+"-"+crypto.randomInt(100,1000);
   u={id:crypto.randomBytes(9).toString("base64url").replace(/[-_]/g,"x"),pseudo:ps,pseudoLower:ps.toLowerCase(),email,githubId:p.id,githubLogin:p.login,avatar,created:new Date().toISOString(),saveTs:0};
   users.push(u);wr("users.json",users);isNew=true}
  else if(u.githubLogin!==p.login||u.avatar!==avatar||(email&&u.email!==email)){u.githubLogin=p.login;u.avatar=avatar;if(email)u.email=email;wr("users.json",users)}
  return goto(res,`/login.html?gh=${isNew?"new":"ok"}&next=${encodeURIComponent(rec.next)}`,{"Set-Cookie":[cookie(req,mkSession(u.id)),clr]})}
 return fail(res,404,"Route inconnue.")}

/* ---------- API ---------- */
async function api(req,res,url){
 const r=url.pathname.slice(5),m=req.method;
 if(m!=="GET"&&m!=="HEAD"){if(req.headers["x-ftcg"]!=="1"||!sameOrigin(req))return fail(res,403,"Requête refusée.")}
 try{
  if(r.startsWith("auth/github/")&&m==="GET")return ghRoute(req,res,url,r);
  if(r==="register"&&m==="POST"){const b=await json(req),I=ip(req),n=Date.now(),g=regs.get(I)||{c:0,t:n+36e5};
   if(g.c>=10)return fail(res,429,"Trop de créations de compte depuis cet appareil. Réessaie plus tard.");
   const pseudo=String(b.pseudo||"").trim(),email=String(b.email||"").trim(),pw=b.password;
   if(!pseudo||!email||pw==null||pw==="")return fail(res,400,"Tous les champs sont obligatoires.");
   if(!vPseudo(pseudo))return fail(res,400,"Pseudonyme invalide : 3 à 20 caractères (lettres, chiffres, _ . -).",{field:"pseudo"});
   if(!vEmail(email))return fail(res,400,"Adresse e-mail invalide.",{field:"email"});
   const pe=vPw(pw,pseudo);if(pe)return fail(res,400,pe,{field:"password"});
   if(users.some(u=>u.pseudoLower===pseudo.toLowerCase()))return fail(res,409,"Ce pseudonyme est déjà utilisé.",{field:"pseudo"});
   if(users.some(u=>u.emailLower===email.toLowerCase()))return fail(res,409,"Cette adresse e-mail est déjà utilisée.",{field:"email"});
   g.c++;regs.set(I,g);const code=newCode();
   const u={id:crypto.randomBytes(9).toString("base64url").replace(/[-_]/g,"x"),pseudo,pseudoLower:pseudo.toLowerCase(),email,emailLower:email.toLowerCase(),hash:await hashPw(pw),rec:await hashPw(normCode(code)),created:new Date().toISOString(),saveTs:0};
   if(users.some(x=>x.pseudoLower===u.pseudoLower||x.emailLower===u.emailLower))return fail(res,409,"Pseudonyme ou e-mail déjà utilisé.");
   users.push(u);wr("users.json",users);
   return send(res,201,{user:pub(u),recoveryCode:code},{"Set-Cookie":cookie(req,mkSession(u.id))})}
  if(r==="login"&&m==="POST"){const b=await json(req),id=String(b.id||"").trim().toLowerCase(),pw=b.password,k1="ip|"+ip(req),k2="id|"+id;
   const w=Math.max(wait(k1),wait(k2));if(w)return fail(res,429,`Trop de tentatives. Réessaie dans ${w} s.`,{retry:w});
   if(!id||typeof pw!=="string"||!pw)return fail(res,400,"Renseigne ton identifiant et ton mot de passe.");
   const u=users.find(x=>x.pseudoLower===id||x.emailLower===id),okp=await checkPw(pw,u&&u.hash?u.hash:DUMMY);
   if(!u||!u.hash||!okp){bad(k1);bad(k2);return fail(res,401,"Identifiant ou mot de passe incorrect.")}
   good(k1);good(k2);return send(res,200,{user:pub(u)},{"Set-Cookie":cookie(req,mkSession(u.id))})}
  if(r==="recover"&&m==="POST"){const b=await json(req),em=String(b.email||"").trim().toLowerCase(),k1="ip|"+ip(req),k2="rc|"+em;
   const w=Math.max(wait(k1),wait(k2));if(w)return fail(res,429,`Trop de tentatives. Réessaie dans ${w} s.`,{retry:w});
   const pwd=b.password,u=users.find(x=>x.emailLower===em),okc=await checkPw(normCode(b.code),u&&u.rec?u.rec:DUMMY);
   if(!u||!u.rec||!okc){bad(k1);bad(k2);return fail(res,401,"E-mail ou code de récupération incorrect.")}
   const pe=vPw(pwd,u.pseudo);if(pe)return fail(res,400,pe,{field:"password"});
   good(k1);good(k2);const code=newCode();u.hash=await hashPw(pwd);u.rec=await hashPw(normCode(code));
   for(const h in sess)if(sess[h].uid===u.id)delete sess[h];wr("sessions.json",sess);wr("users.json",users);
   return send(res,200,{recoveryCode:code},{"Set-Cookie":cookie(req,"",0)})}
  const S=getSession(req);
  if(r==="logout"&&m==="POST"){if(S){delete sess[S.h];wr("sessions.json",sess)}return send(res,200,{ok:1},{"Set-Cookie":cookie(req,"",0)})}
  if(!S)return fail(res,401,"Session expirée ou absente.");
  const u=S.u,h=S.refreshed?{"Set-Cookie":cookie(req,S.refreshed)}:{};
  if(r==="me"&&m==="GET")return send(res,200,{user:pub(u)},h);
  if(r==="save"){const f=path.join(SAVES,u.id+".json");
   if(m==="GET"){if(!u.saveTs||!fs.existsSync(f))return send(res,200,{ts:0,data:null});return send(res,200,`{"ts":${u.saveTs},"data":${fs.readFileSync(f,"utf8")}}`)}
   if(m==="PUT"){const b=await json(req,16<<20),d=b.data;let ts=Number(b.ts);
    if(!d||typeof d!=="object"||Array.isArray(d)||!Array.isArray(d.cards)||!Number.isFinite(d.coins)||d.coins<0||d.coins>1e12)return fail(res,400,"Données de jeu invalides.");
    if(!Number.isFinite(ts)||ts<=0)return fail(res,400,"Horodatage invalide.");ts=Math.min(ts,Date.now()+3e5);
    if(ts<(u.saveTs||0))return fail(res,409,"Une version plus récente existe sur le serveur.",{saveTs:u.saveTs});
    atomic(f,JSON.stringify(d));u.saveTs=ts;wr("users.json",users);return send(res,200,{ts})}}
  if(r==="media"&&m==="GET"){const d=path.join(MEDIA,u.id);return send(res,200,{keys:fs.existsSync(d)?fs.readdirSync(d).filter(x=>x.endsWith(".png")).map(x=>x.slice(0,-4)):[]})}
  const mm=/^media\/([A-Za-z0-9-]{1,60})$/.exec(r);
  if(mm){const d=path.join(MEDIA,u.id),f=path.join(d,mm[1]+".png");
   if(m==="GET"){if(!fs.existsSync(f))return fail(res,404,"Introuvable.");res.writeHead(200,{...SEC,"Content-Type":"image/png","Cache-Control":"private, max-age=86400"});return fs.createReadStream(f).pipe(res)}
   if(m==="PUT"){const buf=await body(req,8<<20);if(buf.length<33||buf.readUInt32BE(0)!==0x89504e47||buf.readUInt32BE(4)!==0x0d0a1a0a)return fail(res,400,"PNG attendu.");fs.mkdirSync(d,{recursive:true});atomic(f,buf);return send(res,200,{ok:1})}
   if(m==="DELETE"){try{fs.unlinkSync(f)}catch(e){}return send(res,200,{ok:1})}}
  return fail(res,404,"Route inconnue.");
 }catch(e){if(e&&(e.code===413||e.code===400))return fail(res,e.code,e.message);console.error(e);return fail(res,500,"Erreur serveur.")}}

/* ---------- fichiers statiques ---------- */
const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".svg":"image/svg+xml",".jpg":"image/jpeg",".webp":"image/webp",".ico":"image/x-icon"};
const HIDDEN=new Set(["data","node_modules","server.js","package.json",".claude"]);
function serve(req,res,url){let p;try{p=decodeURIComponent(url.pathname)}catch(e){return fail(res,400,"Adresse invalide.")}
 if(p.endsWith("/"))p+="index.html";const rel=path.normalize(p).replace(/^[\\/]+/,""),parts=rel.split(/[\\/]/);
 const ext=path.extname(rel).toLowerCase(),file=path.join(ROOT,rel);
 if(parts.some(s=>s.startsWith("."))||HIDDEN.has(parts[0])||!MIME[ext]||!file.startsWith(ROOT+path.sep))return fail(res,404,"Introuvable.");
 fs.stat(file,(e,st)=>{if(e||!st.isFile())return fail(res,404,"Introuvable.");
  res.writeHead(200,{...SEC,"Content-Type":MIME[ext],"Content-Length":st.size,"Cache-Control":"no-cache"});if(req.method==="HEAD")return res.end();fs.createReadStream(file).pipe(res)})}

http.createServer((req,res)=>{let url;try{url=new URL(req.url,"http://x")}catch(e){return fail(res,400,"Adresse invalide.")}
 if(url.pathname.startsWith("/api/"))return api(req,res,url);
 if(req.method!=="GET"&&req.method!=="HEAD")return fail(res,405,"Méthode non autorisée.");serve(req,res,url)})
 .listen(PORT,()=>console.log(`Friends TCG : http://localhost:${PORT}  (données : ${DATA})`));
