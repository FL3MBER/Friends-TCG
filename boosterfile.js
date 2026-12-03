// =====================================================================
// FORMAT DE FICHIER « .booster » (v1) + CONVERSION D'IMAGES SOURCES
// ---------------------------------------------------------------------
// 1) IMAGE SOURCE (ce que produit l'IA externe) — standard « FTCG-SRC-1 »
//    · PNG uniquement (signature vérifiée, pas seulement l'extension)
//    · portrait : largeur/hauteur entre 1:2 et 3:4 (9:16, 4:7, 2:3…)
//    · au moins 640 × 1024 px, au plus 4096 px de côté, 25 Mo max
//    · paquet détouré sur fond TRANSPARENT (un fond uni est retiré automatiquement)
//    · le paquet visible : proportions de paquet (0,38 à 0,8), ≥ 768 px de haut, forme pleine
// 2) FICHIER FINAL importable — « .booster »
//    Archive ZIP non compressée, structure fixe et vérifiée :
//      mimetype          "application/vnd.friends-tcg.booster+zip"  (1re entrée)
//      booster.json      métadonnées (format, version, id, nom, description, couleur, illustration{…, sha256})
//      illustration.png  PNG RGBA 640 × 1280, paquet centré sur fond transparent
//    Chaque entrée est contrôlée (CRC32 + empreinte SHA-256 de l'illustration).
// =====================================================================
const BF={EXT:".booster",MIME:"application/vnd.friends-tcg.booster+zip",FORMAT:"friends-tcg-booster",VER:1,W:640,H:1280,PAD:20,MAXF:8<<20,
 SRC:{type:"image/png",minW:640,minH:1024,max:4096,maxBytes:25<<20,rMin:.5,rMax:.75,objMin:.38,objMax:.8,objHmin:768,fill:.55}};

/* ---------- ZIP « stocké » (sans compression) : écriture et lecture ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^c>>>1:c>>>1;t[n]=c>>>0}return t})();
function crc32(u){let c=-1;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^c>>>8;return(c^-1)>>>0}
const BF_ENC=new TextEncoder(),BF_DEC=new TextDecoder("utf-8",{fatal:true});
function zipStore(files){const parts=[],cen=[];let off=0;
 for(const f of files){const nm=BF_ENC.encode(f.name),d=f.data,crc=crc32(d),h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nm.length,true);
  parts.push(new Uint8Array(h.buffer),nm,d);
  const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,d.length,true);c.setUint32(24,d.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
  cen.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+d.length}
 const cs=cen.reduce((a,x)=>a+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:BF.MIME})}
function unzipStore(u){const v=new DataView(u.buffer,u.byteOffset,u.byteLength),bad=m=>{throw new Error(m)};let e=-1;
 for(let i=u.length-22;i>=Math.max(0,u.length-22-65535);i--)if(v.getUint32(i,true)==0x06054b50){e=i;break}
 if(e<0)bad("archive incomplète");const n=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const out=[];
 for(let k=0;k<n;k++){if(p+46>u.length||v.getUint32(p,true)!=0x02014b50)bad("répertoire de l’archive endommagé");
  const meth=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),cs=v.getUint32(p+20,true),us=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true);
  let name;try{name=BF_DEC.decode(u.subarray(p+46,p+46+nl))}catch(x){bad("nom d’entrée illisible")}
  if(meth!==0||cs!==us)bad(`entrée « ${name} » compressée (non conforme)`);
  if(lo+30>u.length||v.getUint32(lo,true)!=0x04034b50)bad(`entrée « ${name} » introuvable`);
  const ds=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true),data=u.subarray(ds,ds+cs);
  if(data.length!==cs)bad(`entrée « ${name} » tronquée`);if(crc32(data)!==crc)bad(`« ${name} » est corrompu (somme de contrôle incorrecte)`);
  out.push({name,data});p+=46+nl+xl+cl}
 return out}

/* ---------- utilitaires ---------- */
async function sha256(u){try{if(!(window.crypto&&crypto.subtle))return null;const h=await crypto.subtle.digest("SHA-256",u);return[...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,"0")).join("")}catch(e){return null}}
const isPNG=u=>u.length>33&&u[0]==0x89&&u[1]==0x50&&u[2]==0x4e&&u[3]==0x47&&u[4]==0x0d&&u[5]==0x0a&&u[6]==0x1a&&u[7]==0x0a;
function pngInfo(u){if(!isPNG(u))return null;const v=new DataView(u.buffer,u.byteOffset,u.byteLength);if(String.fromCharCode(...u.subarray(12,16))!=="IHDR")return null;const ct=u[25];let tr=false;
 if(ct==3){let p=8;while(p+8<u.length){const L=v.getUint32(p),t=String.fromCharCode(...u.subarray(p+4,p+8));if(t=="tRNS"){tr=true;break}if(t=="IDAT")break;p+=12+L}}
 return{w:v.getUint32(16),h:v.getUint32(20),alpha:ct==6||ct==4||tr}}
