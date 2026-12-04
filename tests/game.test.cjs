const test=require('node:test');
const assert=require('node:assert/strict');
const {CARDS,RARITIES,PROFESSIONS,BY_ID,drawCard,drawTen,drawSummon}=require('../js/catalog.js');
const GachaCardOrder=require('../js/card-order.js');
const {CARD_ORDER,compareCardOrder}=GachaCardOrder;

test('fixed order has unique existing IDs and places future cards last by Korean name',()=>{
  assert.equal(CARD_ORDER.length,350);
  assert.equal(new Set(CARD_ORDER).size,CARD_ORDER.length);
  assert.ok(CARD_ORDER.every(id=>BY_ID[id]));
  const first=BY_ID[CARD_ORDER[0]],last=BY_ID[CARD_ORDER.at(-1)];
  const additions=[{id:'future-a',name:'하늘'},{id:'future-z',name:'가람'},{id:'future-b',name:'가람'}];
  assert.deepEqual([additions[0],last,additions[1],first,additions[2]].sort(compareCardOrder).map(c=>c.id),
    [first.id,last.id,'future-b','future-z','future-a']);
});
test('500 unique cards, 300 characters, 100 items and 100 monsters',()=>{
  assert.equal(CARDS.length,500);assert.equal(new Set(CARDS.map(c=>c.id)).size,500);
  assert.equal(CARDS.filter(c=>c.type==='character').length,300);
  assert.equal(CARDS.filter(c=>c.type==='item').length,100);
  assert.equal(CARDS.filter(c=>c.type==='monster').length,100);
  assert.equal(CARDS.filter(c=>c.gender==='남성').length,150);
  assert.equal(CARDS.filter(c=>c.gender==='여성').length,150);
  assert.equal(new Set(CARDS.map(c=>c.name)).size,500);
  assert.equal(new Set(CARDS.map(c=>c.art)).size,500);
  for(const c of CARDS){assert.ok(c.name&&c.title&&c.description.length>20&&c.art);assert.ok(RARITIES.some(r=>r.id===c.rarity));}
});
test('expansion adds 15 mature humans, 15 elderly humans and 20 elves',()=>{
  const additions=CARDS.filter(c=>c.edition==='오래된 인연');
  assert.equal(additions.length,50);
  assert.equal(additions.filter(c=>c.race==='인간'&&c.ageGroup==='장년').length,15);
  assert.equal(additions.filter(c=>c.race==='인간'&&c.ageGroup==='노년').length,15);
  assert.equal(additions.filter(c=>c.race==='엘프').length,20);
  assert.equal(additions.filter(c=>c.gender==='남성').length,25);
  assert.equal(additions.filter(c=>c.gender==='여성').length,25);
  assert.equal(additions.filter(c=>c.race==='엘프'&&c.ageGroup==='노년').length,8);
  for(let i=101;i<=150;i++)assert.ok(additions.some(c=>c.id===`c${i}`));
});
test('spring expansion adds exactly 10 young adult male and 10 young adult female elves',()=>{
  const additions=CARDS.filter(c=>c.edition==='새봄의 엘프');
  assert.equal(additions.length,20);
  assert.equal(additions.filter(c=>c.gender==='남성').length,10);
  assert.equal(additions.filter(c=>c.gender==='여성').length,10);
  assert.ok(additions.every(c=>c.race==='엘프'&&c.ageGroup==='청년'&&c.apparentAge>=22&&c.apparentAge<=29));
  assert.ok(additions.every(c=>c.tags.includes('젊은 엘프')));
  for(let i=151;i<=170;i++)assert.ok(additions.some(c=>c.id===`c${i}`));
});
test('existing card identifiers remain available for previous saves',()=>{
  for(let i=1;i<=150;i++)assert.ok(CARDS.some(c=>c.id===`c${String(i).padStart(3,'0')}`));
  for(let i=1;i<=50;i++)assert.ok(CARDS.some(c=>c.id===`i${String(i).padStart(3,'0')}`));
});
test('declared rarity probabilities sum to 100 and boundary draws match',()=>{
  assert.deepEqual(RARITIES.map(r=>r.probability),[39,33,21,5,1.5,.5]);
  assert.equal(RARITIES.reduce((s,r)=>s+r.probability,0),100);
  let start=0;
  for(const r of RARITIES){for(const roll of [start/100,(start+r.probability-.000001)/100]){let index=0;const random=()=>index++===0?roll:0;assert.equal(drawCard(random).rarity,r.id);}start+=r.probability;}
});
test('10 independent results with duplicates allowed; lowest and highest ends are valid',()=>{
  const low=drawTen(()=>0),high=drawTen(()=>.999999999);
  assert.equal(low.length,10);assert.equal(high.length,10);
  assert.ok(low.every(c=>c.rarity==='C'));assert.ok(high.every(c=>c.rarity==='SSR'));
  assert.equal(new Set(low.map(c=>c.id)).size,1);
});
test('every member of every rarity pool can be selected',()=>{
  let start=0;
  for(const r of RARITIES){const pool=CARDS.filter(c=>c.rarity===r.id);pool.forEach((card,i)=>{const values=[(start+r.probability/2)/100,(i+.5)/pool.length];assert.equal(drawCard(()=>values.shift()).id,card.id);});start+=r.probability;}
});

