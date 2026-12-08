/* Illustrated scenes for Describe Image. Each returns an SVG string (viewBox 640x400). */
(function(){
const SK=['#f1c27d','#c68642','#8d5524','#e0ac69','#ffdbac','#a46a3e'];
const HR=['#2b1d14','#5a3825','#111','#b07a3b','#777','#d9b26a'];
const g=(x,y,s,body)=>`<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;

/* person: feet at (x,y). o: s, shirt, pants, skin(0-5), hair(0-5), pose, hat, hold */
function P(x,y,o={}){
  const s=o.s||1, sh=o.shirt||'#3a6ea5', pa=o.pants||'#33384a', sk=SK[o.skin||0], hr=HR[o.hair||0], pose=o.pose||'stand', f=o.flip?-1:1;
  let legs='',bodyY=-78,armL='M-12 -70 L-19 -42',armR='M12 -70 L19 -42',hL=[-19,-42],hR=[19,-42];
  if(pose==='stand'){legs=`<rect x="-10" y="-40" width="8" height="40" rx="3" fill="${pa}"/><rect x="2" y="-40" width="8" height="40" rx="3" fill="${pa}"/><ellipse cx="-6" cy="0" rx="7" ry="3" fill="#222"/><ellipse cx="6" cy="0" rx="7" ry="3" fill="#222"/>`;}
  if(pose==='walk'){legs=`<path d="M-3 -40 L-13 0 M4 -40 L12 0" stroke="${pa}" stroke-width="8" stroke-linecap="round"/><ellipse cx="-14" cy="0" rx="7" ry="3" fill="#222"/><ellipse cx="14" cy="0" rx="7" ry="3" fill="#222"/>`;armL='M-12 -70 L-20 -46';armR='M12 -70 L22 -48';}
  if(pose==='sit'){bodyY=-80;legs=`<path d="M-6 -40 L18 -40 L18 0 M4 -40 L26 -40 L26 0" stroke="${pa}" stroke-width="8" stroke-linecap="round" fill="none"/>`;armL='M-12 -72 L2 -50';armR='M12 -72 L20 -50';hL=[2,-50];hR=[20,-50];}
  if(pose==='kneel'){bodyY=-62;legs=`<path d="M-4 -24 L8 -4 L30 -4 M4 -24 L14 -2" stroke="${pa}" stroke-width="8" stroke-linecap="round" fill="none"/>`;armL='M-12 -54 L-24 -14';armR='M12 -54 L-10 -12';hL=[-24,-14];hR=[-10,-12];}
  if(pose==='cheer'){legs=`<rect x="-10" y="-40" width="8" height="40" rx="3" fill="${pa}"/><rect x="2" y="-40" width="8" height="40" rx="3" fill="${pa}"/>`;armL='M-12 -70 L-22 -104';armR='M12 -70 L22 -104';hL=[-22,-104];hR=[22,-104];}
  if(pose==='kick'){legs=`<path d="M-3 -40 L-8 0 M4 -40 L26 -18" stroke="${pa}" stroke-width="8" stroke-linecap="round"/>`;armL='M-12 -70 L-26 -56';armR='M12 -70 L24 -58';}
  if(pose==='reach'){legs=`<rect x="-10" y="-40" width="8" height="40" rx="3" fill="${pa}"/><rect x="2" y="-40" width="8" height="40" rx="3" fill="${pa}"/>`;armR='M12 -70 L22 -112';hR=[22,-112];}
  if(pose==='stir'){legs=`<rect x="-10" y="-40" width="8" height="40" rx="3" fill="${pa}"/><rect x="2" y="-40" width="8" height="40" rx="3" fill="${pa}"/>`;armL='M-12 -70 L6 -50';armR='M12 -70 L28 -52';hL=[6,-50];hR=[28,-52];}
  const hy=bodyY-12;
  const hat=o.hat?`<path d="M-12 ${hy-6} Q0 ${hy-26} 12 ${hy-6} Z" fill="${o.hat}"/>`:'';
  const party=o.party?`<path d="M-6 ${hy-9} L0 ${hy-34} L6 ${hy-9} Z" fill="${o.party}"/><circle cx="0" cy="${hy-34}" r="3" fill="#fff"/>`:'';
  const scarf=o.scarf?`<rect x="-12" y="${bodyY}" width="24" height="7" fill="${o.scarf}"/>`:'';
  return g(x,y,s,`<g transform="scale(${f} 1)">${legs}<rect x="-13" y="${bodyY}" width="26" height="${pose==='kneel'?38:40}" rx="9" fill="${sh}"/>${scarf}
  <path d="${armL} ${armR}" stroke="${sh}" stroke-width="7" stroke-linecap="round" fill="none"/>
  <circle cx="${hL[0]}" cy="${hL[1]}" r="4" fill="${sk}"/><circle cx="${hR[0]}" cy="${hR[1]}" r="4" fill="${sk}"/>
  <circle cx="0" cy="${hy}" r="11" fill="${sk}"/><path d="M-11 ${hy} A11 11 0 0 1 11 ${hy} Q0 ${hy-6} -11 ${hy}Z" fill="${hr}"/>${hat}${party}</g>`);
}
const sky=(c1,c2)=>`<defs><linearGradient id="sk${c1.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="640" height="400" fill="url(#sk${c1.slice(1)})"/>`;
const ground=(y,c,c2)=>`<rect y="${y}" width="640" height="${400-y}" fill="${c}"/>${c2?`<rect y="${y}" width="640" height="6" fill="${c2}"/>`:''}`;
const sun=(x,y)=>`<circle cx="${x}" cy="${y}" r="44" fill="#ffd54a" opacity=".25"/><circle cx="${x}" cy="${y}" r="28" fill="#ffcc33"/>`;
const cloud=(x,y,s=1,c='#fff')=>g(x,y,s,`<circle cx="0" cy="0" r="18" fill="${c}"/><circle cx="20" cy="-8" r="22" fill="${c}"/><circle cx="42" cy="0" r="17" fill="${c}"/><rect x="0" y="0" width="42" height="17" fill="${c}"/>`);
const tree=(x,y,s=1,c='#3f8f3a')=>g(x,y,s,`<rect x="-7" y="-55" width="14" height="55" fill="#7a5230"/><circle cx="0" cy="-88" r="36" fill="${c}"/><circle cx="-26" cy="-66" r="24" fill="${c}"/><circle cx="26" cy="-66" r="24" fill="${c}"/><circle cx="-10" cy="-98" r="14" fill="#fff" opacity=".12"/>`);
const bench=(x,y)=>g(x,y,1,`<rect x="-46" y="-56" width="92" height="7" rx="2" fill="#8b5a2b"/><rect x="-46" y="-46" width="92" height="6" rx="2" fill="#8b5a2b"/><rect x="-48" y="-34" width="96" height="8" rx="2" fill="#a0692f"/><rect x="-42" y="-27" width="6" height="27" fill="#555"/><rect x="36" y="-27" width="6" height="27" fill="#555"/>`);
const dog=(x,y,c='#a0522d')=>g(x,y,1,`<path d="M-18 -18 L-24 0 M-8 -16 L-10 0 M10 -16 L12 0 M18 -18 L22 0" stroke="${c}" stroke-width="5" stroke-linecap="round"/><ellipse cx="0" cy="-24" rx="24" ry="11" fill="${c}"/><circle cx="26" cy="-36" r="10" fill="${c}"/><ellipse cx="22" cy="-42" rx="4" ry="8" fill="#5c2e12"/><circle cx="30" cy="-38" r="1.8" fill="#111"/><path d="M-22 -28 Q-34 -40 -30 -46" stroke="${c}" stroke-width="4" fill="none"/>`);
const ball=(x,y,r=8,c='#ffd23f')=>`<circle cx="${x}" cy="${y-r}" r="${r}" fill="${c}" stroke="rgba(0,0,0,.25)"/>`;
const shop=(x,t,w,h,c,label,aw)=>`<rect x="${x}" y="${t}" width="${w}" height="${h}" fill="${c}"/><rect x="${x+10}" y="${t+14}" width="${w-20}" height="24" fill="#fff"/><text x="${x+w/2}" y="${t+31}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#222">${label}</text>
<g>${Array.from({length:Math.floor((w-20)/16)},(_,i)=>`<rect x="${x+10+i*16}" y="${t+46}" width="16" height="16" fill="${i%2?'#fff':aw}"/>`).join('')}</g>
<rect x="${x+12}" y="${t+70}" width="${w*0.5}" height="${h-84}" fill="#bfe0f2" stroke="#fff" stroke-width="3"/><rect x="${x+w*0.62+6}" y="${t+76}" width="${w*0.24}" height="${h-76}" fill="#5b3a29"/>`;
const umb=(x,y,c)=>`<path d="M${x-34} ${y} Q${x} ${y-44} ${x+34} ${y} Z" fill="${c}"/><path d="M${x} ${y} L${x} ${y+34}" stroke="#333" stroke-width="2.5"/>`;
const rain=(n=70)=>{let s='';for(let i=0;i<n;i++){const x=(i*97)%640,y=(i*53)%380;s+=`<path d="M${x} ${y} l-5 14" stroke="#cfe0ee" stroke-width="2" opacity=".8"/>`}return s};
const snowfall=(n=80)=>{let s='';for(let i=0;i<n;i++){s+=`<circle cx="${(i*89)%640}" cy="${(i*47)%390}" r="${2+i%3}" fill="#fff" opacity=".9"/>`}return s};
const fruitPile=(x,y,c,n=5)=>Array.from({length:n},(_,i)=>`<circle cx="${x+(i%3)*12-12+(i>2?6:0)}" cy="${y-(i>2?16:6)}" r="7" fill="${c}"/>`).join('');
const stall=(x,y,c,fr)=>g(x,y,1,`<path d="M-62 -150 L62 -150 L70 -126 L-70 -126Z" fill="${c}"/>${[-48,-24,0,24,48].map(i=>`<rect x="${i-6}" y="-150" width="12" height="24" fill="#fff" opacity=".85"/>`).join('')}<rect x="-62" y="-126" width="4" height="126" fill="#666"/><rect x="58" y="-126" width="4" height="126" fill="#666"/><rect x="-66" y="-52" width="132" height="12" fill="#8b5a2b"/><rect x="-60" y="-40" width="120" height="40" fill="#a0692f"/>${fruitPile(-34,-52,fr[0])}${fruitPile(0,-52,fr[1])}${fruitPile(34,-52,fr[2])}`);
const table=(x,y,w,c='#8b5a2b',h=46)=>`<rect x="${x-w/2}" y="${y-h}" width="${w}" height="9" rx="2" fill="${c}"/><rect x="${x-w/2+8}" y="${y-h+9}" width="7" height="${h-9}" fill="${c}"/><rect x="${x+w/2-15}" y="${y-h+9}" width="7" height="${h-9}" fill="${c}"/>`;
const plate=(x,y)=>`<ellipse cx="${x}" cy="${y}" rx="14" ry="4" fill="#fff" stroke="#bbb"/>`;
const glass=(x,y)=>`<path d="M${x-5} ${y-18} L${x+5} ${y-18} L${x+4} ${y} L${x-4} ${y}Z" fill="#dff1fb" stroke="#9cc"/>`;
const cup=(x,y,c='#fff')=>`<rect x="${x-7}" y="${y-12}" width="14" height="12" rx="3" fill="${c}" stroke="#999"/><path d="M${x+7} ${y-9} q6 3 0 7" stroke="#999" fill="none"/>`;
const house=(x,t,w,h,c,snow)=>`<rect x="${x+w*0.68}" y="${t-34}" width="16" height="30" fill="#7a3d2e"/>${snow?`<path d="M${x+w*0.68+8} ${t-40} q-10 -14 2 -26 q12 -12 0 -26" stroke="#d9dde3" stroke-width="7" fill="none" opacity=".8"/>`:''}<path d="M${x-10} ${t} L${x+w/2} ${t-50} L${x+w+10} ${t} Z" fill="${snow?'#f4f7fb':'#8a3b2b'}"/><rect x="${x}" y="${t}" width="${w}" height="${h}" fill="${c}"/><rect x="${x+14}" y="${t+18}" width="26" height="24" fill="#ffe9a8" stroke="#fff" stroke-width="3"/><rect x="${x+w-40}" y="${t+18}" width="26" height="24" fill="#ffe9a8" stroke="#fff" stroke-width="3"/><rect x="${x+w/2-12}" y="${t+h-44}" width="24" height="44" fill="#2f4858"/>`;
const balloon=(x,y,c)=>`<path d="M${x} ${y+30} q-6 20 4 44" stroke="#888" fill="none"/><ellipse cx="${x}" cy="${y}" rx="17" ry="21" fill="${c}"/><ellipse cx="${x-6}" cy="${y-8}" rx="4" ry="6" fill="#fff" opacity=".35"/>`;
const present=(x,y,c,r)=>`<rect x="${x-14}" y="${y-22}" width="28" height="22" fill="${c}"/><rect x="${x-3}" y="${y-22}" width="6" height="22" fill="${r}"/><rect x="${x-14}" y="${y-14}" width="28" height="5" fill="${r}"/>`;
const shelf=(x,t,w,h)=>{let b=`<rect x="${x}" y="${t}" width="${w}" height="${h}" fill="#7a5230"/>`;const rows=4,rh=(h-10)/rows,cols=['#c0392b','#2e86c1','#f1c40f','#27ae60','#8e44ad','#e67e22','#16a085'];for(let r=0;r<rows;r++){let cx=x+8;let i=r*3;while(cx<x+w-14){const bw=9+((i*7)%8);b+=`<rect x="${cx}" y="${t+6+r*rh+((i%3)*3)}" width="${bw}" height="${rh-6-((i%3)*3)}" fill="${cols[i%7]}"/>`;cx+=bw+2;i++}b+=`<rect x="${x}" y="${t+4+(r+1)*rh}" width="${w}" height="5" fill="#5c3c20"/>`}return b};
const flower=(x,y,c,h=34)=>`<path d="M${x} ${y} L${x} ${y-h}" stroke="#2f7d32" stroke-width="3"/><circle cx="${x-6}" cy="${y-h}" r="6" fill="${c}"/><circle cx="${x+6}" cy="${y-h}" r="6" fill="${c}"/><circle cx="${x}" cy="${y-h-6}" r="6" fill="${c}"/><circle cx="${x}" cy="${y-h+6}" r="6" fill="${c}"/><circle cx="${x}" cy="${y-h}" r="4" fill="#ffd54a"/>`;

const S={
park:()=>sky('#7cc6f2','#cdeefc')+sun(560,70)+cloud(120,70,1.1)+cloud(360,50,.8)+ground(270,'#6fbf4e','#5aa83d')+tree(60,290,1.2)+tree(250,280,.9,'#4f9e44')+tree(600,300,1.3,'#3a8a35')+
  `<path d="M40 330 L190 330 L220 370 L70 370Z" fill="#d8323c"/><path d="M60 343 L200 343 M80 356 L210 356" stroke="#fff" stroke-width="3" opacity=".7"/>`+
  `<rect x="180" y="318" width="30" height="20" rx="4" fill="#c8873a"/><path d="M182 318 Q195 300 208 318" stroke="#8b5a2b" stroke-width="3" fill="none"/>`+
  P(90,352,{pose:'sit',shirt:'#2a9d8f',skin:1,hair:2})+P(140,352,{pose:'sit',shirt:'#f4a261',skin:1,hair:0,flip:1})+P(165,352,{pose:'sit',shirt:'#e9c46a',skin:1,s:.65,hair:2})+
  bench(340,320)+P(318,320,{pose:'sit',shirt:'#6d597a',skin:4,hair:4,s:.95})+P(360,320,{pose:'sit',shirt:'#b56576',skin:4,hair:4,s:.95})+
  dog(480,350)+ball(545,352,9),
rainstreet:()=>sky('#8e9aa6','#b8c2cb')+cloud(60,50,1.3,'#9aa5b0')+cloud(420,40,1.5,'#a3adb7')+
  shop(20,120,180,170,'#c9a27e','BAKERY','#e76f51')+shop(210,110,170,180,'#7fa38a','PHARMACY','#2a9d8f')+shop(390,130,90,160,'#b5838d','BOOKS','#6d597a')+
  ground(290,'#7d8790')+`<rect y="290" width="640" height="18" fill="#a9b1b8"/>`+
  `<g transform="translate(430 330)"><rect x="0" y="-150" width="200" height="140" rx="12" fill="#d62828"/>${[0,1,2,3].map(i=>`<rect x="${12+i*46}" y="-138" width="38" height="30" rx="4" fill="#cfe6f5"/><rect x="${12+i*46}" y="-90" width="38" height="30" rx="4" fill="#cfe6f5"/>`).join('')}<rect x="0" y="-104" width="200" height="6" fill="#f2c94c"/><circle cx="40" cy="-8" r="16" fill="#222"/><circle cx="160" cy="-8" r="16" fill="#222"/><circle cx="40" cy="-8" r="6" fill="#999"/><circle cx="160" cy="-8" r="6" fill="#999"/></g>`+
  `<rect x="400" y="230" width="5" height="80" fill="#555"/><rect x="386" y="214" width="34" height="22" rx="3" fill="#1d3557"/><text x="403" y="230" text-anchor="middle" font-family="Arial" font-size="11" fill="#fff" font-weight="700">BUS</text>`+
  P(80,340,{pose:'walk',shirt:'#264653',skin:2})+umb(80,236,'#1e6fd9')+P(200,350,{pose:'walk',shirt:'#e76f51',skin:0,hair:3,flip:1})+umb(200,246,'#d62828')+P(320,345,{pose:'walk',shirt:'#457b9d',skin:3,hair:1})+umb(320,241,'#f2c40f')+rain(),
kitchen:()=>`<rect width="640" height="400" fill="#f3e9dc"/><rect x="380" y="40" width="160" height="110" fill="#bfe3f7" stroke="#fff" stroke-width="8"/><path d="M460 40 L460 150 M380 95 L540 95" stroke="#fff" stroke-width="5"/>`+
  `<rect x="40" y="40" width="300" height="80" fill="#c8a27a"/>${[0,1,2,3].map(i=>`<rect x="${48+i*74}" y="48" width="66" height="64" fill="#d9b48f"/><circle cx="${104+i*74}" cy="80" r="3" fill="#7a5230"/>`).join('')}`+
  P(190,310,{pose:'stir',shirt:'#2a9d8f',skin:2,hair:2,s:1.5})+P(400,310,{pose:'stand',shirt:'#e07a5f',skin:0,hair:3,flip:1,s:1.5})+
  `<rect x="30" y="236" width="580" height="16" fill="#6b4f3a"/><rect x="30" y="252" width="580" height="48" fill="#a47551"/>`+
  `<rect x="200" y="214" width="60" height="22" rx="4" fill="#555"/><rect x="196" y="208" width="68" height="8" rx="3" fill="#333"/><path d="M212 204 q-8 -14 4 -26 q10 -10 0 -24 M238 202 q-8 -14 4 -26 q10 -10 0 -24" stroke="#fff" stroke-width="4" fill="none" opacity=".8"/>`+
  `<rect x="440" y="220" width="70" height="16" fill="#e9d8a6"/><circle cx="460" cy="216" r="7" fill="#e63946"/><circle cx="478" cy="217" r="6" fill="#2a9d8f"/><path d="M492 222 L510 208" stroke="#999" stroke-width="3"/>`+
  `<rect y="300" width="640" height="100" fill="#d4c1a8"/>`+table(320,392,300,'#8b5a2b',60)+plate(220,334)+plate(290,334)+plate(360,334)+plate(430,334)+glass(250,334)+glass(395,334),
market:()=>sky('#6ec1f0','#d6f0fb')+sun(80,70)+cloud(400,60)+ground(300,'#c9b79c','#b39f82')+`<rect y="250" width="640" height="50" fill="#e5d9c4"/>`+
  stall(120,330,'#e63946',['#e63946','#f4a261','#c1121f'])+stall(320,330,'#2a9d8f',['#f9c74f','#90be6d','#f9844a'])+stall(520,330,'#f4a261',['#43aa8b','#577590','#90be6d'])+
  P(300,262,{pose:'stand',shirt:'#264653',skin:1,hair:0,s:.8})+P(430,370,{pose:'stand',shirt:'#9b5de5',skin:3,hair:3,flip:1})+`<rect x="400" y="318" width="22" height="26" rx="3" fill="#f1faee" stroke="#999"/><circle cx="406" cy="316" r="4" fill="#90be6d"/>`+P(220,372,{pose:'walk',shirt:'#f15bb5',skin:0,hair:1}),

station:()=>`<rect width="640" height="400" fill="#d9e2ea"/><path d="M0 0 L640 0 L640 60 L0 90Z" fill="#5c6b7a"/>${[60,200,340,480,620].map(x=>`<rect x="${x}" y="60" width="10" height="240" fill="#4a5866"/>`).join('')}`+
  `<g transform="translate(20 260)"><rect x="0" y="-130" width="600" height="120" rx="20" fill="#2d6a4f"/><rect x="0" y="-60" width="600" height="14" fill="#f2c94c"/>${[0,1,2,3,4,5,6].map(i=>`<rect x="${30+i*80}" y="-112" width="56" height="40" rx="6" fill="#cde8f6"/>`).join('')}<rect x="560" y="-110" width="26" height="90" fill="#1b4332"/></g>`+
  `<rect y="270" width="640" height="130" fill="#a7a9ac"/><rect y="270" width="640" height="10" fill="#f2c94c"/>`+
  `<circle cx="320" cy="110" r="34" fill="#fff" stroke="#333" stroke-width="5"/><path d="M320 110 L320 86 M320 110 L301 99" stroke="#111" stroke-width="4" stroke-linecap="round"/><rect x="316" y="40" width="8" height="38" fill="#333"/>`+
  `<rect x="470" y="96" width="70" height="40" rx="4" fill="#1d3557"/><text x="505" y="122" text-anchor="middle" font-family="Arial" font-size="18" font-weight="700" fill="#fff">4</text><text x="505" y="90" text-anchor="middle" font-family="Arial" font-size="11" font-weight="700" fill="#1d3557">PLATFORM</text>`+
  P(140,370,{shirt:'#e76f51',skin:1,hair:2})+`<rect x="160" y="330" width="34" height="40" rx="5" fill="#5e60ce"/><path d="M168 330 L168 316 L186 316 L186 330" stroke="#333" stroke-width="3" fill="none"/>`+
  P(300,360,{pose:'walk',shirt:'#3a86ff',skin:4,hair:3})+`<rect x="320" y="330" width="26" height="32" rx="4" fill="#ff006e"/><path d="M318 316 L326 332" stroke="#333" stroke-width="3"/><circle cx="324" cy="364" r="4" fill="#222"/><circle cx="342" cy="364" r="4" fill="#222"/>`+P(470,375,{shirt:'#2a9d8f',skin:2,hair:0,flip:1}),
beach:()=>sky('#4fb3ea','#bfe7fa')+sun(540,70)+`<path d="M60 60 q8 -8 16 0 q8 -8 16 0 M160 90 q6 -6 12 0 q6 -6 12 0" stroke="#333" stroke-width="2.5" fill="none"/>`+
  `<rect y="170" width="640" height="90" fill="#1d8fd1"/><path d="M0 190 q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/>`+
  `<circle cx="200" cy="214" r="9" fill="${SK[1]}"/><path d="M188 222 q12 -6 24 0" stroke="#fff" stroke-width="3" fill="none"/><path d="M178 214 L190 206" stroke="${SK[1]}" stroke-width="5" stroke-linecap="round"/>`+
  `<rect y="250" width="640" height="150" fill="#f4d58d"/><path d="M0 250 q80 10 160 0 t160 0 t160 0 t160 0" fill="#fff" opacity=".4"/>`+
  `<path d="M150 360 L150 270" stroke="#555" stroke-width="4"/><path d="M90 280 Q150 220 210 280 Z" fill="#ef476f"/><path d="M120 280 Q150 228 150 280 M180 280 Q150 228 150 280" fill="#ffd166"/>`+
  P(260,370,{pose:'kneel',shirt:'#ffd166',skin:0,hair:3,s:.75})+`<path d="M290 368 L292 340 L300 340 L300 332 L310 332 L310 340 L322 340 L322 332 L332 332 L332 340 L340 340 L342 368Z" fill="#e0b85c" stroke="#c99a3b"/><rect x="246" y="352" width="16" height="16" fill="#e63946"/>`+
  `<g transform="translate(430 350)"><rect x="0" y="-100" width="180" height="84" rx="10" fill="#fff"/><rect x="120" y="-130" width="60" height="40" rx="6" fill="#fff"/><path d="M0 -60 L180 -60" stroke="#f78fb3" stroke-width="10"/><text x="60" y="-72" text-anchor="middle" font-family="Arial" font-size="15" font-weight="700" fill="#c2185b">ICE CREAM</text><rect x="20" y="-48" width="70" height="28" fill="#cde8f6"/><circle cx="36" cy="-12" r="14" fill="#222"/><circle cx="150" cy="-12" r="14" fill="#222"/></g>`+
  P(400,372,{shirt:'#06d6a0',skin:2,hair:0,s:.9}),
library:()=>`<rect width="640" height="400" fill="#efe6d8"/>`+shelf(20,30,180,250)+shelf(220,30,180,250)+shelf(440,30,180,250)+
  `<rect y="290" width="640" height="110" fill="#b08968"/>`+
  P(470,300,{pose:'reach',shirt:'#5e548e',skin:3,hair:1})+
  P(130,330,{pose:'sit',shirt:'#3a86ff',skin:0,hair:3})+P(300,330,{pose:'sit',shirt:'#e76f51',skin:2,hair:0,flip:1})+
  table(215,372,250,'#6f4518',70)+`<rect x="122" y="286" width="44" height="14" fill="#f8f9fa" stroke="#999"/><path d="M144 286 L144 300" stroke="#999"/><rect x="250" y="276" width="46" height="26" rx="2" fill="#343a40"/><rect x="246" y="300" width="56" height="4" fill="#495057"/><path d="M205 302 L205 270 L222 256" stroke="#333" stroke-width="3" fill="none"/><path d="M212 248 L236 256 L226 268Z" fill="#ffd166"/>`,
party:()=>`<rect width="640" height="400" fill="#fde2e4"/><rect y="300" width="640" height="100" fill="#c9ada7"/>`+
  `<path d="M120 40 Q320 90 520 40" stroke="#888" fill="none"/>${'HAPPY BIRTHDAY'.split('').map((ch,i)=>ch===' '?'':`<path d="M${136+i*27} ${44+Math.sin(i/13*Math.PI)*30} l24 0 l-12 26z" fill="${['#ef476f','#ffd166','#06d6a0','#118ab2'][i%4]}"/><text x="${148+i*27}" y="${60+Math.sin(i/13*Math.PI)*30}" text-anchor="middle" font-family="Arial" font-size="12" font-weight="700" fill="#fff">${ch}</text>`).join('')}`+
  balloon(60,120,'#ef476f')+balloon(95,150,'#118ab2')+balloon(560,110,'#ffd166')+balloon(595,145,'#06d6a0')+
  P(150,330,{shirt:'#118ab2',skin:1,hair:0})+P(240,320,{shirt:'#ef476f',skin:0,hair:3,s:.7,party:'#ffd166'})+P(410,330,{shirt:'#06d6a0',skin:2,hair:2,flip:1})+P(500,330,{shirt:'#8338ec',skin:4,hair:4,flip:1})+
  table(320,380,300,'#f8f9fa',90)+`<rect x="280" y="250" width="80" height="40" rx="6" fill="#fff" stroke="#e5989b" stroke-width="3"/><rect x="280" y="262" width="80" height="6" fill="#e5989b"/>${[292,308,324,340].map(x=>`<rect x="${x}" y="232" width="4" height="18" fill="#118ab2"/><path d="M${x+2} 224 q-4 5 0 8 q4 -3 0 -8" fill="#ff9f1c"/>`).join('')}`+present(210,290,'#8338ec','#ffd166')+present(430,290,'#06d6a0','#ef476f'),

garden:()=>sky('#80c9f2','#d9f2fc')+sun(560,64)+cloud(200,60)+ground(250,'#78c25a','#63ad47')+
  `<path d="M0 230 L640 230" stroke="#c49a6c" stroke-width="4"/>${Array.from({length:33},(_,i)=>`<rect x="${i*20}" y="190" width="14" height="62" fill="#d4a373"/>`).join('')}`+
  `<rect x="450" y="150" width="140" height="110" fill="#8d6346"/><path d="M440 152 L520 110 L600 152Z" fill="#5c3d2e"/><rect x="505" y="190" width="34" height="70" fill="#6b4630"/>`+tree(60,260,1.1)+
  [80,120,160,200,240,280,320,360].map((x,i)=>flower(x,330,['#e63946','#ffd60a','#9d4edd'][i%3],30+(i%2)*10)).join('')+[100,150,200,250,300].map((x,i)=>flower(x,372,['#ffd60a','#9d4edd','#e63946'][i%3],28)).join('')+
  P(330,368,{pose:'kneel',shirt:'#f4a261',skin:2,hair:0,flip:1})+P(470,360,{shirt:'#3a5a40',skin:0,hair:4})+`<g transform="translate(500 312)"><rect x="0" y="-16" width="30" height="22" rx="4" fill="#2a9d8f"/><path d="M30 -10 L52 -26" stroke="#2a9d8f" stroke-width="5"/><path d="M4 -16 q11 -16 22 0" stroke="#2a9d8f" stroke-width="3" fill="none"/><path d="M54 -24 l10 14 M56 -26 l14 8" stroke="#7fd3f7" stroke-width="2"/></g>`,
cafe:()=>`<rect width="640" height="400" fill="#f1e4d3"/><rect x="380" y="30" width="220" height="110" rx="6" fill="#2d2a26"/><text x="490" y="60" text-anchor="middle" font-family="Arial" font-size="18" font-weight="700" fill="#fff">MENU</text>${['Latte 3.20','Tea 2.10','Cake 3.50'].map((t,i)=>`<text x="400" y="${86+i*20}" font-family="Arial" font-size="13" fill="#f1e4d3">${t}</text>`).join('')}`+
  P(490,250,{shirt:'#1d3557',skin:1,hair:0})+`<rect x="360" y="230" width="270" height="18" fill="#6b4f3a"/><rect x="360" y="248" width="270" height="70" fill="#8b5e3c"/><rect x="380" y="180" width="54" height="50" rx="6" fill="#adb5bd"/><rect x="390" y="196" width="34" height="18" fill="#343a40"/>`+cup(450,230)+`<rect x="540" y="208" width="70" height="22" rx="10" fill="#fff" opacity=".7"/><path d="M552 222 q8 -14 16 0 M574 222 q8 -14 16 0" fill="#e9c46a"/>`+
  `<rect y="318" width="640" height="82" fill="#c9a27e"/>`+
  P(70,360,{pose:'sit',shirt:'#e76f51',skin:2,hair:3})+P(210,360,{pose:'sit',shirt:'#2a9d8f',skin:0,hair:1,flip:1})+table(140,388,130,'#5c3d2e',60)+cup(120,328,'#fff')+cup(160,328,'#fff')+
  P(250,250,{pose:'sit',shirt:'#9b5de5',skin:4,hair:4})+table(300,280,80,'#5c3d2e',50)+cup(310,230)+`<rect x="262" y="194" width="30" height="20" fill="#fff" stroke="#999"/>`,
snow:()=>sky('#c9d3dc','#eef2f6')+house(30,150,150,120,'#b5654a',1)+house(240,140,160,130,'#6b8fad',1)+house(460,155,150,115,'#c9a227',1)+
  ground(270,'#fbfdff')+`<path d="M0 270 q160 -10 320 0 t320 0" fill="#fff"/>`+
  `<circle cx="300" cy="350" r="32" fill="#fff" stroke="#dde3ea"/><circle cx="300" cy="300" r="22" fill="#fff" stroke="#dde3ea"/><rect x="284" y="262" width="32" height="16" fill="#222"/><rect x="278" y="276" width="44" height="5" fill="#222"/><rect x="282" y="316" width="36" height="7" fill="#e63946"/><path d="M300 302 l12 3 l-12 3z" fill="#f77f00"/><circle cx="293" cy="294" r="2.4" fill="#222"/><circle cx="307" cy="294" r="2.4" fill="#222"/>`+
  P(230,380,{shirt:'#e63946',skin:0,hair:3,s:.72,hat:'#1d3557',scarf:'#ffd60a'})+P(370,380,{shirt:'#2a9d8f',skin:2,hair:0,s:.7,hat:'#e63946',flip:1})+P(540,370,{pose:'walk',shirt:'#3d405b',skin:1,hair:2,hat:'#6d6875',scarf:'#bc4749'})+snowfall(),
football:()=>sky('#7cc6f2','#d3effc')+cloud(80,60)+cloud(420,50,.8)+tree(40,210,1)+tree(130,200,.8)+tree(560,210,1.1)+ground(200,'#5fae45')+
  `<path d="M0 260 L640 260" stroke="#fff" stroke-width="3" opacity=".6"/>`+
  `<g transform="translate(470 300)"><path d="M0 0 L0 -110 L150 -110 L150 0" stroke="#fff" stroke-width="7" fill="none"/>${[20,40,60,80,100,120,140].map(x=>`<path d="M${x} -110 L${x} 0" stroke="#fff" opacity=".4"/>`).join('')}${[-90,-70,-50,-30,-10].map(y=>`<path d="M0 ${y} L150 ${y}" stroke="#fff" opacity=".4"/>`).join('')}</g>`+
  P(540,300,{pose:'cheer',shirt:'#ffd60a',skin:1,hair:2})+P(330,330,{pose:'kick',shirt:'#d62828',skin:2,hair:0})+ball(368,318,9,'#fff')+P(240,320,{pose:'walk',shirt:'#1d4ed8',skin:0,hair:3})+P(180,345,{pose:'walk',shirt:'#d62828',skin:4,hair:1,flip:1})+
  `<rect y="352" width="640" height="48" fill="#4c9a37"/>`+P(60,392,{pose:'cheer',shirt:'#6d597a',skin:0,hair:1,s:.85})+P(110,392,{shirt:'#f4a261',skin:3,hair:0,s:.85})+P(160,392,{shirt:'#264653',skin:1,hair:4,s:.85})
};
window.SCENES=k=>`<svg viewBox="0 0 640 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Picture to describe">${S[k]()}</svg>`;
})();
