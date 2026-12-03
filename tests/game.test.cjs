const test=require('node:test');
const assert=require('node:assert/strict');
const {CARDS,RARITIES,PROFESSIONS,BY_ID,drawCard,drawTen,drawSummon}=require('../js/catalog.js');
test('350 unique cards, 300 characters with 150 men and 150 women, 50 items',()=>{
  assert.equal(CARDS.length,350);assert.equal(new Set(CARDS.map(c=>c.id)).size,350);
  assert.equal(CARDS.filter(c=>c.type==='character').length,300);
  assert.equal(CARDS.filter(c=>c.type==='item').length,50);
  assert.equal(CARDS.filter(c=>c.gender==='남성').length,150);
  assert.equal(CARDS.filter(c=>c.gender==='여성').length,150);
  assert.equal(new Set(CARDS.map(c=>c.name)).size,350);
  assert.equal(new Set(CARDS.map(c=>c.art)).size,350);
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

test('100th and 200th cards guarantee SR within exactly ten results',()=>{
  for(const drawNumber of [10,20,30]){
    const result=drawSummon(drawNumber,()=>0);
    assert.equal(result.cards.length,10);
    assert.equal(result.cards.filter(c=>c.rarity==='SR').length,1);
    assert.equal(result.cards[result.guaranteedIndex].rarity,'SR');
  }
  for(const drawNumber of [1,9,11,19,21]){
    const result=drawSummon(drawNumber,()=>0);
    assert.equal(result.guaranteedIndex,-1);
    assert.ok(result.cards.every(c=>c.rarity==='C'));
  }
});

test('guarantee preserves natural SR and SSR and upgrades the lowest other card',()=>{
  const rolls=[.96,0,.999,0,...Array(16).fill(0),0];
  const result=drawSummon(10,()=>rolls.shift());
  assert.equal(result.cards.length,10);
  assert.equal(result.cards.filter(c=>c.rarity==='SR').length,2);
  assert.equal(result.cards[0].rarity,'SR');
  assert.equal(result.cards[1].rarity,'SSR');
  assert.equal(result.guaranteedIndex,2);
  const allSR=drawSummon(10,()=>.96);
  assert.equal(allSR.cards.length,10);
  assert.ok(allSR.cards.every(c=>c.rarity==='SR'));
  assert.equal(allSR.guaranteedIndex,-1);
});
