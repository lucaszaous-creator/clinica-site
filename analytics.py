"""Tag do site institucional; o portal de assinaturas tem build separado."""
import base64
import hashlib

ID = "G-J1MTJLNVRS"
ADS_ID = "AW-18453315168"
WHATSAPP = "AW-18453315168/I92jCKvcwIIdEOD8nN9E"
TELEFONE = "AW-18453315168/DjQDCMjkwIIdEOD8nN9E"
URL = f"https://www.googletagmanager.com/gtag/js?id={ID}"
INICIALIZACAO = f"""
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('set', 'allow_ad_personalization_signals', false);
  gtag('js', new Date());

  gtag('config', '{ID}');
  gtag('config', '{ADS_ID}', {{'send_page_view': false}});

  document.addEventListener('click', function(event) {{
    var link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    var href = link.getAttribute('href');
    var whatsapp = href.startsWith('https://wa.me/');
    var telefone = href.startsWith('tel:');
    if (!whatsapp && !telefone) return;

    // Só o ID da ação é passado explicitamente; sem número ou texto da mensagem.
    var destino = whatsapp ? '{WHATSAPP}' : '{TELEFONE}';
    if (whatsapp && !link.target) {{
      event.preventDefault();
      var abriu = false;
      var continuar = function() {{
        if (abriu) return;
        abriu = true;
        window.location.href = link.href;
      }};
      setTimeout(continuar, 800);
      gtag('event', 'conversion', {{'send_to': destino, 'event_callback': continuar,
                                   'event_timeout': 800}});
    }} else {{
      // O discador precisa continuar sob o gesto direto do usuário.
      gtag('event', 'conversion', {{'send_to': destino}});
    }}
  }});
"""
HASH_CSP = "sha256-" + base64.b64encode(hashlib.sha256(INICIALIZACAO.encode()).digest()).decode()
HTML = f'<!-- Google tag (gtag.js) -->\n<script async src="{URL}"></script>\n<script>{INICIALIZACAO}</script>'


def script_permitido(script):
    atributos = {k: v for k, v in script.items() if k != "_conteudo"}
    return (atributos == {"async": None, "src": URL} and not script.get("_conteudo")) or (
        not atributos and script.get("_conteudo") == INICIALIZACAO)
