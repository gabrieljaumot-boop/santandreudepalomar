"""Genera /es/<pàgina>.html i /en/<pàgina>.html a partir de les pàgines catalanes
(fent servir els atributs data-es / data-en que ja hi ha al contingut) i afegeix
hreflang a les tres versions. Es pot tornar a executar sempre que canviï una pàgina."""
import glob, json, os, re, html, copy
from bs4 import BeautifulSoup
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BASE = 'https://santandreudepalomar.com'
os.chdir(ROOT)
SKIP = {'index.html', '404.html', 'googleea72a49000e008fc.html'}
PAGES = sorted(f for f in glob.glob('*.html') if f not in SKIP)
PSET = set(PAGES)
BARRIS = {'la-sagrera': 'La Sagrera', 'navas': 'Navas', 'el-bon-pastor': 'El Bon Pastor', 'baro-de-viver': 'Baró de Viver',
          'congres-i-els-indians': 'Congrés i els Indians', 'trinitat-vella': 'La Trinitat Vella'}
TXT = {
  'es': {'locale': 'es_ES', 'site': 'Guía de Sant Andreu de Palomar', 'suffix': 'Sant Andreu de Palomar, Barcelona',
         'hub': 'guía del barrio', 'home': 'Inicio', 'skip': 'Saltar al contenido', 'ogalt': 'Sant Andreu de Palomar — la guía del pueblo dentro de Barcelona'},
  'en': {'locale': 'en_GB', 'site': 'Sant Andreu de Palomar Guide', 'suffix': 'Sant Andreu de Palomar, Barcelona',
         'hub': 'neighbourhood guide', 'home': 'Home', 'skip': 'Skip to content', 'ogalt': 'Sant Andreu de Palomar — the village inside Barcelona'},
}
DATA = ('data-ca', 'data-es', 'data-en')

def url(lang, page):
    if page in ('', 'index.html'):
        return BASE + ('/' if lang == 'ca' else '/%s/' % lang)
    return BASE + ('/' if lang == 'ca' else '/%s/' % lang) + page

def alternates(page):
    out = ['<link rel="alternate" hreflang="%s" href="%s">' % (l, url(l, page)) for l in ('ca', 'es', 'en')]
    out.append('<link rel="alternate" hreflang="x-default" href="%s">' % url('ca', page))
    return '\n'.join(out)

def clip(t, n=155):
    t = re.sub(r'\s+', ' ', t).strip()
    if len(t) <= n: return t
    cut = t[:n].rsplit(' ', 1)[0].rstrip(',;:—-')
    return cut + '…'

def local_href(h, lang):
    if not h.startswith('/') or h.startswith('//'): return h
    path, sep, frag = h.partition('#')
    if path == '/' and frag: return h            # /#assistent → la portada SPA
    if path == '/': return '/%s/' % lang
    p = path.lstrip('/')
    if p in PSET: return '/%s/%s' % (lang, p) + (sep + frag if sep else '')
    return h