function decodeImg(blob){return new Promise((ok,ko)=>{const u=URL.createObjectURL(blob),im=new Image();im.onload=()=>{ok(im)};im.onerror=()=>{URL.revokeObjectURL(u);ko(new Error("illisible"))};im.src=u})}
const bfId=()=>{const a="abcdefghijklmnopqrstuvwxyz0123456789",r=new Uint8Array(12);crypto.getRandomValues(r);return"bst-"+[...r].map(x=>a[x%36]).join("")};
const slug=s=>(s||"booster").normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-|-$/g,"").toLowerCase().slice(0,40)||"booster";
const kb=n=>n>=1<<20?(n/(1<<20)).toFixed(1)+" Mo":Math.round(n/1024)+" Ko";

/* ---------- validation du manifeste ---------- */
function checkManifest(m){if(!m||typeof m!="object"||Array.isArray(m))return"objet JSON attendu";
 if(m.format!==BF.FORMAT)return"format inconnu";if(m.version!==BF.VER)return`version ${esc(m.version)} non prise en charge`;
 if(typeof m.id!="string"||!/^bst-[a-z0-9]{12}$/.test(m.id))return"identifiant invalide";
 if(typeof m.name!="string"||!m.name.trim()||m.name.length>40)return"nom invalide";
 if(m.description!=null&&(typeof m.description!="string"||m.description.length>160))return"description invalide";
 if(typeof m.color!="string"||!/^#[0-9a-f]{6}$/i.test(m.color))return"couleur invalide";
 const i=m.illustration;if(!i||i.file!=="illustration.png"||i.type!=="image/png"||i.width!==BF.W||i.height!==BF.H||!Number.isInteger(i.bytes)||i.bytes<=0)return"description de l’illustration invalide";
 if(i.sha256!=null&&!/^[0-9a-f]{64}$/.test(i.sha256))return"empreinte invalide";return""}

/* ---------- lecture d'un fichier .booster (glisser-déposer de l'Atelier) ---------- */
async function readBooster(file){const F=m=>{throw new Error(m)};if(!file)F("Aucun fichier.");
 const nm=(file.name||"").toLowerCase(),u=new Uint8Array(await file.arrayBuffer());
 if(!nm.endsWith(BF.EXT)){if(isPNG(u)||/^image\//.test(file.type))F("C’est une image, pas un fichier .booster : passe-la d’abord dans le convertisseur.");F("Fichier refusé : seuls les fichiers .booster sont acceptés.")}
 if(isPNG(u))F("Ce fichier est une image PNG renommée en .booster. Utilise le convertisseur pour créer un vrai fichier .booster.");
 if(u.length>BF.MAXF)F("Fichier trop lourd (8 Mo maximum).");
 if(!(u[0]==0x50&&u[1]==0x4b&&u[2]==3&&u[3]==4))F("Fichier .booster invalide : structure non reconnue.");
 let ent;try{ent=unzipStore(u)}catch(e){F("Fichier .booster endommagé : "+e.message+".")}
 const names=ent.map(e=>e.name);let mt="";try{mt=BF_DEC.decode(ent[0].data)}catch(e){}
 if(names[0]!=="mimetype"||mt!==BF.MIME)F("Fichier .booster invalide : signature de format absente.");
 if(names.length!==3||!["booster.json","illustration.png"].every(n=>names.includes(n)))F("Contenu inattendu : un .booster contient exactement mimetype, booster.json et illustration.png.");
 let m;try{m=JSON.parse(BF_DEC.decode(ent.find(e=>e.name=="booster.json").data))}catch(e){F("Métadonnées illisibles (booster.json).")}
 const er=checkManifest(m);if(er)F("Métadonnées non conformes : "+er+".");
 const png=ent.find(e=>e.name=="illustration.png").data;if(png.length!==m.illustration.bytes)F("Illustration incomplète.");
 const pi=pngInfo(png);if(!pi)F("Illustration invalide : ce n’est pas un PNG.");
 if(pi.w!==BF.W||pi.h!==BF.H)F(`Illustration aux mauvaises dimensions (${pi.w}×${pi.h}, attendu ${BF.W}×${BF.H}).`);if(!pi.alpha)F("Illustration sans transparence.");
 if(m.illustration.sha256){const h=await sha256(png);if(h&&h!==m.illustration.sha256)F("Empreinte de l’illustration incorrecte : fichier modifié ou corrompu.")}
 const blob=new Blob([png],{type:"image/png"});try{const im=await decodeImg(blob);URL.revokeObjectURL(im.src)}catch(e){F("Illustration corrompue : impossible de la décoder.")}
 return{m,blob,sha:m.illustration.sha256||String(crc32(png))}}

/* ---------- conversion : image source → fichier .booster ---------- */
// Étape 1 : contrôles du fichier source. Renvoie {checks:[{ok,l,d}], err, work, bg, sw, sh, k}
async function checkSource(file){const C=[],add=(ok,l,d)=>{C.push({ok,l,d});return ok},R0={checks:C,err:""},s=BF.SRC;
 const fail=m=>{R0.err=m;return R0};
 const u=new Uint8Array(await file.arrayBuffer());
 if(!add(file.type==s.type&&isPNG(u),"Format PNG",isPNG(u)?"PNG reconnu":file.type?`${file.type.replace("image/","").toUpperCase()} refusé : PNG uniquement`:"type de fichier inconnu"))return fail("Format refusé : le convertisseur n’accepte que des images PNG.");
 if(!add(u.length<=s.maxBytes,"Poids du fichier",kb(u.length)))return fail("Image trop lourde (25 Mo maximum).");
 let im;try{im=await decodeImg(new Blob([u],{type:"image/png"}))}catch(e){add(false,"Lecture de l’image","fichier corrompu");return fail("Image illisible ou corrompue.")}
 add(true,"Lecture de l’image","décodée");const w=im.naturalWidth,h=im.naturalHeight,r=w/h;
 if(!add(w>=s.minW&&h>=s.minH&&w<=s.max&&h<=s.max,"Résolution",`${w} × ${h} px (min. ${s.minW} × ${s.minH}, max. ${s.max})`))return fail(`Dimensions incorrectes : ${w} × ${h} px. Il faut au moins ${s.minW} × ${s.minH} px et au plus ${s.max} px de côté.`);
 if(!add(r>=s.rMin-.005&&r<=s.rMax+.005,"Proportions portrait",`${r.toFixed(3)} (entre 1:2 et 3:4)`))return fail(`Proportions incorrectes (${w}×${h}) : l’image doit être en portrait, entre 1:2 et 3:4 (ex. 1024×1792, 1080×1920, 1024×1536).`);
 // copie de travail (≤ 2048 px de haut) pour l'analyse
 const k=Math.min(1,2048/h),cv=document.createElement("canvas");cv.width=Math.round(w*k);cv.height=Math.round(h*k);const x=cv.getContext("2d",{willReadFrequently:true});x.drawImage(im,0,0,cv.width,cv.height);URL.revokeObjectURL(im.src);
 const d=x.getImageData(0,0,cv.width,cv.height).data,W=cv.width,H=cv.height;let tot=0,tr=0,sr=0,sg=0,sb=0;const edge=[];
 const st=Math.max(1,Math.round((W+H)/400));for(let i=0;i<W;i+=st){edge.push(i,(H-1)*W+i)}for(let j=0;j<H;j+=st){edge.push(j*W,j*W+W-1)}
 edge.forEach(p=>{tot++;const a=d[p*4+3];if(a<24)tr++;else{sr+=d[p*4];sg+=d[p*4+1];sb+=d[p*4+2]}});
 let bg="opaque",bc=null;
 if(tr/tot>=.9)bg="transparent";else if(tr/tot<.1){const n=tot-tr;bc=[sr/n,sg/n,sb/n];const near=edge.filter(p=>d[p*4+3]>=24&&Math.hypot(d[p*4]-bc[0],d[p*4+1]-bc[1],d[p*4+2]-bc[2])<40).length/n;if(near>=.85)bg="uniform"}
 if(!add(bg!="opaque","Fond transparent",bg=="transparent"?"détouré":bg=="uniform"?"fond uni détecté : il sera retiré automatiquement":"fond détaillé ou partiel"))
  return fail("Le fond n’est ni transparent ni uni : ce n’est pas une illustration de booster détourée (photo ou capture d’écran ?). Génère le paquet seul, sur fond transparent ou uni.");
 return{checks:C,err:"",work:cv,bg,bc,k,sw:w,sh:h}}

// Étape 2 : préparation (détourage éventuel, recadrage, mise au standard 640×1280)
function removeBg(cv,bc){const x=cv.getContext("2d",{willReadFrequently:true}),W=cv.width,H=cv.height,id=x.getImageData(0,0,W,H),d=id.data,T=42,seen=new Uint8Array(W*H),st=new Int32Array(W*H);let sp=0;
 const dist=p=>Math.hypot(d[p*4]-bc[0],d[p*4+1]-bc[1],d[p*4+2]-bc[2]),push=p=>{if(!seen[p]&&dist(p)<T){seen[p]=1;st[sp++]=p}};
 for(let i=0;i<W;i++){push(i);push((H-1)*W+i)}for(let j=0;j<H;j++){push(j*W);push(j*W+W-1)}
 while(sp){const p=st[--sp],X=p%W;d[p*4+3]=0;if(X>0)push(p-1);if(X<W-1)push(p+1);if(p>=W)push(p-W);if(p<W*(H-1))push(p+W)}
 for(let p=0;p<W*H;p++){if(seen[p])continue;const X=p%W;if((X>0&&seen[p-1])||(X<W-1&&seen[p+1])||(p>=W&&seen[p-W])||(p<W*(H-1)&&seen[p+W])){const dd=dist(p);if(dd<T*2)d[p*4+3]=Math.round(d[p*4+3]*Math.min(1,(dd-T)/T+.35))}}
 x.putImageData(id,0,0)}
async function prepare(an){const cv=an.work;if(an.bg=="uniform")removeBg(cv,an.bc);
 const x=cv.getContext("2d",{willReadFrequently:true}),W=cv.width,H=cv.height,d=x.getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1,n=0;
 for(let y=0;y<H;y++)for(let i=0;i<W;i++)if(d[(y*W+i)*4+3]>24){n++;if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y}
 const C=[],add=(ok,l,dd)=>{C.push({ok,l,d:dd});return ok},s=BF.SRC;
 if(!add(x1>=0,"Paquet détecté",x1>=0?"objet trouvé":"image vide"))return{checks:C,err:"Aucun paquet visible : l’image est entièrement transparente."};
 const bw=x1-x0+1,bh=y1-y0+1,r=bw/bh,fill=n/(bw*bh),hs=Math.round(bh/an.k);
 if(!add(r>=s.objMin&&r<=s.objMax,"Forme de paquet",`proportions ${r.toFixed(2)} (attendu ${s.objMin} à ${s.objMax})`))return{checks:C,err:"L’objet détouré n’a pas la forme d’un paquet de cartes vertical."};
 if(!add(hs>=s.objHmin,"Taille du paquet",`${hs} px de haut (min. ${s.objHmin})`))return{checks:C,err:`Le paquet est trop petit dans l’image (${hs} px de haut, minimum ${s.objHmin}). Cadre-le plus serré ou utilise une image plus grande.`};
 if(!add(fill>=s.fill,"Forme pleine",`${Math.round(fill*100)} % rempli`))return{checks:C,err:"L’image contient des éléments épars : un booster doit être un seul paquet plein, sans décor autour."};
 const out=document.createElement("canvas");out.width=BF.W;out.height=BF.H;const o=out.getContext("2d",{willReadFrequently:true}),P=BF.PAD,sc=Math.min((BF.W-2*P)/bw,(BF.H-2*P)/bh),dw=bw*sc,dh=bh*sc;
 o.imageSmoothingEnabled=true;o.imageSmoothingQuality="high";o.drawImage(cv,x0,y0,bw,bh,(BF.W-dw)/2,(BF.H-dh)/2,dw,dh);
 const od=o.getImageData(0,0,BF.W,BF.H).data,hist=new Float32Array(24);for(let p=0;p<od.length;p+=16){if(od[p+3]<200)continue;const rr=od[p]/255,gg=od[p+1]/255,bb=od[p+2]/255,mx=Math.max(rr,gg,bb),mn=Math.min(rr,gg,bb),c=mx-mn;if(!c||mx<.35||c/mx<.35)continue;let hh=mx==rr?((gg-bb)/c+6)%6:mx==gg?(bb-rr)/c+2:(rr-gg)/c+4;hist[Math.floor(hh*4)%24]+=c*mx}
 let bi=0;hist.forEach((v,i)=>{if(v>hist[bi])bi=i});const color=hist[bi]>0?hsl2hex(bi*15+7.5,.78,.55):"#7c5cff";
 const blob=await new Promise(ok=>out.toBlob(ok,"image/png"));if(!blob)return{checks:C,err:"La conversion a échoué (navigateur)."};
 return{checks:C,err:"",png:new Uint8Array(await blob.arrayBuffer()),color,obj:{w:Math.round(bw/an.k),h:hs}}}
function hsl2hex(h,s,l){const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,"0")};return"#"+f(0)+f(8)+f(4)}

// Étape 3 : assemblage du fichier final
async function buildBooster({png,name,desc,color,src}){const nm=(name||"").trim().slice(0,40)||"Booster",m={format:BF.FORMAT,version:BF.VER,id:bfId(),name:nm,description:(desc||"").trim().slice(0,160),color,created:new Date().toISOString(),
 illustration:{file:"illustration.png",type:"image/png",width:BF.W,height:BF.H,bytes:png.length,sha256:await sha256(png)},source:src||{},generator:"Convertisseur Friends TCG 1.0"};
 if(!m.illustration.sha256)delete m.illustration.sha256;
 const blob=zipStore([{name:"mimetype",data:BF_ENC.encode(BF.MIME)},{name:"booster.json",data:BF_ENC.encode(JSON.stringify(m,null,2))},{name:"illustration.png",data:png}]);
 return{m,blob,file:slug(nm)+BF.EXT}}
