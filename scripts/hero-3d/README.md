Fonte do "+" em 3D do banner da Área do Prescritor.

    npm i --no-save three@0.170.0 esbuild@0.28.2
    npx esbuild scripts/hero-3d/mais.js --bundle --minify --format=iife --target=es2020 --outfile=area-do-prescritor_assets/cena.js

Depois, subir o número em `cena.js?v=` no area-do-prescritor.html.
