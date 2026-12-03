const fs=require('node:fs/promises');
const path=require('node:path');
const sharp=require('sharp');
const {CARDS}=require('../js/catalog.js');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'assets/cards');
const thumbs=path.join(root,'assets/thumbs');
const watch=process.argv.includes('--watch');
const expected=new Set(CARDS.map(c=>c.id));
let lastProgress=-1;
async function exists(file){try{await fs.access(file);return true;}catch{return false;}}
async function pass(){
  await fs.mkdir(thumbs,{recursive:true});
  const names=(await fs.readdir(source)).filter(name=>/^[cim]\d{3}\.png$/.test(name)&&expected.has(name.slice(0,-4)));
  let optimized=0;
  for(const name of names){
    const stem=name.slice(0,-4),full=path.join(source,stem+'.webp'),small=path.join(thumbs,stem+'.webp');
    if(await exists(full)&&await exists(small)){optimized++;continue;}
    try{
      const pipeline=sharp(path.join(source,name));
      const metadata=await pipeline.metadata();
      if(metadata.width<720||metadata.height<1080)throw new Error(`${name} is below HD portrait size`);
      await pipeline.clone().webp({quality:88,effort:5}).toFile(full);
      await pipeline.clone().resize({width:320,withoutEnlargement:true}).webp({quality:81,effort:5}).toFile(small);
      optimized++;
    }catch(error){console.error(name,error.message);}
  }
  const bg=path.join(root,'assets/forest.webp');
  if(!(await exists(bg)))await sharp(path.join(root,'assets/forest.png')).webp({quality:92,effort:5}).toFile(bg);
  if(optimized!==lastProgress){console.log(`Artwork: ${optimized}/${CARDS.length} HD WebP portraits + thumbnails ready.`);lastProgress=optimized;}
  return optimized;
}
(async()=>{do{if(await pass()===CARDS.length||!watch)break;await new Promise(resolve=>setTimeout(resolve,15000));}while(watch);})().catch(error=>{console.error(error);process.exitCode=1;});
