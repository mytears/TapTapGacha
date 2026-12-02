// Local QA contact sheets; the original artwork remains unchanged.
const fs=require('node:fs/promises');
const sharp=require('sharp');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {CARDS}=require('../js/catalog.js');
(async()=>{
  await fs.mkdir(path.join(root,'.preview'),{recursive:true});
  const cards=CARDS.filter(c=>c.edition==='오래된 인연');
  for(let page=0;page<2;page++){
    const batch=cards.slice(page*25,page*25+25),layers=[];
    for(let i=0;i<batch.length;i++){
      const c=batch[i],left=(i%5)*200,top=Math.floor(i/5)*320;
      const art=await sharp(path.join(root,c.art)).resize(194,291).toBuffer();
      layers.push({input:art,left:left+3,top});
      const label=Buffer.from(`<svg width="200" height="29"><text x="100" y="19" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#edd8ae">${c.id} · ${c.rarity} · ${c.age}</text></svg>`);
      layers.push({input:label,left,top:top+291});
    }
    await sharp({create:{width:1000,height:1600,channels:3,background:'#102b28'}}).composite(layers).jpeg({quality:92}).toFile(path.join(root,`.preview/expansion-review-${page+1}.jpg`));
  }
  console.log('Created two contact sheets for all 50 new characters.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