test('every character has a valid profession with an available SVG icon',()=>{
  const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
  for(const card of CARDS.filter(c=>c.type==='character')){
    const profession=PROFESSIONS[card.profession];
    assert.ok(profession,`${card.id} has a profession`);
    assert.ok(html.includes(`id="icon-${profession.icon}"`),`${card.id} has an icon`);
  }
  for(const [id,expected] of Object.entries({c023:'mage',c013:'archer',c001:'warrior',c067:'cook',c170:'royal',c047:'rogue',c038:'healer',c053:'scholar',c102:'artisan',c168:'bard',c103:'merchant',c167:'ranger',c006:'other'})){
    assert.equal(BY_ID[id].profession,expected);
  }
  assert.ok(CARDS.filter(c=>c.type==='item').every(c=>!c.profession));
});

test('100 consecutive low cards guarantee SR, restarting after every guarantee',()=>{
  let cardsSinceHigh=0;
  for(let summon=1;summon<=30;summon++){
    const result=drawSummon(cardsSinceHigh,()=>0);
    cardsSinceHigh=result.cardsSinceHigh;
    assert.equal(result.cards.length,10);
    assert.equal(result.guaranteedIndex,summon%10===0?9:-1);
    assert.equal(result.cards.filter(c=>c.rarity==='SR').length,summon%10===0?1:0);
    assert.equal(cardsSinceHigh,(summon%10)*10);
  }
});

test('natural SR and SSR reset progress and never receive a guarantee label, including at pity',()=>{
  for(const [roll,rarity] of [[.99,'SR'],[.999,'SSR']]){
    for(const start of [0,90,99]){
      const rolls=[roll,0,...Array(18).fill(0)];
      const result=drawSummon(start,()=>rolls.shift());
      assert.equal(result.cards[0].rarity,rarity);
      assert.equal(result.guaranteedIndex,-1);
      assert.equal(result.cardsSinceHigh,9);
      assert.ok(result.cards.slice(1).every(c=>c.rarity==='C'));
    }
  }
});

test('pity uses card order within a batch and counts cards following the guaranteed card',()=>{
  for(const start of [91,95,99]){
    const result=drawSummon(start,()=>0);
    assert.equal(result.guaranteedIndex,99-start);
    assert.equal(result.cardsSinceHigh,start-90);
    assert.equal(result.cards[result.guaranteedIndex].rarity,'SR');
  }
  // Natural SSR after an earlier guarantee is preserved and resets progress again.
  const rolls=[0,0,0,.999,0,...Array(16).fill(0)];
  const result=drawSummon(99,()=>rolls.shift());
  assert.equal(result.guaranteedIndex,0);
  assert.equal(result.cards[0].rarity,'SR');
  assert.equal(result.cards[1].rarity,'SSR');
  assert.equal(result.cardsSinceHigh,8);
});

