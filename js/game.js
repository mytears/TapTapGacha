(() => {
  'use strict';
  const {CARDS,BY_ID,RARITIES,drawTen}=GachaCatalog;
  const CHARACTER_COUNT=CARDS.filter(c=>c.type==='character').length;
  const ITEM_COUNT=CARDS.filter(c=>c.type==='item').length;
  const $=id=>document.getElementById(id);
  const icon=name=>`<svg aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
  const tier=id=>RARITIES.find(r=>r.id===id);
  const rank=id=>RARITIES.findIndex(r=>r.id===id);
  const STORAGE='taptap-gacha-v1';
  const fresh=()=>({version:1,owned:{},favorites:[],total:0,draws:0,pending:null,sound:false,reduced:false});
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
    next.favorites=Array.isArray(value.favorites)?[...new Set(value.favorites.filter(id=>BY_ID[id] && next.owned[id]))]:[];
    next.sound=value.sound===true; next.reduced=value.reduced===true;
    if(Array.isArray(value.pending) && value.pending.length===10 && value.pending.every(e=>e && BY_ID[e.id] && next.owned[e.id])) {
      next.pending=value.pending.map(e=>({id:e.id,isNew:e.isNew===true,revealed:e.revealed===true}));
    }
    return next;
  }
  function load() {
    try {const raw=localStorage.getItem(STORAGE);return raw?sanitize(JSON.parse(raw)):fresh();}
    catch(error) {saveWarning='저장 기록을 읽지 못했습니다. 백업 파일이 있다면 설정에서 불러와 주세요.';return fresh();}
  }
  let state=load();
  let view='summon', collectionMode='inventory',typeFilter='all',rarityFilter='all',sort='rarity',search='';
  let busy=false,unread=0,toastTimer,detailTimer,detailReady=true,detailCard=null,audioContext;
  let storageFailed=false;
  const motionReduced=()=>state.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
  function persist() {
    try {localStorage.setItem(STORAGE,JSON.stringify(state));storageFailed=false;return true;}
    catch {storageFailed=true;toast('저장 공간에 접근할 수 없습니다. 설정에서 기록을 백업해 주세요.');return false;}
  }
  function toast(message) {clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4200);}
  function sound(kind='tap',rarity='N') {
    if(!state.sound) return;
    try {
      audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
      if(audioContext.state==='suspended') audioContext.resume();
      const start=audioContext.currentTime;
      const notes=kind==='reveal'?rank(rarity)>=3?[523.25,659.25,783.99,1046.5]:[523.25,659.25]:kind==='summon'?[261.63,329.63,392,523.25]:[740];
      notes.forEach((freq,i)=>{const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(0,start+i*.11);gain.gain.linearRampToValueAtTime(.055,start+i*.11+.012);gain.gain.exponentialRampToValueAtTime(.001,start+i*.11+.55);osc.connect(gain);gain.connect(audioContext.destination);osc.start(start+i*.11);osc.stop(start+i*.11+.6);});
    } catch {/* Audio is optional on browsers without Web Audio. */}
  }
  function updateSettingsUI(){
    document.body.classList.toggle('reduced-motion',state.reduced);
    document.querySelectorAll('.sound-toggle').forEach(b=>{b.innerHTML=icon(state.sound?'sound':'mute');b.setAttribute('aria-label',state.sound?'소리 끄기':'소리 켜기');b.title=state.sound?'소리 끄기':'소리 켜기';});
  }
  function updateCounts(){
    const unique=Object.keys(state.owned).length;
    $('ownedCount').textContent=unique;
    $('progressText').textContent=`수집한 카드 ${unique} / ${CARDS.length}`;
    $('totalCardCount').textContent=`/ ${CARDS.length}`;
    $('progressFill').style.width=`${unique/CARDS.length*100}%`;
    $('totalCopies').textContent=`누적 획득 ${state.total.toLocaleString('ko-KR')}장`;
    $('inventoryBadge').hidden=!unread;$('inventoryBadge').textContent=unread>99?'99+':unread;
    $('drawView').querySelector('.draw-autosave').innerHTML=icon(storageFailed?'cards':'check')+(storageFailed?'메모리에 보관 중 · 백업 권장':'획득 즉시 자동 저장');
  }
  function cardFace(card,{isNew=false,copies=false,locked=false,hd=false}={}){
    const r=tier(card.rarity);
    const art=hd?card.art:`assets/thumbs/${card.id}.webp`;
    return `<img class="card-art" src="${art}" alt="" loading="${hd?'eager':'lazy'}" decoding="async"><span class="card-rarity">${r.id}</span><span class="card-type-icon" aria-hidden="true">${card.type==='character'?'⚔':'◇'}</span>${isNew?'<span class="card-new">NEW</span>':''}${locked?'<span class="lock-label"><b>✧</b>미발견</span>':''}<div class="card-info"><p class="card-title">${card.title}</p><p class="card-name">${card.name}</p><p class="card-stars" aria-hidden="true">${'✦ '.repeat(r.stars)}</p></div>${copies?`<span class="card-copy">×${state.owned[card.id]?.count||0}</span>`:''}${state.favorites.includes(card.id)?'<span class="card-favorite" aria-label="즐겨찾기">♥</span>':''}`;
  }
  const cardBack=()=>'<div class="card-back"><img src="assets/emblem.svg" alt=""><span>TAP TAP GACHA</span></div>';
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
    state.pending=drawTen().map(card=>{
      const old=state.owned[card.id];const isNew=!old;
      state.owned[card.id]={count:(old?.count||0)+1,last:now,first:old?.first||now};
      return {id:card.id,isNew,revealed:false};
    });
    state.total+=10;state.draws++;unread+=10;persist();updateCounts();showView('draw');renderDraw();
  }
  function renderDraw(){
    if(!state.pending)return;
    $('drawGrid').innerHTML=state.pending.map((entry,i)=>{const card=BY_ID[entry.id];return `<button class="draw-slot game-card tier-${card.rarity}${entry.revealed?' is-revealed':''}" style="--rarity:${tier(card.rarity).color};--delay:${i*.075}s" data-draw="${i}" aria-label="${entry.revealed?`${tier(card.rarity).name} ${card.name} 상세 보기`:`${i+1}번째 카드 공개`}"><span class="card-inner">${cardBack()}<span class="card-front" aria-hidden="${!entry.revealed}">${cardFace(card,{isNew:entry.isNew})}</span></span></button>`;}).join('');
    finishDrawUI();
  }
  function finishDrawUI(){
    const revealed=state.pending?.filter(e=>e.revealed).length||0;
    const finished=revealed===10;
    $('revealCounter').textContent=`${revealed} / 10 공개`;
    $('drawTitle').textContent=finished?'새로운 인연을 만났습니다':'운명의 문이 열렸습니다';
    $('drawHint').textContent=finished?'모든 카드가 인벤토리에 담겼어요. 카드를 눌러 자세히 살펴보세요.':'카드를 탭해 새로운 인연을 만나보세요';
    $('revealAllButton').hidden=finished;$('drawDoneButton').hidden=!finished;$('drawAgainButton').hidden=!finished;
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
    for(let i=0;i<10;i++)if(!state.pending[i].revealed){markRevealed(i);sound('reveal',BY_ID[state.pending[i].id].rarity);await new Promise(resolve=>setTimeout(resolve,motionReduced()?10:135));}
    busy=false;$('revealAllButton').disabled=false;finishDrawUI();
  }
  function openDetail(card,animate=false,isNew=false){
    clearTimeout(detailTimer);detailCard=card;detailReady=!animate;
    const r=tier(card.rarity),owned=state.owned[card.id],favorite=state.favorites.includes(card.id);
    $('detailContent').innerHTML=`<div class="detail-layout" style="--rarity:${r.color}"><div class="detail-card-wrap ${animate?'revealing':'unveiled'} tier-glow-${r.id}" style="--rarity:${r.color}"><div class="detail-flipper ${animate?'':'still'}">${animate?cardBack():''}<div class="game-card tier-${r.id}" style="--rarity:${r.color}">${cardFace(card,{hd:true})}</div></div></div><div class="detail-text ${animate?'pending':''}"><p class="detail-category">${card.type==='character'?card.faction:'TREASURES OF THE FOREST'}</p><span class="detail-rarity">${r.id} · ${r.name}</span><h2>${card.name}${isNew?'<span class="detail-new">NEW</span>':''}</h2><p class="detail-subtitle">${card.title}</p><p class="detail-description">${card.description}</p><div class="detail-meta"><span>${card.type==='character'?[card.gender,card.race||"캐릭터",card.ageGroup].filter(Boolean).join(" · "):`${card.category} · 아이템`}</span><span>${owned?`보유 ${owned.count.toLocaleString('ko-KR')}장`:'아직 발견하지 못했어요'}</span></div><div class="detail-actions"><button class="gold-button" id="detailContinue" ${animate?'disabled':''}>${animate?'계속 보기':'돌아가기'}</button>${owned?`<button class="favorite-button" id="favoriteButton" aria-label="${favorite?'즐겨찾기 해제':'즐겨찾기 추가'}" aria-pressed="${favorite}">${favorite?'♥':'♡'}</button>`:''}</div></div></div>`;
    $('revealParticles').innerHTML='';
    $('detailDialog').showModal();
    if(animate){
      detailTimer=setTimeout(()=>{
        if(!$('detailDialog').open)return;
        $('detailContent').querySelector('.detail-flipper').classList.add('is-flipped');
        detailTimer=setTimeout(()=>{
          if(!$('detailDialog').open)return;
          sound('reveal',r.id);$('detailContent').querySelector('.detail-card-wrap').classList.add('unveiled');$('detailContent').querySelector('.detail-text').classList.remove('pending');
          if(rank(r.id)>=3 && !motionReduced())particles(r);
          detailReady=true;$('detailContinue').disabled=false;$('detailContinue').focus({preventScroll:true});
        },motionReduced()?20:550);
      },motionReduced()?20:250);
    }
  }
  function particles(r){
    const count=r.id==='SSR'?44:r.id==='SR'?28:16;
    $('revealParticles').innerHTML=Array.from({length:count},(_,i)=>{const angle=i/count*Math.PI*2,dist=110+Math.random()*220;return `<i class="particle" style="--rarity:${r.color};--x:${Math.cos(angle)*dist}px;--y:${Math.sin(angle)*dist}px;animation-delay:${Math.random()*.22}s"></i>`;}).join('');
  }
  function closeDetail(){clearTimeout(detailTimer);$('detailDialog').close();$('revealParticles').innerHTML='';detailReady=true;}
  function renderCollection(){
    const codex=collectionMode==='codex';
    $('collectionEyebrow').textContent=codex?'EVERY STORY HAS A PLACE':'YOUR LITTLE TREASURES';
    $('collectionTitle').textContent=codex?'숲의 카드 도감':'나의 인벤토리';
    $('collectionSubtitle').textContent=codex?`${CHARACTER_COUNT}명의 동료와 ${ITEM_COUNT}가지 보물. 새봄의 엘프 20종이 찾아왔어요.`:'숲에서 만난 모든 인연을 이곳에.';
    $('rarityFilters').innerHTML=`<button class="rarity-chip ${rarityFilter==='all'?'active':''}" data-rarity="all">전체 등급</button>`+RARITIES.map(r=>`<button class="rarity-chip ${rarityFilter===r.id?'active':''}" data-rarity="${r.id}" style="--rarity:${r.color}"><i class="rarity-dot"></i>${r.id} <span>${r.name}</span></button>`).join('');
    document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('active',b.dataset.type===typeFilter));
    let list=CARDS.filter(c=>(codex||state.owned[c.id])&&(typeFilter==='all'||(typeFilter==='favorite'?state.favorites.includes(c.id):c.type===typeFilter))&&(rarityFilter==='all'||c.rarity===rarityFilter)&&(!search||`${c.name} ${c.title} ${c.faction} ${c.description} ${c.race||""} ${c.ageGroup||""} ${c.edition||""} ${(c.tags||[]).join(" ")}`.toLowerCase().includes(search)));
    list.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'ko'):sort==='recent'?(state.owned[b.id]?.last||0)-(state.owned[a.id]?.last||0)||a.id.localeCompare(b.id):rank(b.rarity)-rank(a.rarity)||a.id.localeCompare(b.id));
    $('collectionGrid').innerHTML=list.map(c=>`<button class="game-card tier-${c.rarity} ${!state.owned[c.id]?'is-locked':''}" style="--rarity:${tier(c.rarity).color}" data-card="${c.id}" aria-label="${tier(c.rarity).name} ${c.name}, ${state.owned[c.id]?`보유 ${state.owned[c.id].count}장`:'미발견'}">${cardFace(c,{copies:!!state.owned[c.id],locked:!state.owned[c.id]})}</button>`).join('');
    $('collectionGrid').hidden=!list.length;$('emptyState').hidden=!!list.length;
    const filtered=search||typeFilter!=='all'||rarityFilter!=='all';
    $('emptyState').querySelector('h3').textContent=filtered?'일치하는 카드가 없어요':'아직 만나지 못한 이야기';
    $('emptyState').querySelector('p').textContent=filtered?'다른 이름이나 등급으로 찾아보세요.':'첫 소환으로 나만의 컬렉션을 시작해 보세요.';
    $('filteredCount').textContent=`${list.length}개의 카드`;updateCounts();
  }
  function showRates(){
    sound();$('infoContent').innerHTML=`<p class="eyebrow">SUMMON PROBABILITIES</p><h2>소환 확률 안내</h2><p class="info-intro">카드 한 장마다 아래 확률로 등급이 결정됩니다.<br>10회 소환의 모든 카드는 각각 독립적으로 추첨합니다.</p><table class="rates-table"><thead><tr><th>등급</th><th>종류</th><th>등장 확률</th></tr></thead><tbody>${RARITIES.map(r=>`<tr><td style="color:${r.color}"><strong>${r.id}</strong> ${r.name}</td><td>${CARDS.filter(c=>c.rarity===r.id).length}종</td><td>${r.probability.toFixed(1)}%</td></tr>`).join('')}</tbody></table><p class="rates-note">같은 등급 안의 모든 캐릭터·아이템은 동일한 확률로 등장합니다. 중복 획득이 가능하며, 보장 등급이나 천장 시스템은 없습니다. 모든 소환은 무료입니다.</p>`;$('infoDialog').showModal();
  }
  function showSettings(){
    $('infoContent').innerHTML=`<p class="eyebrow">MAKE YOURSELF AT HOME</p><h2>숲의 작은 설정</h2><div class="settings-row"><span>효과음<small>소환과 카드 공개의 작은 선율</small></span><button id="settingSound" class="switch ${state.sound?'on':''}" aria-pressed="${state.sound}">${state.sound?'켜짐':'꺼짐'}</button></div><div class="settings-row"><span>움직임 줄이기<small>배경과 카드의 애니메이션을 줄여요</small></span><button id="settingMotion" class="switch ${state.reduced?'on':''}" aria-pressed="${state.reduced}">${state.reduced?'켜짐':'꺼짐'}</button></div><div class="settings-row"><span>나의 모험 기록<small>총 ${state.draws.toLocaleString('ko-KR')}번 소환 · ${state.total.toLocaleString('ko-KR')}장 획득</small></span><span>✧</span></div><div class="backup-actions"><button id="exportButton" class="outline-button">기록 내보내기</button><button id="importButton" class="outline-button">기록 불러오기</button><input type="file" id="importFile" accept="application/json,.json" hidden></div><p class="settings-note">기록은 현재 브라우저에 저장됩니다. 기기를 바꾸거나 브라우저 데이터를 지우기 전 기록을 내보내 주세요. 불러오면 현재 기록을 백업 파일의 기록으로 교체합니다.<br>탭탭가챠 · HTML EDITION 1.2</p>`;
    if(!$('infoDialog').open)$('infoDialog').showModal();
  }
  function exportSave(){
    const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=`taptap-gacha-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('모험 기록을 파일로 내보냈습니다.');
  }
  async function importSave(file){
    if(!file)return;
    if(file.size>2*1024*1024){toast('저장 파일이 너무 큽니다. 탭탭가챠 백업 파일을 선택해 주세요.');return;}
    try {
      const next=sanitize(JSON.parse(await file.text()));
      if(!confirm(`현재 기록을 백업 기록(카드 ${Object.keys(next.owned).length}종, ${next.total}장)으로 교체할까요?`))return;
      state=next;unread=0;persist();updateSettingsUI();updateCounts();showSettings();
      if(view==='inventory'||view==='codex')renderCollection();
      if(view==='draw'){if(state.pending)renderDraw();else showView('summon');}
      if(view==='summon')showView('summon');
      toast('모험 기록을 불러왔습니다.');
    } catch {toast('유효한 탭탭가챠 백업 파일이 아닙니다. 현재 기록은 유지됩니다.');}
  }
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else {await document.documentElement.requestFullscreen();try{await screen.orientation?.lock?.('landscape');}catch{}}}
    catch {toast('이 브라우저에서는 전체 화면을 지원하지 않습니다. 기기를 가로로 돌려 주세요.');}
  }
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
  document.querySelectorAll('.fullscreen-toggle').forEach(b=>{b.innerHTML=icon('fullscreen');b.addEventListener('click',fullscreen);});
  document.querySelectorAll('.sound-toggle').forEach(b=>b.addEventListener('click',()=>{state.sound=!state.sound;persist();updateSettingsUI();sound();}));
  document.querySelectorAll('.nav-button').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
  $('startButton').addEventListener('click',enterGame);
  $('homeButton').addEventListener('click',()=>{if(busy)return;sound();$('gameScreen').hidden=true;$('titleScreen').hidden=false;document.body.classList.remove('in-draw','in-collection');$('startButton').focus();});
  $('summonButton').addEventListener('click',()=>{if(state.pending){showView('draw');renderDraw();}else draw();});
  $('drawAgainButton').addEventListener('click',draw);
  $('drawDoneButton').addEventListener('click',()=>{state.pending=null;persist();showView('summon');});
  $('revealAllButton').addEventListener('click',revealAll);
  $('drawGrid').addEventListener('click',e=>{const b=e.target.closest('[data-draw]');if(b)reveal(Number(b.dataset.draw));});
  $('collectionGrid').addEventListener('click',e=>{const b=e.target.closest('[data-card]');if(b){sound();openDetail(BY_ID[b.dataset.card]);}});
  $('detailContent').addEventListener('click',e=>{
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
    if(e.target.closest('#exportButton'))exportSave();
    if(e.target.closest('#importButton'))$('importFile').click();
  });
  $('infoContent').addEventListener('change',e=>{if(e.target.id==='importFile')importSave(e.target.files[0]);});
  [$('detailDialog'),$('infoDialog')].forEach(d=>{
    d.querySelector('[data-close]').addEventListener('click',()=>d.id==='detailDialog'?closeDetail():d.close());
    d.addEventListener('click',e=>{if(e.target===d){const box=d.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)d.id==='detailDialog'?closeDetail():d.close();}});
  });
  $('detailDialog').addEventListener('close',()=>{clearTimeout(detailTimer);$('revealParticles').innerHTML='';detailReady=true;});
  $('dismissRotate').addEventListener('click',()=>$('rotateHint').setAttribute('hidden',''));
  $('fireflies').innerHTML=Array.from({length:25},(_,i)=>`<i class="firefly" style="left:${8+Math.random()*84}%;top:${15+Math.random()*75}%;animation-delay:${-Math.random()*10}s;animation-duration:${5+Math.random()*8}s;width:${i%4===0?4:2}px;height:${i%4===0?4:2}px"></i>`).join('');
  updateSettingsUI();updateCounts();
  if('serviceWorker' in navigator && location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
