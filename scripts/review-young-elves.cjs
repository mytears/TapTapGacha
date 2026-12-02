const fs=require('node:fs/promises');
const path=require('node:path');
const sharp=require('sharp');
const {CARDS}=require('../js/catalog.js');
const root=path.resolve(__dirname,'..');
(async()=>{
  const cards=CARDS.filter(c=>c.edition==='새봄의 엘프'),layers=[];
  await fs.mkdir(path.join(root,'.preview'),{recursive:true});
  for(let i=0;i<cards.length;i++){
    const c=cards[i],left=(i%5)*200,top=Math.floor(i/5)*320;
    const art=await sharp(path.join(root,c.art)).resize(194,291).toBuffer();
    layers.push({input:art,left:left+3,top});
    layers.push({input:Buffer.from(`<svg width="200" height="29"><text x="100" y="19" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#edd8ae">${c.id} · ${c.rarity} · ${c.apparentAge}</text></svg>`),left,top:top+291});
  }
  await sharp({create:{width:1000,height:1280,channels:3,background:'#102b28'}}).composite(layers).jpeg({quality:94}).toFile(path.join(root,'.preview/young-elves-review.jpg'));
  console.log('Created contact sheet for all 20 young adult elves.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