test('natural high card in the middle postpones pity for another 100 cards',()=>{
  const rolls=[...Array(8).fill(0),.99,0,...Array(10).fill(0)];
  const first=drawSummon(90,()=>rolls.shift());
  assert.equal(first.guaranteedIndex,-1);
  assert.equal(first.cardsSinceHigh,5);
  let progress=first.cardsSinceHigh;
  for(let batch=0;batch<9;batch++){
    const result=drawSummon(progress,()=>0);
    assert.equal(result.guaranteedIndex,-1);
    progress=result.cardsSinceHigh;
  }
  const last=drawSummon(progress,()=>0);
  assert.equal(last.guaranteedIndex,4);
  assert.equal(last.cardsSinceHigh,5);
});

test('all natural high cards stay unchanged without a guarantee',()=>{
  for(const [roll,rarity] of [[.99,'SR'],[.999,'SSR']]){
    const result=drawSummon(99,()=>roll);
    assert.equal(result.cards.length,10);
    assert.ok(result.cards.every(c=>c.rarity===rarity));
    assert.equal(result.guaranteedIndex,-1);
    assert.equal(result.cardsSinceHigh,0);
  }
});

// Run the game entry point with its real HTML IDs and event handlers.
function bootGame(saved,roll=0,cards=CARDS){
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const element=()=>({
    textContent:'',innerHTML:'',style:{},dataset:{},clientWidth:0,clientHeight:0,
    classList:{toggle(){},add(){},remove(){}},listeners:{},
    addEventListener(event,handler){this.listeners[event]=handler;},
    setAttribute(){},focus(){},close(){this.open=false;},showModal(){this.open=true;},
    querySelector(){return element();}
  });
  const elements=Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([,id])=>[id,element()]));
  const nav=['summon','inventory','codex'].map(view=>Object.assign(element(),{dataset:{view}}));
  const types=['all','character','item','monster','favorite'].map(type=>Object.assign(element(),{dataset:{type}}));
  let raw=saved?JSON.stringify(saved):null;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/game.js'),'utf8'),{
    GachaCatalog:{CARDS:cards,RARITIES,PROFESSIONS,BY_ID:Object.fromEntries(cards.map(card=>[card.id,card])),drawSummon:progress=>drawSummon(progress,()=>roll)},
    GachaCardOrder,
    document:{body:element(),getElementById(id){assert.ok(elements[id],`HTML contains #${id}`);return elements[id];},querySelectorAll:selector=>selector==='.nav-button'?nav:selector==='[data-type]'?types:[]},
    localStorage:{getItem:()=>raw,setItem:(key,value)=>{raw=value;}},
    matchMedia:()=>({matches:true}),ResizeObserver:class{observe(){}},navigator:{},
    setTimeout:()=>0,clearTimeout(){}
  });
  return {elements,nav,types,html,saved:()=>JSON.parse(raw)};
}
const savedGame=()=>({version:1,owned:{c001:{count:2},c002:{count:1},i001:{count:7}},favorites:[],cardsSinceHigh:95});
const visibleCardIds=game=>[...game.elements.collectionGrid.innerHTML.matchAll(/data-card="([^"]+)"/g)].map(([,id])=>id);

