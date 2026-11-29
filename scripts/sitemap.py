import glob,os,datetime
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
B='https://santandreudepalomar.com'; today=datetime.date.today().isoformat()
files=sorted(f for f in glob.glob('*.html') if f not in('index.html','404.html','googleea72a49000e008fc.html'))
def u(l,p): return B+('/' if l=='ca' else '/%s/'%l)+p
def alts(p): return ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>'%(l,u(l,p)) for l in ('ca','es','en'))+'<xhtml:link rel="alternate" hreflang="x-default" href="%s"/>'%u('ca',p)
L=['<?xml version="1.0" encoding="UTF-8"?>','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">']
img='<image:image><image:loc>%s/images/fons-portada.jpg</image:loc></image:image><image:image><image:loc>%s/images/escut-sant-andreu.jpg</image:loc></image:image>'%(B,B)
for l in ('ca','es','en'):
    L.append('<url><loc>%s</loc><lastmod>%s</lastmod>%s%s</url>'%(u(l,''),today,alts(''),img if l=='ca' else ''))
for p in files:
    for l in ('ca','es','en'):
        if l!='ca' and not os.path.exists('%s/%s'%(l,p)): continue
        L.append('<url><loc>%s</loc><lastmod>%s</lastmod>%s</url>'%(u(l,p),today,alts(p)))
L.append('</urlset>')
open('sitemap.xml','w',encoding='utf-8').write('\n'.join(L)+'\n'); print(len(L)-3,'urls')
