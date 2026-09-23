"""Testes contra o Nginx real, inclusive respostas de erro e redirects."""
import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import analytics
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from xml.etree import ElementTree as ET

BASE=os.environ.get('BASE','http://127.0.0.1:8080')
class SemRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
opener=build_opener(SemRedirect())
HEADERS=['Content-Security-Policy','Strict-Transport-Security','X-Content-Type-Options','Referrer-Policy','Permissions-Policy','X-Frame-Options']

def pedir(path,status=200,method='GET',host=None):
    try: resposta=opener.open(Request(BASE+path,method=method,headers={'Host':host} if host else {}),timeout=10)
    except HTTPError as e: resposta=e
    assert resposta.code==status,(path,method,resposta.code,status)
    for header in HEADERS: assert resposta.headers.get(header),(path,header)
    csp={parte.split()[0]: parte.split()[1:] for parte in resposta.headers['Content-Security-Policy'].split(';') if parte.strip()}
    for diretiva in ('default-src','script-src-attr','object-src','base-uri','form-action','frame-ancestors'):
        assert csp.get(diretiva)==["'none'"],(path,'CSP enfraquecida',diretiva)
    for diretiva in ('script-src', 'script-src-elem'):
        assert csp.get(diretiva)==[f"'{analytics.HASH_CSP}'", 'https://www.googletagmanager.com/gtag/js', 'https://www.googleadservices.com', 'https://www.google.com'], (path,diretiva)
    assert csp.get('connect-src')==['https://*.google-analytics.com','https://*.analytics.google.com','https://www.googletagmanager.com','https://www.googleadservices.com','https://googleads.g.doubleclick.net','https://pagead2.googlesyndication.com','https://www.google.com','https://www.google.com.br','https://ad.doubleclick.net'],path
    assert resposta.headers['X-Content-Type-Options']=='nosniff'
    assert 'noindex' not in resposta.headers.get('X-Robots-Tag','').lower()
    return resposta

for path in ['/', '/contato/', '/robots.txt', '/sitemap.xml','/estatico/css/site.css','/estatico/img/icone-96.png']:
    pedir(path); pedir(path,method='HEAD')
for path in ['/nao-existe', '/.git/config', '/.env', '/backup.sql', '/404.html',
             '/dados/clinica.py', '/docs/interno.html', '/interno.js', '/site.css.map',
             '/manifesto-site.json', '/arquivo.zip', '/%2eenv', '/README.md', '/package-lock.json']:
    assert b'ARQUIVO-INTERNO-DE-TESTE' not in pedir(path,404).read(),path
    pedir(path,404,method='HEAD')
for method in ['POST','PUT','DELETE','OPTIONS']:
    pedir('/',405,method=method)
assert pedir('/contato',301).headers['Location']=='/contato/'
assert pedir('/index.html',301).headers['Location']=='https://clinicasemdormacae.com.br/'
assert pedir('/contato/index.html',301).headers['Location']=='https://clinicasemdormacae.com.br/contato/'
assert pedir('/favicon.ico',301).headers['Location']=='/estatico/img/icone-96.png'
for host in ['www.clinicasemdormacae.com.br','clinicacdm.com.br','www.clinicacdm.com.br']:
    assert pedir('/contato/?origem=teste',301,host=host).headers['Location']=='https://clinicasemdormacae.com.br/contato/?origem=teste'
root=ET.fromstring(pedir('/sitemap.xml').read())
for loc in root.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc'):
    pedir(loc.text.removeprefix('https://clinicasemdormacae.com.br'))
print('Nginx: páginas, headers, redirects, favicon, sitemap, erros e métodos OK')