test('inventory and codex keep the fixed order across filters, navigation and reloads',()=>{
  const owned=Object.fromEntries(CARDS.map(c=>[c.id,{count:1,last:10}]));
  const saved={version:1,owned,favorites:[]};
  const game=bootGame(saved);
  assert.match(game.html,/<script defer src="js\/card-order.js"><\/script>\s*<script defer src="js\/game.js">/);
  for(const nav of [game.nav[1],game.nav[2],game.nav[1]]){
    nav.listeners.click();
    assert.deepEqual(visibleCardIds(game).filter(id=>CARD_ORDER.includes(id)),CARD_ORDER);
  }
  game.elements.rarityFilters.listeners.click({target:{closest:()=>({dataset:{rarity:'SSR'}})}});
  assert.deepEqual(visibleCardIds(game),[...CARD_ORDER.filter(id=>BY_ID[id].rarity==='SSR'),...CARDS.filter(c=>c.rarity==='SSR'&&!CARD_ORDER.includes(c.id)).sort((a,b)=>a.name.localeCompare(b.name,'ko')).map(c=>c.id)]);
  game.elements.rarityFilters.listeners.click({target:{closest:()=>({dataset:{rarity:'all'}})}});
  for(const sort of ['count','recent']){
    game.elements.sortSelect.listeners.change({target:{value:sort}});
    assert.deepEqual(visibleCardIds(game).filter(id=>CARD_ORDER.includes(id)),CARD_ORDER);
  }
  game.elements.sortSelect.listeners.change({target:{value:'name'}});
  assert.deepEqual(visibleCardIds(game),[...CARDS].sort((a,b)=>a.name.localeCompare(b.name,'ko')).map(c=>c.id));
  const reloaded=bootGame(saved);
  reloaded.nav[2].listeners.click();
  assert.deepEqual(visibleCardIds(reloaded).filter(id=>CARD_ORDER.includes(id)),CARD_ORDER);
});

test('new cards follow existing cards within their rarity while selected sort priorities still apply',()=>{
  const additions=[{...BY_ID.c010,id:'future-a',name:'하늘'},{...BY_ID.c010,id:'future-z',name:'가람'}];
  const game=bootGame({version:1,owned:{c001:{count:8,last:20},c010:{count:1,last:10}},favorites:[]},0,[...additions,...CARDS]);
  game.nav[2].listeners.click();
  const existingSSR=CARD_ORDER.filter(id=>BY_ID[id].rarity==='SSR');
  const addedSSR=[...additions,...CARDS.filter(c=>c.rarity==='SSR'&&!CARD_ORDER.includes(c.id))].sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  const expectedSSR=[...existingSSR,...addedSSR.map(c=>c.id)];
  assert.deepEqual(visibleCardIds(game).slice(0,expectedSSR.length),expectedSSR);
  assert.equal(BY_ID[visibleCardIds(game)[expectedSSR.length]].rarity,'SR');
  game.nav[1].listeners.click();
  assert.deepEqual(visibleCardIds(game),['c010','c001']);
  for(const sort of ['count','recent']){
    game.elements.sortSelect.listeners.change({target:{value:sort}});
    assert.deepEqual(visibleCardIds(game),['c001','c010']);
  }
});

test('game shows pity progress, owned types without duplicates, exact rates, and no backup actions',()=>{
  const {elements,nav,html}=bootGame(savedGame());
  assert.match(html,/<select id="sortSelect"[^>]*><option value="rarity">/);
  assert.doesNotMatch(html,/<option value="shuffle">/);
  const assertDescending=()=>{
    const ranks=[...elements.collectionGrid.innerHTML.matchAll(/data-card="([^"]+)"/g)].map(([,id])=>RARITIES.findIndex(r=>r.id===BY_ID[id].rarity));
    assert.ok(ranks.length>0);
    assert.ok(ranks.every((rank,index)=>index===0||ranks[index-1]>=rank));
  };
  assert.equal(elements.guaranteeProgress.textContent,'SR확정 95/100');
  nav[1].listeners.click();
  assertDescending();
  assert.equal(elements.characterTypeCount.textContent,'2종');
  assert.equal(elements.itemTypeCount.textContent,'1종');
  nav[2].listeners.click();
  assertDescending();
  assert.equal(elements.collectionSubtitle.textContent,'300명의 동료 · 100가지 보물 · 100종의 몬스터.');
  assert.equal(elements.characterTypeCount.textContent,'300종');
  assert.equal(elements.itemTypeCount.textContent,'100종');
  nav[1].listeners.click();
  assert.equal(elements.characterTypeCount.textContent,'2종');
  elements.settingsButton.listeners.click();
  assert.match(elements.infoContent.innerHTML,/>21%</);
  assert.match(elements.infoContent.innerHTML,/>1\.5%</);
  assert.match(elements.infoContent.innerHTML,/>0\.5%</);
  assert.doesNotMatch(elements.infoContent.innerHTML,/exportButton|importButton|importFile|내보내기|불러오기/);
});

