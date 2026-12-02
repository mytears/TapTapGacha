const fs=require('node:fs/promises');
const path=require('node:path');
const sharp=require('sharp');
const {CARDS}=require('../js/catalog.js');
(async()=>{
  let total=0;
  for(const card of CARDS){
    const file=path.join(__dirname,'..','assets/cards',card.id+'.webp');
    const meta=await sharp(file).metadata();
    if(meta.width<720||meta.height<1080)throw new Error(`${card.id}: insufficient HD resolution ${meta.width}x${meta.height}`);
    const thumb=await sharp(path.join(__dirname,'..','assets/thumbs',card.id+'.webp')).metadata();
    if(thumb.width!==320)throw new Error(`${card.id}: thumbnail width ${thumb.width}`);
    total+=(await fs.stat(file)).size;
  }
  console.log(`Verified all ${CARDS.length} unique HD artwork files and ${CARDS.length} thumbnails. HD total ${(total/1024/1024).toFixed(1)} MB.`);
})().catch(error=>{console.error(error.message);process.exitCode=1;});
