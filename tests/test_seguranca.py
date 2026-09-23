from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import analytics

import construir
import verificar


class SegurancaTests(unittest.TestCase):
    def test_hash_da_inicializacao_corresponde_a_csp_do_nginx(self):
        nginx=(construir.RAIZ/'infra/nginx.conf').read_text(encoding='utf-8')
        self.assertEqual(2, nginx.count(f"'{analytics.HASH_CSP}'"))
        self.assertIn('https://www.googleadservices.com', nginx)
        self.assertNotIn("'unsafe-inline'", nginx)
        self.assertNotIn("'unsafe-eval'", nginx)

    def test_tag_adicional_e_codigo_acrescentado_sao_rejeitados(self):
        for fragmento in (analytics.HTML,
                          analytics.HTML.replace(analytics.ID, 'G-OUTRACONTA'),
                          '<script>'+analytics.INICIALIZACAO+'window.teste=1;</script>'):
            with self.subTest(fragmento=fragmento):
                self.assertTrue(self.verificar_fragmento(fragmento))

    def verificar_fragmento(self, fragmento):
        html=(construir.SAIDA/'index.html').read_text(encoding='utf-8')
        with tempfile.TemporaryDirectory() as pasta, patch.object(verificar, 'erros', []):
            pagina=Path(pasta)/'index.html'
            pagina.write_text(html.replace('</main>',fragmento+'</main>'),encoding='utf-8')
            verificar.checar_pagina(pagina,'index.html',{},False)
            return [erro for erro in verificar.erros if ': 6.' in erro]

    def test_script_e_handler_sao_rejeitados(self):
        for fragmento in ('<script>window.teste=1</script>', '<img src="/x.png" onerror="window.teste=1">',
                          '<svg onload="window.teste=1"></svg>', '<script type="module" src="/x.js"></script>'):
            with self.subTest(fragmento=fragmento):
                self.assertTrue(self.verificar_fragmento(fragmento))

    def test_javascript_codificado_tambem_e_rejeitado(self):
        for href in ('jav&#x61;script:alert(1)', 'java&#9;script:alert(1)', '&#32;javascript:alert(1)',
                     'data:text/html,teste', 'blob:https://exemplo.org/123'):
            with self.subTest(href=href):
                self.assertTrue(self.verificar_fragmento(f'<a href="{href}">Abrir</a>'))

    def test_incorporacoes_e_estilos_inline_sao_rejeitados(self):
        for fragmento in ("<p style='color:red'>Teste</p>", '<iframe srcdoc="teste"></iframe>',
                          '<object data="/x.svg"></object>', '<style>body{display:none}</style>',
                          '<meta http-equiv="refresh" content="0;url=https://exemplo.org">'):
            with self.subTest(fragmento=fragmento):
                self.assertTrue(self.verificar_fragmento(fragmento))

    def test_jsonld_local_nao_executavel_e_preservado(self):
        self.assertEqual([],self.verificar_fragmento('<script type="application/ld+json">{"@type":"Thing"}</script>'))

    def test_copia_publica_exclui_codigo_configuracao_e_mapas(self):
        with tempfile.TemporaryDirectory() as pasta:
            raiz=Path(pasta); origem=raiz/'origem'; origem.mkdir()
            nomes=['site.css','foto.webp','OFL.txt','.env','.git/config','app.js','site.css.map',
                   'dados.json','chave.pem','arquivo.zip','codigo.py','README.md']
            for nome in nomes:
                arquivo=origem/nome; arquivo.parent.mkdir(parents=True,exist_ok=True)
                arquivo.write_text('teste',encoding='utf-8')
            with patch.object(construir,'ESTATICO',origem), patch.object(construir,'SAIDA',raiz/'saida'):
                construir.copiar_estatico()
            copiados={p.relative_to(raiz/'saida/estatico').as_posix() for p in (raiz/'saida/estatico').rglob('*') if p.is_file()}
            self.assertEqual({'site.css','foto.webp','OFL.txt'},copiados)


if __name__=='__main__': unittest.main()