test('game persists pity and pending guarantee across reload without drawing again',()=>{
  const game=bootGame(savedGame());
  assert.match(game.elements.bonusProgress.textContent,/확정까지 5장/);
  game.elements.drawAgainButton.listeners.click();
  const saved=game.saved();
  assert.equal(saved.total,20);
  assert.equal(saved.cardsSinceHigh,5);
  assert.equal(saved.pending.filter(entry=>entry.guaranteed).length,1);
  assert.equal(saved.pending[4].guaranteed,true);
  assert.match(game.elements.drawGrid.innerHTML,/guaranteed-label/);
  const reloaded=bootGame(saved);
  assert.equal(reloaded.elements.guaranteeProgress.textContent,'SR확정 5/100');
  assert.match(reloaded.elements.bonusProgress.textContent,/확정까지 95장/);
  reloaded.elements.summonButton.listeners.click();
  assert.equal(reloaded.saved().total,20);
  assert.match(reloaded.elements.drawGrid.innerHTML,/guaranteed-label/);
});

test('game leaves natural highs unlabelled and starts old saves at a fresh pity count',()=>{
  for(const roll of [.99,.999]){
    const game=bootGame(savedGame(),roll);
    game.elements.drawAgainButton.listeners.click();
    assert.equal(game.saved().cardsSinceHigh,0);
    assert.equal(game.elements.guaranteeProgress.textContent,'SR확정 0/100');
    assert.ok(game.saved().pending.every(entry=>!entry.guaranteed));
    assert.doesNotMatch(game.elements.drawGrid.innerHTML,/guaranteed-label/);
  }
  const legacy=savedGame();delete legacy.cardsSinceHigh;
  const game=bootGame(legacy);
  assert.equal(game.elements.guaranteeProgress.textContent,'SR확정 0/100');
  assert.match(game.elements.bonusProgress.textContent,/확정까지 100장/);
});

test('original monster expansion keeps exactly C20 N15 R10 E5',()=>{
  const monsters=CARDS.filter(c=>c.edition==='숲 너머의 몬스터');
  assert.equal(monsters.length,50);
  assert.deepEqual(Object.fromEntries(RARITIES.map(r=>[r.id,monsters.filter(c=>c.rarity===r.id).length])),{C:20,N:15,R:10,E:5,SR:0,SSR:0});
  for(let i=1;i<=50;i++)assert.ok(BY_ID['m'+String(i).padStart(3,'0')]);
  for(const c of monsters){assert.ok(c.species&&c.faction&&c.tags.includes('몬스터'));assert.equal(c.gender,undefined);}
  assert.equal(monsters.filter(c=>c.species==='유령').length,1);
  const beasts=monsters.filter(c=>c.creatureGroup==='beast');
  assert.equal(new Set(beasts.map(c=>c.species)).size,beasts.length);
  for(const species of ['뱀','거미','박쥐','들쥐','멧돼지','늑대'])assert.equal(monsters.filter(c=>c.species===species).length,1);
});
test('monster inventory, codex, search, details and saves use their own type',()=>{
  const game=bootGame({version:1,owned:{c001:{count:1},m001:{count:3},m050:{count:1}},favorites:['m050']});
  game.nav[1].listeners.click();
  assert.equal(game.elements.monsterTypeCount.textContent,'2종');
  game.types.find(b=>b.dataset.type==='monster').listeners.click();
  assert.deepEqual(new Set(visibleCardIds(game)),new Set(['m001','m050']));
  assert.doesNotMatch(game.elements.collectionGrid.innerHTML,/undefined/);
  game.elements.collectionGrid.listeners.click({target:{closest:()=>({dataset:{card:'m001'}})}});
  assert.match(game.elements.detailContent.innerHTML,/오크/);
  assert.doesNotMatch(game.elements.detailContent.innerHTML,/undefined|TREASURES OF THE FOREST/);
  game.nav[2].listeners.click();
  assert.equal(game.elements.monsterTypeCount.textContent,'100종');
  assert.equal(visibleCardIds(game).length,100);
  game.elements.rarityFilters.listeners.click({target:{closest:()=>({dataset:{rarity:'E'}})}});
  assert.equal(visibleCardIds(game).length,10);
  assert.ok(visibleCardIds(game).every(id=>BY_ID[id].type==='monster'&&BY_ID[id].rarity==='E'));
  game.elements.rarityFilters.listeners.click({target:{closest:()=>({dataset:{rarity:'SR'}})}});
  assert.deepEqual(new Set(visibleCardIds(game)),new Set(['m097','m098','m099']));
  game.elements.rarityFilters.listeners.click({target:{closest:()=>({dataset:{rarity:'SSR'}})}});
  assert.deepEqual(visibleCardIds(game),['m100']);
  game.elements.rarityFilters.listeners.click({target:{closest:()=>({dataset:{rarity:'all'}})}});
  game.elements.searchInput.listeners.input({target:{value:'거미'}});
  assert.deepEqual(visibleCardIds(game),['m010']);
});

