"""Artefato do portal, separado dos arquivos institucionais de publico/."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import runpy

raiz = Path(__file__).resolve().parents[1]
runpy.run_path(str(raiz / 'ferramentas/preparar-marca-portal.py'), run_name='__main__')
runpy.run_path(str(raiz / 'ferramentas/preparar-pdf-portal.py'), run_name='__main__')
destino = raiz / "artifacts" / "portal-release"
artefatos = (raiz / "artifacts").resolve()
if not destino.resolve().is_relative_to(artefatos):
    raise RuntimeError("O destino do portal precisa permanecer na pasta de artefatos.")
if destino.exists():
    shutil.rmtree(destino)
destino.mkdir(parents=True, exist_ok=True)
arquivos = ["index.html", "portal.css", "portal.js", "marca/logo.png", "marca/cores.css", "marca/plex-sans-400.woff2", "marca/plex-sans-600.woff2", "marca/OFL.txt"]
extensoes_publicas = {'.html', '.css', '.js', '.mjs', '.json', '.mp4', '.png', '.woff2', '.bcmap', '.pfb', '.ttf'}
arquivos += [p.relative_to(raiz / 'portal').as_posix() for p in sorted((raiz / 'portal' / 'profissional').rglob('*'))
             if p.is_file() and p.suffix.lower() in extensoes_publicas]
hashes = {}
for nome in arquivos:
    origem = raiz / "portal" / nome
    (destino / nome).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(origem, destino / nome)
    hashes[nome] = hashlib.sha256(origem.read_bytes()).hexdigest()
manifesto = {
    "contrato": 1,
    "repositorio": "lucaszaous-creator/clinica-site",
    "commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=raiz, text=True).strip(),
    "alteracoes_locais": bool(subprocess.check_output(["git", "status", "--porcelain", "--", "portal"], cwd=raiz, text=True).strip()),
    "arquivos": hashes,
}
manifesto_privado = artefatos / "portal-release-manifesto.json"
manifesto_privado.write_text(json.dumps(manifesto, ensure_ascii=False, indent=2), encoding="utf-8")
print("Portal empacotado em", destino)
