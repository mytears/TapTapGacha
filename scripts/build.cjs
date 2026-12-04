const fs=require('node:fs/promises');
const path=require('node:path');
const {CARDS}=require('../js/catalog.js');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'dist');
const fonts=['MaruBuri-Regular.woff2','MaruBuri-SemiBold.woff2','MaruBuri-Bold.woff2','PretendardVariable.woff2','MaruBuri-LICENSE.txt','Pretendard-LICENSE.txt','SOURCES.json'].map(name=>`assets/fonts/${name}`);
const files=['index.html','styles.css','portrait.css','js/catalog.js','js/card-order.js','js/game.js','sw.js','manifest.webmanifest','assets/emblem.svg','assets/card-back.svg','assets/icon-192.png','assets/icon-512.png','assets/forest.webp',...CARDS.flatMap(c=>[`assets/cards/${c.id}.webp`,`assets/thumbs/${c.id}.webp`])];
(async()=>{
  files.push(...fonts);
  for(const file of files){await fs.access(path.join(root,file));}
  for(const file of files){const dest=path.join(out,file);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.copyFile(path.join(root,file),dest);}
  const total=(await Promise.all(files.map(f=>fs.stat(path.join(out,f))))).reduce((sum,s)=>sum+s.size,0);
  console.log(`Built ${files.length} files (${(total/1024/1024).toFixed(1)} MB). Open dist/index.html or serve dist/ with any static server.`);
})().catch(error=>{console.error('Build failed:',error.message);process.exitCode=1;});
