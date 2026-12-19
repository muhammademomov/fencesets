#!/bin/bash
# Makes a smaller AVIF copy (x.jpg.avif) of every JPG in site/img and lists them in server/avif.json. macOS only (sips).
# Run it again after adding or replacing a photo. A copy is used only while its JPG has the size listed there,
# so a replaced photo is never shown with an old copy.
cd "$(dirname "$0")/.." || exit 1
# The width and height must be even: sips makes a fully transparent AVIF from a photo with an odd side, so one pixel is cut off.
one() {
  w=$(sips -g pixelWidth "$1" | awk '/pixelWidth/{print $2}'); h=$(sips -g pixelHeight "$1" | awk '/pixelHeight/{print $2}')
  sips -c $((h / 2 * 2)) $((w / 2 * 2)) -s format avif -s formatOptions 50 "$1" --out "$1.avif" >/dev/null 2>&1
}
export -f one
find site/img -name '*.jpg' -print0 | xargs -0 -P 4 -I{} bash -c 'one "$1"' _ {}
node -e '
const fs=require("fs"),out={};
for(const f of fs.readdirSync("site/img",{recursive:true}).sort()){if(!f.endsWith(".jpg"))continue;
 const j="site/img/"+f,a=j+".avif";if(!fs.existsSync(a))continue;const s=fs.statSync(j).size;
 if(fs.statSync(a).size<s*0.85)out["/img/"+f]=s;else fs.unlinkSync(a)}
fs.writeFileSync("server/avif.json",JSON.stringify(out,null,1)+"\n");console.log(Object.keys(out).length+" AVIF copies")'