test('second monster expansion adds 50 new species with SR3 SSR1 and keeps original cards',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const old=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/monster-cards.json'),'utf8'));
  for(const {appearance,...card} of old)assert.deepEqual(BY_ID[card.id],card);
  const added=CARDS.filter(c=>c.edition==='미지의 땅의 몬스터');
  assert.equal(added.length,50);
  assert.deepEqual(Object.fromEntries(RARITIES.map(r=>[r.id,added.filter(c=>c.rarity===r.id).length])),{C:18,N:14,R:9,E:5,SR:3,SSR:1});
  const oldSpecies=new Set(old.map(c=>c.species));
  assert.ok(added.every(c=>!oldSpecies.has(c.species)));
  assert.equal(new Set(added.map(c=>c.species)).size,50);
  for(let i=51;i<=100;i++)assert.ok(BY_ID['m'+String(i).padStart(3,'0')]);
  const monsters=CARDS.filter(c=>c.type==='monster');
  assert.equal(monsters.filter(c=>c.species==='유령').length,1);
  const beasts=monsters.filter(c=>c.creatureGroup==='beast');
  assert.equal(new Set(beasts.map(c=>c.species)).size,beasts.length);
});

test('new item cards appear in inventory, codex, search and details',()=>{
  const added=CARDS.filter(card=>card.edition==='숲 너머의 보물');
  assert.equal(added.length,50);
  assert.deepEqual(Object.fromEntries(RARITIES.map(r=>[r.id,added.filter(card=>card.rarity===r.id).length])),{C:10,N:10,R:10,E:10,SR:6,SSR:4});
  for(let number=1;number<=100;number++){
    assert.equal(BY_ID['i'+String(number).padStart(3,'0')].type,'item');
  }
  const saved={version:1,owned:{i001:{count:2},i051:{count:1},i100:{count:1}},favorites:['i100']};
  const game=bootGame(saved);
  game.nav[1].listeners.click();
  game.types.find(button=>button.dataset.type==='item').listeners.click();
  assert.deepEqual(new Set(visibleCardIds(game)),new Set(['i001','i051','i100']));
  game.elements.collectionGrid.listeners.click({target:{closest:()=>({dataset:{card:'i100'}})}});
  assert.match(game.elements.detailContent.innerHTML,/무한의 문고리/);
  assert.doesNotMatch(game.elements.detailContent.innerHTML,/undefined/);
  game.nav[2].listeners.click();
  assert.equal(game.elements.itemTypeCount.textContent,'100종');
  assert.equal(visibleCardIds(game).length,100);
  game.elements.searchInput.listeners.input({target:{value:'숲 너머의 보물'}});
  assert.deepEqual(new Set(visibleCardIds(game)),new Set(added.map(card=>card.id)));
  const reloaded=bootGame(saved);
  reloaded.nav[1].listeners.click();
  reloaded.types.find(button=>button.dataset.type==='item').listeners.click();
  assert.deepEqual(new Set(visibleCardIds(reloaded)),new Set(['i001','i051','i100']));
});
