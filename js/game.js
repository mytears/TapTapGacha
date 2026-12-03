(() => {
  'use strict';
  const {CARDS,BY_ID,RARITIES,PROFESSIONS,drawSummon}=GachaCatalog;
  const {compareCardOrder}=GachaCardOrder;
  const CHARACTER_COUNT=CARDS.filter(c=>c.type==='character').length;
  const ITEM_COUNT=CARDS.filter(c=>c.type==='item').length;
  const MONSTER_COUNT=CARDS.filter(c=>c.type==='monster').length;
  const $=id=>document.getElementById(id);
  const icon=name=>`<svg aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
  const tier=id=>RARITIES.find(r=>r.id===id);
  const rank=id=>RARITIES.findIndex(r=>r.id===id);
  const STORAGE='taptap-gacha-v1';
  const fresh=()=>({version:1,owned:{},favorites:[],total:0,draws:0,cardsSinceHigh:0,pending:null,sound:false,reduced:false});
  let saveWarning='';
  function sanitize(value) {
    if(!value || value.version!==1 || !value.owned || typeof value.owned!=='object' || Array.isArray(value.owned)) throw new Error('지원하지 않는 저장 파일입니다.');
    const next=fresh();
    for(const [id,entry] of Object.entries(value.owned)) {
      if(!BY_ID[id] || !entry || !Number.isSafeInteger(entry.count) || entry.count<1 || entry.count>100000000) continue;
      next.owned[id]={count:entry.count,last:Number.isFinite(entry.last)?Math.max(0,entry.last):0,first:Number.isFinite(entry.first)?Math.max(0,entry.first):0};
    }
    next.total=Object.values(next.owned).reduce((sum,e)=>sum+e.count,0);
    next.draws=Math.floor(next.total/10);
    // Older saves have no ordered draw history, so start the new guarantee at zero.
    next.cardsSinceHigh=Number.isSafeInteger(value.cardsSinceHigh)&&value.cardsSinceHigh>=0&&value.cardsSinceHigh<100?value.cardsSinceHigh:0;
    next.favorites=Array.isArray(value.favorites)?[...new Set(value.favorites.filter(id=>BY_ID[id] && next.owned[id]))]:[];
    next.sound=value.sound===true; next.reduced=value.reduced===true;
    if(Array.isArray(value.pending) && value.pending.length===10 && value.pending.every(e=>e && BY_ID[e.id] && next.owned[e.id])) {
      next.pending=value.pending.map(e=>({id:e.id,isNew:e.isNew===true,revealed:e.revealed===true,guaranteed:e.guaranteed===true&&BY_ID[e.id].rarity==='SR'}));
    }
    return next;
  }
  function load() {
    try {const raw=localStorage.getItem(STORAGE);return raw?sanitize(JSON.parse(raw)):fresh();}
    catch(error) {saveWarning='저장 기록을 읽지 못했습니다. 현재 브라우저의 저장 공간을 확인해 주세요.';return fresh();}
  }
  let state=load();
  let view='summon', collectionMode='inventory',typeFilter='all',rarityFilter='all',sort='rarity',search='';
  let busy=false,unread=0,toastTimer,detailTimer,detailReady=true,detailCard=null,audioContext;
  let storageFailed=false;
  let dealSequence=0,dealAnimations=[];
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const motionReduced=()=>state.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
  function persist() {
    try {localStorage.setItem(STORAGE,JSON.stringify(state));storageFailed=false;return true;}
    catch {storageFailed=true;toast('저장 공간에 접근할 수 없습니다. 현재 기록은 이 화면을 닫기 전까지만 유지됩니다.');return false;}
  }
  function toast(message) {clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4200);}
  function sound(kind='tap',rarity='N') {
    if(!state.sound) return;
    try {
      audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
      if(audioContext.state==='suspended') audioContext.resume();
      const start=audioContext.currentTime;
      const tone=(freq,offset=0,duration=.6,volume=.055,wave='sine',endFreq=freq)=>{
        const osc=audioContext.createOscillator(),gain=audioContext.createGain(),at=start+offset;
        osc.type=wave;osc.frequency.setValueAtTime(freq,at);
        if(endFreq!==freq)osc.frequency.exponentialRampToValueAtTime(endFreq,at+duration);
        gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(volume,at+.012);gain.gain.exponentialRampToValueAtTime(.001,at+duration-.05);
        osc.connect(gain);gain.connect(audioContext.destination);osc.start(at);osc.stop(at+duration);
        osc.onended=()=>{osc.disconnect();gain.disconnect();};
      };
      if(kind==='charge'){
        const ssr=rarity==='SSR';tone(ssr?65.41:98,0,ssr?1.05:.7,.035,'triangle',ssr?261.63:196);
        [392,523.25,783.99].forEach((f,i)=>tone(f,i*.15,.35,.012));return;
      }
      if(kind==='reveal'&&rank(rarity)>=3){
        if(rarity==='E'){
          [523.25,659.25,783.99,1046.5].forEach((f,i)=>tone(f,i*.11,.7,.05));
          tone(1567.98,.38,.85,.018);
        } else if(rarity==='SR'){
          [392,493.88,587.33,783.99,987.77,1174.66,1567.98].forEach((f,i)=>{tone(f,i*.075,1,.036);tone(f*2,i*.075,1.1,.008);});
          [196,392,493.88,587.33].forEach(f=>tone(f,.35,1.3,.019,'triangle'));
          tone(2349.32,.66,1.2,.014);
        } else {
          [261.63,392,523.25,659.25,783.99,1046.5,1318.51,1567.98,2093].forEach((f,i)=>{tone(f,i*.065,1.25,.032);tone(f*2,i*.065,1.4,.009);});
          [130.81,261.63,329.63,392,523.25].forEach(f=>tone(f,.28,1.8,.018,'triangle'));
          [1046.5,1318.51,1567.98,2093].forEach((f,i)=>tone(f,.8+i*.065,1.25,.022));
        }
        return;
      }
      const notes=kind==='reveal'?[523.25,659.25]:kind==='summon'?[261.63,329.63,392,523.25]:[740];
      notes.forEach((freq,i)=>tone(freq,i*.11));
    } catch {/* Audio is optional on browsers without Web Audio. */}
  }
  function updateSettingsUI(){
    document.body.classList.toggle('reduced-motion',state.reduced);
    if(motionReduced())dealAnimations.forEach(animation=>animation.finish());
    document.querySelectorAll('.sound-toggle').forEach(b=>{b.innerHTML=icon(state.sound?'sound':'mute');b.setAttribute('aria-label',state.sound?'소리 끄기':'소리 켜기');b.title=state.sound?'소리 끄기':'소리 켜기';});
  }
  function updateCounts(){
    const unique=Object.keys(state.owned).length;
    $('guaranteeProgress').textContent=`SR확정 ${state.cardsSinceHigh}/100`;
    $('bonusProgress').textContent=`SR 확정까지 ${100-state.cardsSinceHigh}장 · SR·SSR 획득 시 초기화`;
    $('progressText').textContent=`수집한 카드 ${unique} / ${CARDS.length}`;
    $('progressFill').style.width=`${unique/CARDS.length*100}%`;
    $('totalCopies').textContent=`누적 획득 ${state.total.toLocaleString('ko-KR')}장`;
    $('inventoryBadge').hidden=!unread;$('inventoryBadge').textContent=unread>99?'99+':unread;
    $('drawView').querySelector('.draw-autosave').innerHTML=icon(storageFailed?'cards':'check')+(storageFailed?'메모리에만 보관 중':'획득 즉시 자동 저장');
  }
  function cardFace(card,{isNew=false,copies=false,locked=false,hd=false}={}){
    const r=tier(card.rarity);
    const profession=card.type==='character'?PROFESSIONS[card.profession]:card.type==='monster'?{name:card.species,icon:'monster'}:{name:card.category,icon:'treasure'};
    const art=hd?card.art:`assets/thumbs/${card.id}.webp`;
    return `<img class="card-art" src="${art}" alt="" loading="${hd?'eager':'lazy'}" decoding="async">${locked?'<span class="card-veil" aria-hidden="true"></span>':''}<span class="card-rarity" aria-label="${r.name}">${r.id}</span><span class="card-type-icon" role="img" aria-label="${profession.name}" title="${profession.name}">${icon(profession.icon)}</span>${isNew?'<span class="card-new">NEW</span>':''}${locked?'<span class="lock-label"><b>✧</b>미수집</span>':''}<div class="card-info"><p class="card-title">${card.title}</p><p class="card-name">${card.name}</p><p class="card-stars" aria-hidden="true">${'✦ '.repeat(r.stars)}</p></div>${copies?`<span class="card-copy">×${state.owned[card.id]?.count||0}</span>`:''}${state.favorites.includes(card.id)?'<span class="card-favorite" aria-label="즐겨찾기">♥</span>':''}`;
  }
  const cardBack=()=>'<div class="card-back"><img src="assets/card-back.svg" alt=""></div>';
  function showView(next){
    if(busy) return;
    sound();view=next;
    if(next!=='draw') $('detailDialog').close();
    $('summonView').hidden=next!=='summon';$('collectionView').hidden=!['inventory','codex'].includes(next);$('drawView').hidden=next!=='draw';
    document.body.classList.toggle('in-collection',['inventory','codex'].includes(next));
    document.body.classList.toggle('in-draw',next==='draw');
    document.querySelectorAll('.nav-button').forEach(b=>{b.classList.toggle('active',b.dataset.view===next);b.setAttribute('aria-current',b.dataset.view===next?'page':'false');});
    if(['inventory','codex'].includes(next)){collectionMode=next;unread=0;renderCollection();}
    if(next==='summon'&&state.pending){$('summonButton').querySelector('span:nth-child(2)').innerHTML='소환 결과 이어보기<small>이미 획득한 10장의 카드를 확인하세요</small>';}
    else $('summonButton').querySelector('span:nth-child(2)').innerHTML='10회 소환하기<small>무료 소환 · 횟수 제한 없음</small>';
    updateCounts();
  }
  function enterGame(){
    sound('summon');$('titleScreen').hidden=true;$('gameScreen').hidden=false;
    if(state.pending){showView('draw');renderDraw();} else showView('summon');
    if(saveWarning){toast(saveWarning);saveWarning='';}
    (state.pending?$('drawGrid').querySelector('button'):$('summonButton')).focus({preventScroll:true});
  }
  function draw(){
    if(busy)return;
    if(state.pending && !state.pending.every(e=>e.revealed)){showView('draw');renderDraw();return;}
    sound('summon');
    const now=Date.now();
    const {cards,guaranteedIndex,cardsSinceHigh}=drawSummon(state.cardsSinceHigh);
    state.cardsSinceHigh=cardsSinceHigh;
    state.pending=cards.map((card,index)=>{
      const old=state.owned[card.id];const isNew=!old;
      state.owned[card.id]={count:(old?.count||0)+1,last:now,first:old?.first||now};
      return {id:card.id,isNew,revealed:false,guaranteed:index===guaranteedIndex};
    });
    state.total+=10;state.draws++;unread+=10;persist();updateCounts();showView('draw');renderDraw();
  }
  function sizeDrawGrid(){
    const grid=$('drawGrid');
    if(!grid.clientWidth||!grid.clientHeight)return;
    const style=getComputedStyle(grid),gapX=parseFloat(style.columnGap)||0,gapY=parseFloat(style.rowGap)||0;
    const width=grid.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    const height=grid.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
    const cardWidth=Math.max(1,Math.floor(Math.min((width-2*gapX)/3,(height-3*gapY)/4*.7)*10)/10);
    grid.style.setProperty('--draw-card-width',`${cardWidth}px`);
    grid.classList.toggle('compact-cards',cardWidth<65);
    // Four center cards, with three cards on each side offset by half a card row.
    grid.style.gridTemplateColumns=`repeat(3,${cardWidth}px)`;
    grid.style.gridTemplateRows=`repeat(8,${Math.max(0,(cardWidth/.7-gapY)/2)}px)`;
    [...grid.children].forEach((slot,index)=>{
      const column=index===9?2:index%3+1;
      const row=index===9?7:Math.floor(index/3)*2+(column===2?1:2);
      slot.style.gridColumn=String(column);
      slot.style.gridRow=`${row} / span 2`;
    });
  }
  async function renderDraw(){
    if(!state.pending)return;
    const sequence=++dealSequence;
    dealAnimations.forEach(animation=>animation.cancel());dealAnimations=[];
    busy=false;$('revealAllButton').disabled=false;
    $('drawGrid').innerHTML=state.pending.map((entry,i)=>{const card=BY_ID[entry.id];return `<button class="draw-slot game-card tier-${card.rarity}${entry.revealed?' is-revealed':''}" style="--rarity:${tier(card.rarity).color}" data-draw="${i}" aria-label="${entry.revealed?`${tier(card.rarity).name} ${card.name} 상세 보기`:`${i+1}번째 카드 공개`}">${entry.guaranteed?'<span class="guaranteed-label">SR 확정</span>':''}<span class="card-inner">${cardBack()}<span class="card-front" aria-hidden="${!entry.revealed}">${cardFace(card,{isNew:entry.isNew})}</span></span></button>`;}).join('');
    finishDrawUI();
    sizeDrawGrid();
    if(motionReduced()||state.pending.some(entry=>entry.revealed))return;
    busy=true;$('revealAllButton').disabled=true;
    const grid=$('drawGrid'),bounds=grid.getBoundingClientRect(),slots=[...grid.children];
    const gatherStart=120,gatherEnd=gatherStart+450,spreadStart=gatherEnd+500,duration=spreadStart+850;
    slots.forEach((slot,i)=>{
      slot.disabled=true;slot.style.zIndex=String(i+1);
      const rect=slot.getBoundingClientRect(),x=bounds.left+bounds.width/2-rect.left-rect.width/2,y=bounds.top+bounds.height/2-rect.top-rect.height/2;
      const angle=2*Math.PI*i/slots.length-Math.PI/2;
      const outerX=x+Math.cos(angle)*(bounds.width-rect.width)/2;
      const outerY=y+Math.sin(angle)*(bounds.height-rect.height)/2;
      const scattered=`translate(${outerX}px,${outerY}px) scale(.75) rotate(${Math.sin(angle*2)*16}deg)`;
      const stack=`translate(${x+(i-4.5)*1.6}px,${y+(i-4.5)*-1.4}px) scale(.8) rotate(${(i-4.5)*2}deg)`;
      dealAnimations.push(slot.animate([
        {transform:scattered,offset:0},
        {transform:scattered,offset:gatherStart/duration,easing:'cubic-bezier(.4,0,.2,1)'},
        {transform:stack,offset:gatherEnd/duration},
        {transform:stack,offset:(spreadStart+i*15)/duration,easing:'cubic-bezier(.22,.7,.26,1)'},
        {transform:'translate(0,0) scale(1) rotate(0deg)',offset:1}
      ],{duration,fill:'both'}));
    });
    try {await Promise.all(dealAnimations.map(animation=>animation.finished));}catch {/* A rerender cancels the previous deal. */}
    if(sequence!==dealSequence)return;
    dealAnimations.forEach(animation=>animation.cancel());dealAnimations=[];
    slots.forEach(slot=>{slot.disabled=false;slot.style.zIndex='';});
    busy=false;$('revealAllButton').disabled=false;
  }
  function finishDrawUI(){
    const revealed=state.pending?.filter(e=>e.revealed).length||0;
    const total=state.pending?.length||10;
    const finished=revealed===total;
    $('revealCounter').textContent=`${revealed} / ${total} 공개`;
    $('drawTitle').textContent=finished?'새로운 인연을 만났습니다':'운명의 문이 열렸습니다';
    $('drawHint').textContent=finished?'카드를 누르면 자세히 볼 수 있어요.':state.pending?.some(e=>e.guaranteed)?'이번 소환에 SR 확정 카드가 포함되어 있어요.':'카드를 탭해 새로운 인연을 만나보세요';
    $('revealAllButton').hidden=finished;$('drawDoneButton').hidden=!finished;$('drawAgainButton').hidden=!finished;
    $('drawDoneButton').disabled=busy;$('drawAgainButton').disabled=busy;
  }
  function markRevealed(index){
    const entry=state.pending?.[index];if(!entry || entry.revealed)return;
    entry.revealed=true;persist();
    const card=BY_ID[entry.id],button=$('drawGrid').querySelector(`[data-draw="${index}"]`);
    button?.classList.add('is-revealed');button?.setAttribute('aria-label',`${tier(card.rarity).name} ${card.name} 상세 보기`);button?.querySelector('.card-front').setAttribute('aria-hidden','false');finishDrawUI();
  }
  function reveal(index){
    if(busy || !state.pending)return;
    const entry=state.pending[index];if(!entry)return;
    const wasRevealed=entry.revealed;
    if(!wasRevealed)markRevealed(index);
    openDetail(BY_ID[entry.id],!wasRevealed,entry.isNew);
  }
  async function revealAll(){
    if(busy||!state.pending)return;busy=true;$('revealAllButton').disabled=true;
    for(let i=0;i<state.pending.length;i++)if(!state.pending[i].revealed){
      const r=tier(BY_ID[state.pending[i].id].rarity),slot=$('drawGrid').querySelector(`[data-draw="${i}"]`),special=rank(r.id)>=4;
      if(special&&!motionReduced()){
        slot.classList.add('is-charging');sound('charge',r.id);await wait(r.id==='SSR'?1050:700);slot.classList.remove('is-charging');
      }
      markRevealed(i);sound('reveal',r.id);
      if(special&&!motionReduced()){slot.classList.add('reveal-burst');setTimeout(()=>slot.classList.remove('reveal-burst'),1800);}
      await wait(motionReduced()?10:special?900:rank(r.id)>=3?350:135);
    }
    busy=false;$('revealAllButton').disabled=false;finishDrawUI();
  }
  function openDetail(card,animate=false,isNew=false){
    clearTimeout(detailTimer);detailCard=card;detailReady=!animate;
    const r=tier(card.rarity),owned=state.owned[card.id],favorite=state.favorites.includes(card.id);
    const locked=!owned,special=animate&&rank(r.id)>=4&&!motionReduced();
    $('detailContent').innerHTML=`<div class="detail-layout" style="--rarity:${r.color}"><button type="button" id="enlargeCardButton" aria-label="${card.name} 카드 크게 보기" ${animate?'disabled':''} class="detail-card-wrap ${animate?'revealing':locked?'':'unveiled'} ${locked?'':'tier-glow-'+r.id}" style="--rarity:${r.color}"><div class="reveal-aura" aria-hidden="true"><i class="aura-ring"></i><i class="aura-ring outer"></i><i class="aura-stars"></i></div><div class="detail-shaker ${special?'is-charging':''}"><div class="detail-flipper ${animate?'':'still'}">${animate?cardBack():''}<div class="game-card tier-${r.id}${locked?' is-locked':''}" style="--rarity:${r.color}">${cardFace(card,{hd:true,locked})}</div></div></div></button><p class="detail-zoom-hint">카드를 누르면 크게 볼 수 있어요</p><div class="detail-text ${animate?'pending':''}"><p class="detail-category">${card.type!=='item'?card.faction:'TREASURES OF THE FOREST'}</p><span class="detail-rarity">${r.id} · ${r.name}</span><h2>${card.name}${isNew?'<span class="detail-new">NEW</span>':''}</h2><p class="detail-subtitle">${card.title}</p><p class="detail-description">${locked?'아직 만나지 못한 인연이에요. 소환으로 획득하면 온전한 모습과 이야기가 공개됩니다.':card.description}</p><div class="detail-meta"><span>${card.type==='character'?card.gender:card.type==='monster'?card.species:card.category}</span><span>${owned?`보유 ${owned.count.toLocaleString('ko-KR')}장`:'아직 발견하지 못했어요'}</span></div><div class="detail-actions"><button class="gold-button" id="detailContinue" ${animate?'disabled':''}>닫기</button>${owned?`<button class="favorite-button" id="favoriteButton" aria-label="${favorite?'즐겨찾기 해제':'즐겨찾기 추가'}" aria-pressed="${favorite}">${favorite?'♥':'♡'}</button>`:''}</div></div></div>`;
    $('revealParticles').innerHTML='';
    $('detailDialog').showModal();
    if(animate){
      if(special){$('detailContent').querySelector('.detail-card-wrap').classList.add('charging');sound('charge',r.id);}
      detailTimer=setTimeout(()=>{
        if(!$('detailDialog').open)return;
        $('detailContent').querySelector('.detail-shaker').classList.remove('is-charging');
        $('detailContent').querySelector('.detail-card-wrap').classList.remove('charging');
        $('detailContent').querySelector('.detail-flipper').classList.add('is-flipped');
        detailTimer=setTimeout(()=>{
          if(!$('detailDialog').open)return;
          sound('reveal',r.id);$('detailContent').querySelector('.detail-card-wrap').classList.add('unveiled');$('detailContent').querySelector('.detail-text').classList.remove('pending');
          if(rank(r.id)>=3 && !motionReduced())particles(r);
          detailReady=true;$('detailContinue').disabled=false;$('enlargeCardButton').disabled=false;$('detailContinue').focus({preventScroll:true});
        },motionReduced()?20:480);
      },motionReduced()?20:special?(r.id==='SSR'?1250:900):250);
    }
  }
  function particles(r){
    const count=r.id==='SSR'?144:r.id==='SR'?96:48;
    const wrap=$('detailContent').querySelector('.detail-card-wrap').getBoundingClientRect(),dialog=$('detailDialog').getBoundingClientRect();
    $('revealParticles').innerHTML=Array.from({length:count},(_,i)=>{const angle=i/count*Math.PI*2,dist=100+Math.random()*300,color=r.id==='SSR'?['#ffe8a9','#ffb3e4','#b9dfff','#ffffff'][i%4]:r.color;return `<i class="particle ${i%3===0?'sparkle':''}" style="left:${wrap.left+wrap.width/2-dialog.left}px;top:${wrap.top+wrap.height/2-dialog.top}px;--rarity:${color};--x:${Math.cos(angle)*dist}px;--y:${Math.sin(angle)*dist}px;animation-duration:${1.7+Math.random()*.8}s;animation-delay:${i%3*.22+Math.random()*.18}s"></i>`;}).join('');
  }
  function openCardZoom(){
    if(!detailCard||!detailReady)return;
    const card=detailCard,r=tier(card.rarity),locked=!state.owned[card.id];
    $('cardZoomContent').innerHTML=`<div class="game-card tier-${r.id}${locked?' is-locked':''}" style="--rarity:${r.color}">${cardFace(card,{hd:true,locked})}</div>`;
    $('cardZoomDialog').showModal();
  }
  function closeDetail(){clearTimeout(detailTimer);$('cardZoomDialog').close();$('detailDialog').close();$('revealParticles').innerHTML='';detailReady=true;}
  function renderCollection(){
    const codex=collectionMode==='codex';
    $('collectionEyebrow').textContent=codex?'EVERY STORY HAS A PLACE':'YOUR LITTLE TREASURES';
    $('collectionTitle').textContent=codex?'숲의 카드 도감':'나의 인벤토리';
    $('collectionSubtitle').textContent=codex?`${CHARACTER_COUNT}명의 동료 · ${ITEM_COUNT}가지 보물 · ${MONSTER_COUNT}종의 몬스터.`:'숲에서 만난 모든 인연을 이곳에.';
    const available=codex?CARDS:CARDS.filter(card=>state.owned[card.id]);
    $('characterTypeCount').textContent=`${available.filter(card=>card.type==='character').length}종`;
    $('itemTypeCount').textContent=`${available.filter(card=>card.type==='item').length}종`;
    $('rarityFilters').innerHTML=`<button class="rarity-chip ${rarityFilter==='all'?'active':''}" data-rarity="all">전체 등급</button>`+RARITIES.map(r=>`<button class="rarity-chip ${rarityFilter===r.id?'active':''}" data-rarity="${r.id}" style="--rarity:${r.color}"><i class="rarity-dot"></i>${r.id} <span>${r.name}</span></button>`).join('');
    $('monsterTypeCount').textContent=String(available.filter(card=>card.type==='monster').length)+'종';
    document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('active',b.dataset.type===typeFilter));
    let list=CARDS.filter(c=>(codex||state.owned[c.id])&&(typeFilter==='all'||(typeFilter==='favorite'?state.favorites.includes(c.id):c.type===typeFilter))&&(rarityFilter==='all'||c.rarity===rarityFilter)&&(!search||`${c.name} ${c.title} ${PROFESSIONS[c.profession]?.name||''} ${c.faction} ${c.description} ${c.race||""} ${c.ageGroup||""} ${c.edition||""} ${(c.tags||[]).join(" ")}`.toLowerCase().includes(search)));
    list.sort((a,b)=>{
      const order=compareCardOrder(a,b);
      if(sort==='name')return a.name.localeCompare(b.name,'ko');
      if(sort==='recent')return (state.owned[b.id]?.last||0)-(state.owned[a.id]?.last||0)||order;
      if(sort==='count')return (state.owned[b.id]?.count||0)-(state.owned[a.id]?.count||0)||rank(b.rarity)-rank(a.rarity)||order;
      return rank(b.rarity)-rank(a.rarity)||order;
    });
    $('collectionGrid').innerHTML=list.map(c=>`<button class="game-card tier-${c.rarity} ${!state.owned[c.id]?'is-locked':''}" style="--rarity:${tier(c.rarity).color}" data-card="${c.id}" aria-label="${tier(c.rarity).name} ${c.name}, ${state.owned[c.id]?`보유 ${state.owned[c.id].count}장`:'미발견'}">${cardFace(c,{copies:!!state.owned[c.id],locked:!state.owned[c.id]})}</button>`).join('');
    $('collectionGrid').hidden=!list.length;$('emptyState').hidden=!!list.length;
    const filtered=search||typeFilter!=='all'||rarityFilter!=='all';
    $('emptyState').querySelector('h3').textContent=filtered?'일치하는 카드가 없어요':'아직 만나지 못한 이야기';
    $('emptyState').querySelector('p').textContent=filtered?'다른 이름이나 등급으로 찾아보세요.':'첫 소환으로 나만의 컬렉션을 시작해 보세요.';
    $('filteredCount').textContent=`${list.length}개의 카드`;updateCounts();
  }
  function ratesTable(){
    return `<table class="rates-table"><thead><tr><th scope="col">등급</th><th scope="col">종류</th><th scope="col">획득 확률</th></tr></thead><tbody>${RARITIES.map(r=>`<tr><td><span class="rarity-badge" style="--rarity:${r.color}">${r.id}</span> ${r.name}</td><td>${CARDS.filter(c=>c.rarity===r.id).length}종</td><td>${r.probability}%</td></tr>`).join('')}</tbody></table><p class="rates-note">위 확률은 기본 추첨 확률입니다. SR·SSR 없이 100장을 연속으로 뽑으면 100번째 카드가 SR로 확정됩니다. SR·SSR을 획득하면 확정까지의 진행도가 즉시 초기화됩니다. 일반 추첨으로 나온 SR·SSR에는 확정 표시가 붙지 않습니다. 총 획득 수는 항상 10장이며, 같은 등급 안의 카드는 동일 확률입니다.</p>`;
  }
  function showRates(){
    sound();$('infoContent').innerHTML=`<p class="eyebrow">SUMMON PROBABILITIES</p><h2>소환 확률 안내</h2><p class="info-intro">카드 한 장마다 아래 확률로 등급이 결정됩니다.<br>SR·SSR 없이 100장 연속 소환 시 SR 확정이 적용됩니다.</p>${ratesTable()}`;
    if(!$('infoDialog').open)$('infoDialog').showModal();
  }
  function showSettings(){
    $('infoContent').innerHTML=`<p class="eyebrow">MAKE YOURSELF AT HOME</p><h2>숲의 작은 설정</h2><div class="settings-row"><span>효과음<small>소환과 카드 공개의 작은 선율</small></span><button id="settingSound" class="switch ${state.sound?'on':''}" aria-pressed="${state.sound}">${state.sound?'켜짐':'꺼짐'}</button></div><div class="settings-row"><span>움직임 줄이기<small>배경과 카드의 애니메이션을 줄여요</small></span><button id="settingMotion" class="switch ${state.reduced?'on':''}" aria-pressed="${state.reduced}">${state.reduced?'켜짐':'꺼짐'}</button></div><div class="settings-row"><span>나의 모험 기록<small>총 ${state.draws.toLocaleString('ko-KR')}번 소환 · ${state.total.toLocaleString('ko-KR')}장 획득</small></span><span>✧</span></div><section class="settings-rates" aria-labelledby="settingsRatesTitle"><h3 id="settingsRatesTitle">등급별 획득 확률</h3>${ratesTable()}</section><p class="settings-note">기록은 현재 브라우저에 자동 저장됩니다.<br>탭탭가챠 · HTML EDITION 1.2</p>`;
    if(!$('infoDialog').open)$('infoDialog').showModal();
  }
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else {await document.documentElement.requestFullscreen();try{await screen.orientation?.lock?.('portrait');}catch{}}}
    catch {toast('이 브라우저에서는 전체 화면을 지원하지 않습니다.');}
  }
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  document.querySelectorAll('.fullscreen-toggle').forEach(b=>{b.innerHTML=icon('fullscreen');b.addEventListener('click',fullscreen);});
  document.querySelectorAll('.sound-toggle').forEach(b=>b.addEventListener('click',()=>{state.sound=!state.sound;persist();updateSettingsUI();sound();}));
  document.querySelectorAll('.nav-button').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
  $('startButton').addEventListener('click',enterGame);
  $('homeButton').addEventListener('click',()=>{if(busy)return;sound();$('gameScreen').hidden=true;$('titleScreen').hidden=false;document.body.classList.remove('in-draw','in-collection');$('startButton').focus();});
  $('summonButton').addEventListener('click',()=>{if(state.pending){showView('draw');renderDraw();}else draw();});
  $('drawAgainButton').addEventListener('click',draw);
  $('drawDoneButton').addEventListener('click',()=>{if(busy)return;state.pending=null;persist();showView('summon');});
  $('revealAllButton').addEventListener('click',revealAll);
  $('drawGrid').addEventListener('click',e=>{const b=e.target.closest('[data-draw]');if(b)reveal(Number(b.dataset.draw));});
  $('collectionGrid').addEventListener('click',e=>{const b=e.target.closest('[data-card]');if(b){sound();openDetail(BY_ID[b.dataset.card]);}});
  $('detailContent').addEventListener('click',e=>{
    if(e.target.closest('#enlargeCardButton'))openCardZoom();
    if(e.target.closest('#detailContinue')&&detailReady)closeDetail();
    if(e.target.closest('#favoriteButton')&&detailCard){const id=detailCard.id;state.favorites=state.favorites.includes(id)?state.favorites.filter(v=>v!==id):[...state.favorites,id];persist();const favored=state.favorites.includes(id);$('favoriteButton').textContent=favored?'♥':'♡';$('favoriteButton').setAttribute('aria-label',favored?'즐겨찾기 해제':'즐겨찾기 추가');$('favoriteButton').setAttribute('aria-pressed',String(favored));if(view==='inventory'||view==='codex')renderCollection();sound();}
  });
  document.querySelectorAll('[data-type]').forEach(b=>b.addEventListener('click',()=>{typeFilter=b.dataset.type;renderCollection();}));
  $('rarityFilters').addEventListener('click',e=>{const b=e.target.closest('[data-rarity]');if(b){rarityFilter=b.dataset.rarity;renderCollection();}});
  $('searchInput').addEventListener('input',e=>{search=e.target.value.trim().toLowerCase();renderCollection();});
  $('sortSelect').addEventListener('change',e=>{sort=e.target.value;renderCollection();});
  $('emptySummonButton').addEventListener('click',()=>showView('summon'));
  $('ratesButton').addEventListener('click',showRates);
  $('settingsButton').addEventListener('click',showSettings);
  $('infoContent').addEventListener('click',e=>{
    if(e.target.closest('#settingSound')){state.sound=!state.sound;persist();updateSettingsUI();showSettings();sound();}
    if(e.target.closest('#settingMotion')){state.reduced=!state.reduced;persist();updateSettingsUI();showSettings();}
  });
  [$('detailDialog'),$('infoDialog')].forEach(d=>{
    d.querySelector('[data-close]').addEventListener('click',()=>d.id==='detailDialog'?closeDetail():d.close());
    d.addEventListener('click',e=>{if(e.target===d){const box=d.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)d.id==='detailDialog'?closeDetail():d.close();}});
  });
  $('detailDialog').addEventListener('close',()=>{clearTimeout(detailTimer);$('revealParticles').innerHTML='';detailReady=true;});
  $('closeCardZoom').addEventListener('click',()=>$('cardZoomDialog').close());
  $('cardZoomDialog').addEventListener('close',()=>$('cardZoomContent').innerHTML='');
  $('fireflies').innerHTML=Array.from({length:25},(_,i)=>`<i class="firefly" style="left:${8+Math.random()*84}%;top:${15+Math.random()*75}%;animation-delay:${-Math.random()*10}s;animation-duration:${5+Math.random()*8}s;width:${i%4===0?4:2}px;height:${i%4===0?4:2}px"></i>`).join('');
  new ResizeObserver(sizeDrawGrid).observe($('drawGrid'));
  updateSettingsUI();updateCounts();
  if('serviceWorker' in navigator && location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
