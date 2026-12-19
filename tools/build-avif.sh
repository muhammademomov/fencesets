#!/bin/bash
# Makes a smaller AVIF copy (x.jpg.avif) of every JPG in site/img and lists them in server/avif.json. macOS only (sips).
# Run it again after adding or replacing a photo. A copy is used only while its JPG has the size listed there,
# so a replaced photo is never shown with an old copy.
cd "$(dirname "$0")/.." || exit 1
find site/img -name '*.jpg' -print0 | xargs -0 -P 4 -I{} sips -s format avif -s formatOptions 50 {} --out {}.avif >/dev/null 2>&1
node -e '
const fs=require("fs"),out={};
for(const f of fs.readdirSync("site/img",{recursive:true}).sort()){if(!f.endsWith(".jpg"))continue;
 const j="site/img/"+f,a=j+".avif";if(!fs.existsSync(a))continue;const s=fs.statSync(j).size;
 if(fs.statSync(a).size<s*0.85)out["/img/"+f]=s;else fs.unlinkSync(a)}
fs.writeFileSync("server/avif.json",JSON.stringify(out,null,1)+"\n");console.log(Object.keys(out).length+" AVIF copies")'
