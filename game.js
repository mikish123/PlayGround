/* Little Star — complete local idle-game logic */
(() => {
  'use strict';

  const SAVE_KEY = 'little-star-save-v1';
  const $ = (id) => document.getElementById(id);
  const makers = [
    {id:'dust', name:'Dust Mote', icon:'·', desc:'A patient speck of possibility', base:10, cost:1, cps:0.1, tone:'#c8b6ff'},
    {id:'glimmer', name:'Glimmer', icon:'✦', desc:'Small light, gathered gently', base:100, cost:1.15, cps:1, tone:'#ffcf83'},
    {id:'orbit', name:'Orbit Ring', icon:'◯', desc:'A quiet loop around the unknown', base:1100, cost:1.16, cps:8, tone:'#9ae5cb'},
    {id:'nebula', name:'Pocket Nebula', icon:'◉', desc:'A cloud with somewhere to grow', base:12000, cost:1.17, cps:47, tone:'#ec9db8'},
    {id:'pulsar', name:'Kind Pulsar', icon:'✺', desc:'A heartbeat at the edge of time', base:130000, cost:1.18, cps:260, tone:'#7ec9e8'},
    {id:'galaxy', name:'Tiny Galaxy', icon:'❉', desc:'A whole sky learning to bloom', base:1400000, cost:1.19, cps:1400, tone:'#c2a9ff'}
  ];
  const research = [
    {id:'tapping', name:'Gentle hands', icon:'☝', desc:'Tapping is 50% more powerful.', cost:25, test:s=>true},
    {id:'rate', name:'Long orbits', icon:'↻', desc:'All makers produce 25% more.', cost:75, test:s=>true},
    {id:'offline', name:'Patient heavens', icon:'◷', desc:'Earn 50% more while away, up to 8 hours.', cost:150, test:s=>true},
    {id:'spark', name:'Echo of light', icon:'✧', desc:'Stellar Sparks grant 10% more production.', cost:300, test:s=>true},
  ];

  const freshState = () => ({
    dust:0, lifetime:0, eraDust:0, bestRun:0, era:1, ascensions:0, sparks:0,
    makers:Object.fromEntries(makers.map(m=>[m.id,0])),
    research:Object.fromEntries(research.map(r=>[r.id,false])),
    buyMode:1, sound:true, lastSave:Date.now(), mission:0,
    achievements:{}, claimedMission:0
  });

  let state = freshState();
  let elapsedSinceSave = 0;
  let toastTimer = 0;

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (saved) state = {...freshState(), ...saved,
        makers:{...freshState().makers,...(saved.makers||{})},
        research:{...freshState().research,...(saved.research||{})},
        achievements:{...(saved.achievements||{})}};
    } catch (_) {}
    if (state.lastSave) {
      const seconds = Math.min((Date.now()-state.lastSave)/1000, state.research.offline ? 28800 : 14400);
      if (seconds > 60) {
        const earned = cps() * seconds * (state.research.offline ? 1.5 : 1);
        if (earned >= 1) {
          addDust(earned, false);
          setTimeout(()=>showModal('Welcome back', `Your little sky kept glowing. You gathered <b>${format(earned)}</b> stardust while you were away.`, '◷'), 400);
        }
      }
    }
  }

  function save() {
    state.lastSave = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    const label = $('save-label');
    if (label) label.textContent = 'ALL CAUGHT UP';
  }

  function format(n) {
    if (!Number.isFinite(n)) return '0';
    if (n < 1000) return n < 10 ? (n<1 ? n.toFixed(n<0.1?2:1).replace(/\.0$/,'') : Math.floor(n).toLocaleString()) : Math.floor(n).toLocaleString();
    const units=['K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc'];
    let i=-1;
    do {n/=1000;i++;} while(n>=1000 && i<units.length-1);
    return n.toFixed(n>=100?0:n>=10?1:2).replace(/\.0$/,'')+units[i];
  }

  function makerCost(m) {
    return Math.floor(m.base * Math.pow(m.cost,state.makers[m.id])) * (1 - prestigeEffect()*0.01);
  }

  function prestigeEffect() { return state.sparks * 2; }

  function cps() {
    let sum=0;
    for (const m of makers) sum += state.makers[m.id] * m.cps;
    let mult = state.research.rate ? 1.25 : 1;
    mult *= state.research.spark ? 1 + state.sparks*0.1 : 1;
    mult *= 1 + prestigeEffect()/100;
    mult *= 1 + state.era*0.05;
    return sum*mult;
  }

  function clickPower() {
    return (1 + state.research.tapping*0.5) * (1 + prestigeEffect()/100) * (1 + state.era*0.05);
  }

  function addDust(amount, interact=true) {
    state.dust += amount;
    state.lifetime += amount;
    state.eraDust += amount;
    state.bestRun = Math.max(state.bestRun, state.eraDust);
  }

  function buyQuantity(m) {
    if (state.buyMode === 'max') {
      let n=0,cost=0;
      while(n<1000) { const c=makerCost(m)*Math.pow(m.cost,n); if(cost+c>state.dust) break; cost+=c;n++; }
      return n;
    }
    return state.buyMode;
  }

  function buyCost(m, qty) {
    let cost=0;
    for(let i=0;i<qty;i++) cost += makerCost(m)*Math.pow(m.cost,i);
    return Math.floor(cost);
  }

  function buyMaker(m) {
    const qty=buyQuantity(m); if(!qty) return;
    const cost=buyCost(m,qty);
    if(state.dust>=cost) { state.dust-=cost; state.makers[m.id]+=qty; pulse(); toast(`${qty} × ${m.name} joined the sky`); }
  }

  function missionData() {
    const missions=[
      {title:'A first spark',copy:'Gather 100 stardust to seed your first constellation.',goal:100,reward:25},
      {title:'A little rhythm',copy:'Own 10 makers across your growing universe.',goal:10,reward:100,mode:'makers'},
      {title:'The patient glow',copy:'Reach 500 stardust per second.',goal:500,reward:750,mode:'cps'},
      {title:'A sky remembered',copy:'Gather 25,000 lifetime stardust.',goal:25000,reward:2000,mode:'lifetime'}
    ];
    return missions[Math.min(state.claimedMission,missions.length-1)];
  }
  function missionProgress(mi) {
    if(mi.mode==='makers') return Object.values(state.makers).reduce((a,b)=>a+b,0);
    if(mi.mode==='cps') return cps();
    if(mi.mode==='lifetime') return state.lifetime;
    return state.eraDust;
  }

  function checkMission() {
    const mi=missionData(); if(!mi) return;
    if(missionProgress(mi)>=mi.goal) {
      addDust(mi.reward,false); state.claimedMission++; toast(`Mission complete · +${format(mi.reward)} stardust`);
    }
  }

  function pulse() { const s=$('star-stage'); if(s){s.classList.remove('pulse');void s.offsetWidth;s.classList.add('pulse');} }

  function spark(x,y) {
    const box=$('star-stage').getBoundingClientRect();
    const el=document.createElement('span'); el.className='tap-spark'; el.textContent=Math.random()>0.5?'✦':'·';
    el.style.left=(x-box.left)+'px';el.style.top=(y-box.top)+'px';
    $('sparkles').appendChild(el);setTimeout(()=>el.remove(),900);
  }

  function renderMakers() {
    let owned=0; $('maker-list').innerHTML='';
    for(const m of makers) {
      const q=buyQuantity(m), cost=buyCost(m,q), count=state.makers[m.id]; owned+=count;
      const affordable=state.dust>=cost;
      const card=document.createElement('article'); card.className='maker-card'+(affordable?'':' locked');
      card.innerHTML=`<div class="maker-icon" style="--maker-tone:${m.tone}">${m.icon}</div><div class="maker-info"><div class="maker-title">${m.name} <span>${count}</span></div><div class="maker-desc">${m.desc}</div><div class="maker-yield"><b>+${format(m.cps*count*(cps()? (state.research.rate?1.25:1)*(1+prestigeEffect()/100)*(1+state.era*.05):1))}</b> / sec <span>·</span> <small>${format(count?m.cps*(state.research.rate?1.25:1)*(1+prestigeEffect()/100)*(1+state.era*.05):m.cps)} each</small></div></div><button class="buy-button" data-maker="${m.id}" ${affordable?'':'disabled'}><span>${q===1?'BUY':q+'×'}</span><b>${format(cost)} <i>✦</i></b></button>`;
      $('maker-list').appendChild(card);
    }
    $('maker-count').textContent=`${owned} / 6`;
  }

  function renderResearch() {
    $('research-list').innerHTML='';
    for(const r of research) {
      const owned=state.research[r.id];
      const card=document.createElement('article'); card.className='research-card'+(owned?' owned':'');
      card.innerHTML=`<div class="research-icon">${r.icon}</div><div class="research-copy"><strong>${r.name}</strong><p>${r.desc}</p></div><button class="research-buy" data-research="${r.id}" ${owned?'disabled':''}>${owned?'INNATE':`✧ ${r.cost}`}</button>`;
      $('research-list').appendChild(card);
    }
  }

  function constellation() {
    if(state.lifetime>=1e6) return ['The Great Bloom','Every orbit remembers a seed of light.'];
    if(state.lifetime>=100000) return ['The Silver Current','A river of small lights, moving toward wonder.'];
    if(state.lifetime>=10000) return ['The Patient Star','Its light has learned to stay.'];
    if(state.lifetime>=1000) return ['The First Constellation','A pattern appears among the pinpricks.'];
    return ['The Unnamed','Every new star begins as a tiny point of light.'];
  }

  function render() {
    $('dust-count').textContent=format(state.dust);
    $('rate-count').textContent=format(cps());
    $('click-count').text='+'+format(clickPower());
    $('lifetime-count').textContent=format(state.lifetime);
    $('insight-count').textContent=Object.values(state.research).filter(Boolean).length;
    $('spark-count').textContent=format(state.sparks);
    $('era-label').textContent=`ERA ${String(state.era).padStart(2,'0')} · ${state.era===1?'THE FIRST LIGHT':'A BRIGHTER SKY'}`;
    $('era-number').textContent=state.era;
    $('ascension-count').textContent=state.ascensions;
    $('best-run').textContent=format(state.bestRun);

    const goals=[100,1000,10000,100000,1000000,10000000];
    const goal=goals.find(g=>state.lifetime<g)||goals[goals.length-1];
    const prev=goals[goals.indexOf(goal)-1]||0;
    $('next-goal-label').textContent='NEXT: '+(state.lifetime<100?'FIRST CONSTELLATION':state.lifetime<1000?'A LITTLE RHYTHM':'AN OPENER SKY');
    $('next-goal-value').textContent=`${format(state.lifetime)} / ${format(goal)}`;
    $('goal-progress').style.width=`${Math.min(100,((state.lifetime-prev)/(goal-prev))*100)}%`;

    const mi=missionData();
    if(mi) {
      const mp=Math.min(1,missionProgress(mi)/mi.goal);
      $('mission-title').textContent=mi.title;$('mission-copy').textContent=mi.copy;$('mission-progress').textContent=`${format(missionProgress(mi))} / ${format(mi.goal)}`;$('mission-fill').style.width=(mp*100)+'%';
    }

    const [name,copy]=constellation(); $('constellation-name').textContent=name;$('constellation-copy').textContent=copy;$('stars-charted').textContent=format(state.lifetime/10);$('era-stats').textContent=format(state.eraDust)+' dust';

    const earned=Math.floor(Math.sqrt(state.lifetime/1000));
    const available=Math.max(0,earned-state.ascensions);
    const btn=$('prestige-button');
    if(available>0){btn.disabled=false;btn.innerHTML=`<span>✷</span><b>ASCEND · +${available}</b><small>Begin a brighter era</small>`;$('legacy-next').textContent=`You can earn ${available} Stellar Spark${available===1?'':'s'} now.`;}else{btn.disabled=true;btn.innerHTML='<span>✷</span><b>NOT YET</b><small>Need 1,000 lifetime stardust</small>';$('legacy-next').textContent='Gather 1,000 lifetime stardust to begin earning Stellar Sparks.';}

    renderMakers();
  }

  function prestige() {
    if($('prestige-button').disabled) return;
    showModal('Your universe blooms.', 'This sky will return to quiet, but its light remains with you.', '✷', ()=>{
      const earned=Math.floor(Math.sqrt(state.lifetime/1000));
      if(earned<=0)return;
      state.sparks+=earned;state.ascensions++;state.era++;state.dust=0;state.eraDust=0;state.makers=Object.fromEntries(makers.map(m=>[m.id,0]));state.claimedMission=0;save();render();toast(`Era ${state.era} began · +${earned} Stellar Sparks`);
    }, 'Ascend');
  }

  function toast(text) {
    const el=$('toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2200);
  }

  function showModal(title,body,symbol='✷',action=null,actionLabel='Lovely') {
    $('modal-title').textContent=title;$('modal-body').innerHTML=body;$('modal-symbol').textContent=symbol;$('modal-action').textContent=actionLabel;
    $('modal-backdrop').classList.remove('hidden');
    $('modal-action').onclick=()=>{$('modal-backdrop').classList.add('hidden');if(action)action();};
  }

  function bind() {
    $('star-button').addEventListener('click',(e)=>{const amount=clickPower();addDust(amount);spark(e.clientX,e.clientY);pulse();checkMission();render();if(state.sound){} });
    document.querySelectorAll('.buy-mode').forEach(b=>b.addEventListener('click',()=>{state.buyMode=b.dataset.mode==='max'?'max':Number(b.dataset.mode);document.querySelectorAll('.buy-mode').forEach(x=>x.classList.toggle('selected',x===b));render();}));
    $('maker-list').addEventListener('click',(e)=>{const b=e.target.closest('[data-maker]');if(b)buyMaker(makers.find(m=>m.id===b.dataset.maker));render();});
    $('research-list').addEventListener('click',(e)=>{const b=e.target.closest('[data-research]');if(!b)return;const r=research.find(x=>x.id===b.dataset.research);if(!state.research[r.id] && state.sparks>=r.cost){state.sparks-=r.cost;state.research[r.id]=true;toast(`${r.name} researched`);render();}});
    document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.tab,.tab-panel').forEach(x=>x.classList.remove('active'));b.classList.add('active');$('panel-'+b.dataset.tab).classList.add('active');}));
    $('prestige-button').addEventListener('click',prestige);
    $('modal-close').addEventListener('click',()=>$('modal-backdrop').classList.add('hidden'));
    $('modal-backdrop').addEventListener('click',(e)=>{if(e.target===e.currentTarget)e.currentTarget.classList.add('hidden');});
    $('sound-toggle').addEventListener('click',()=>{state.sound=!state.sound;$('sound-toggle').textContent=state.sound?'♫':'♩';toast(state.sound?'Sound on':'Sound off');});
    $('settings-btn').addEventListener('click',()=>showModal('Quiet settings','Sound is <b>'+ (state.sound?'on':'off') +'</b>. Your save is stored only in this browser.','⚙',null));
    $('reset-link').addEventListener('click',()=>showModal('Begin from nothing?','This permanently clears your dust, makers, research, and Stellar Sparks.','×',()=>{localStorage.removeItem(SAVE_KEY);state=freshState();save();render();toast('The sky is quiet again');},'Reset save'));
  }

  load();bind();render();
  setInterval(()=>{if(cps()>0){addDust(cps()/10,false);checkMission();render();}elapsedSinceSave+=.1;if(elapsedSinceSave>=5){save();elapsedSinceSave=0;}},100);
})();
