#!/bin/sh
# Copies the site footage and photos the social ad uses and builds its soundtrack. Run from video/.
set -e
mkdir -p public/ad/raw public/ad/styles
for n in 3 6 7 8; do cp "../site/work/work-$n.mp4" public/ad/raw/; done
cp ../site/img/cat/style-*.jpg public/ad/styles/
cp ../site/img/cat/hero-about.jpg public/ad/
node scripts/make-ad-audio.mjs public/ad/music.wav