def build(page, lang):
    src = open(page, encoding='utf-8').read()
    soup = BeautifulSoup(src, 'html.parser')
    T = TXT[lang]
    # 1) Contingut traduït
    for el in soup.find_all(attrs={'data-' + lang: True}):
        if el.parent is None: continue
        val = el.get('data-' + lang)
        el.clear()
        frag = BeautifulSoup(val, 'html.parser')
        for c in list(frag.contents): el.append(c)
    for el in soup.find_all(True):
        for a in DATA:
            if a in el.attrs: del el.attrs[a]
    soup.html['lang'] = lang
    soup.html['data-sg-fixed'] = ''
    main = soup.find('main')
    # 2) Títol i descripció
    h1 = main.find('h1').get_text(' ', strip=True)
    stem = page[:-5]
    barri = next((n for k, n in BARRIS.items() if stem == k or stem.startswith(k + '-')), None)
    if stem in BARRIS:
        title = '%s — %s | %s' % (h1, T['hub'], T['suffix'])
    elif barri:
        title = '%s — %s, Barcelona' % (h1, barri)
    else:
        title = '%s — %s' % (h1, T['suffix'])
    intro = main.find(class_='seccio-intro') or main.find('p')
    desc = intro.get_text(' ', strip=True) if intro else title
    if len(desc) < 110:   # intro massa curta: hi afegim el primer paràgraf
        for p in main.find_all('p'):
            t = p.get_text(' ', strip=True)
            if p is intro or len(t) < 60 or t in desc: continue
            desc = (desc.rstrip('.') + '. ' + t) if desc else t
            break
    desc = clip(desc)
    soup.title.string = title
    def setmeta(attr, key, val):
        m = soup.find('meta', attrs={attr: key})
        if m: m['content'] = val
    setmeta('name', 'description', desc)
    setmeta('property', 'og:title', title); setmeta('name', 'twitter:title', title)
    setmeta('property', 'og:description', desc); setmeta('name', 'twitter:description', desc)
    setmeta('property', 'og:url', url(lang, page)); setmeta('property', 'og:locale', T['locale'])
    setmeta('property', 'og:site_name', T['site']); setmeta('property', 'og:image:alt', T['ogalt'])
    can = soup.find('link', rel='canonical'); can['href'] = url(lang, page)
    for l in soup.find_all('link', rel='alternate'): l.decompose()
    can.insert_after(BeautifulSoup('\n' + alternates(page), 'html.parser'))
    # 3) Dades estructurades
    for sc in soup.find_all('script', type='application/ld+json'):
        try: d = json.loads(sc.string)
        except Exception: continue
        def walk(x):
            if isinstance(x, dict):
                if x.get('url') == url('ca', page) and x.get('@type') in ('WebPage', 'Article', 'CollectionPage', 'FAQPage', 'AboutPage', 'ItemPage'):
                    x['url'] = url(lang, page); x['name'] = title; x['description'] = desc
                if 'inLanguage' in x: x['inLanguage'] = lang
                if x.get('@type') == 'ListItem':
                    if x.get('name') == 'Inici': x['name'] = T['home']
                    it = x.get('item')
                    if isinstance(it, str) and it.startswith(BASE):
                        p = it[len(BASE):].lstrip('/')
                        if p == '' or p in PSET: x['item'] = url(lang, p)
                for v in x.values(): walk(v)
            elif isinstance(x, list):
                for v in x: walk(v)
        walk(d)
        sc.string = '\n' + json.dumps(d, ensure_ascii=False, indent=1) + '\n'
    # 4) Enllaços interns cap a la mateixa llengua
    for a in soup.find_all('a', href=True):
        if a.get('hreflang'): continue
        a['href'] = local_href(a['href'], lang)
    sk = soup.find('a', class_='skip-link')
    if sk: sk.string = T['skip']
    # Peu: enllaços d'idioma cap a aquesta mateixa pàgina
    for a in soup.find_all('a', hreflang=True):
        if a['hreflang'] in ('ca', 'es', 'en'):
            a['href'] = url(a['hreflang'], page).replace(BASE, '')
    for b in soup.select('.sg-lang button'):
        b['aria-pressed'] = 'true' if b.get('data-lang') == lang else 'false'
    out = str(soup)
    if not out.lstrip().lower().startswith('<!doctype'): out = '<!DOCTYPE html>\n' + out
    os.makedirs(lang, exist_ok=True)
    open(os.path.join(lang, page), 'w', encoding='utf-8').write(out)

def add_hreflang_ca(page):
    s = open(page, encoding='utf-8').read()
    s = re.sub(r'\n<link rel="alternate" hreflang="[^"]*" href="[^"]*">', '', s)
    s = re.sub(r'(<link rel="canonical" href="[^"]*">)', lambda m: m.group(1) + '\n' + alternates(page), s, count=1)
    # Peu: idiomes cap a les versions d'aquesta pàgina
    s = s.replace('<a href="/es/" hreflang="es">Español</a>', '<a href="/es/%s" hreflang="es">Español</a>' % page)
    s = s.replace('<a href="/en/" hreflang="en">English</a>', '<a href="/en/%s" hreflang="en">English</a>' % page)
    open(page, 'w', encoding='utf-8').write(s)

if __name__ == '__main__':
    for p in PAGES:
        add_hreflang_ca(p)
        for l in ('es', 'en'): build(p, l)
    print('built', len(PAGES) * 2, 'pages')
