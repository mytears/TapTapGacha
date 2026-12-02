const test=require('node:test');
const assert=require('node:assert/strict');
const {CARDS,RARITIES,drawCard,drawTen}=require('../js/catalog.js');
test('200 unique cards, 150 characters with 75 men and 75 women, 50 items',()=>{
  assert.equal(CARDS.length,200);assert.equal(new Set(CARDS.map(c=>c.id)).size,200);
  assert.equal(CARDS.filter(c=>c.type==='character').length,150);
  assert.equal(CARDS.filter(c=>c.type==='item').length,50);
  assert.equal(CARDS.filter(c=>c.gender==='남성').length,75);
  assert.equal(CARDS.filter(c=>c.gender==='여성').length,75);
  assert.equal(new Set(CARDS.map(c=>c.name)).size,200);
  assert.equal(new Set(CARDS.map(c=>c.art)).size,200);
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
test('original card identifiers remain available for version-1 saves',()=>{
  for(let i=1;i<=100;i++)assert.ok(CARDS.some(c=>c.id===`c${String(i).padStart(3,'0')}`));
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
