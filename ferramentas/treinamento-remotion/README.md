# Vídeos do treinamento

As 22 aulas usam o mesmo catálogo de `portal/profissional/treinamento/catalogo.json`. Todas as pessoas e situações mostradas são fictícias. Cada composição tem 17,5 segundos, três passos e legendas visuais em português. O material é ilustrativo; ele não executa ações clínicas nem assinaturas.

```powershell
npm ci
npm run lint
npm run render:aulas
npx remotion studio --no-open
```

Os MP4 gerados ficam em `portal/profissional/treinamento/videos/` e são incluídos no pacote do portal. Para acrescentar uma aula, inclua um item no catálogo e renderize novamente. A galeria no portal usa o mesmo catálogo.
