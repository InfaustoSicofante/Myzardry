#!/bin/sh
# Prepara l'app desktop: copia la build e la rende caricabile da file://
set -e
npx vite build
mkdir -p release/app/dist
cp -r dist/. release/app/dist/
sed -i 's|<script type="module" crossorigin src=|<script defer src=|; s| crossorigin href=| href=|' release/app/dist/index.html
mkdir -p release/app/electron
cp electron/main.cjs release/app/electron/main.cjs
printf '{\n  "name": "abissi-di-morvane",\n  "productName": "Abissi di Morvane",\n  "version": "0.1.0",\n  "main": "electron/main.cjs"\n}\n' > release/app/package.json
