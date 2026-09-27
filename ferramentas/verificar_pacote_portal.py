"""Confere que o pacote privado contém apenas arquivos públicos previstos."""
import hashlib
import json
from pathlib import Path

artefatos = Path(__file__).resolve().parents[1] / 'artifacts'
raiz = artefatos / 'portal-release'
manifesto = json.loads((artefatos / 'portal-release-manifesto.json').read_text(encoding='utf-8'))
esperados = set(manifesto['arquivos'])
presentes = {p.relative_to(raiz).as_posix() for p in raiz.rglob('*') if p.is_file()}
assert presentes == esperados, 'O pacote contém arquivo ausente ou inesperado.'
extensoes = {'.html', '.css', '.js', '.mjs', '.json', '.mp4', '.png', '.woff2', '.bcmap', '.pfb', '.ttf', '.txt'}
for nome, digest in manifesto['arquivos'].items():
    arquivo = raiz / nome
    assert arquivo.suffix.lower() in extensoes, f'Extensão não permitida: {nome}'
    assert hashlib.sha256(arquivo.read_bytes()).hexdigest() == digest, f'Hash divergente: {nome}'
print(f'Pacote verificado: {len(esperados)} arquivos públicos, sem documentação interna ou sobras.')
