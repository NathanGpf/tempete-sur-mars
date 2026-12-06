"""Fabrique une version en un seul fichier HTML (polices et scripts intégrés).

Utile pour déposer le jeu dans Moodle comme fichier, ou pour le publier comme artefact Claude.
Le site GitHub Pages, lui, n'en a pas besoin.

Usage : python3 outils/fichier-unique.py      ->  rendu/tempete-sur-mars.html
"""
import base64, os, re

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
lire = lambda p: open(os.path.join(RACINE, p), encoding='utf-8').read()

def police(m):
    donnees = base64.b64encode(open(os.path.join(RACINE, 'fonts', m.group(1)), 'rb').read()).decode()
    return "url(data:font/woff;base64,%s)" % donnees

css = re.sub(r"url\('\.\./fonts/([^']+)'\)", police, lire('css/polices.css')) + '\n' + lire('css/style.css')
js = '\n'.join(lire('js/' + f) for f in ['core.js', 'puzzles.js', 'espace3d.js', 'scene.js', 'ui.js'])
# images du dossier img/ citées dans les scripts (ex. le paysage martien) : intégrées en data URI
def image(m):
    chemin = os.path.join(RACINE, 'img', m.group(1))
    if not os.path.exists(chemin): return m.group(0)
    ext = m.group(1).rsplit('.', 1)[1].lower()
    mime = {'webp': 'image/webp', 'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg'}[ext]
    return "'data:%s;base64,%s'" % (mime, base64.b64encode(open(chemin, 'rb').read()).decode())
js = re.sub(r"'img/([\w.-]+\.(?:webp|png|jpe?g))'", image, js)
assert '</script' not in js
page = lire('index.html')
page = re.sub(r'<link rel="stylesheet"[^>]*>\n?', '', page)
page = re.sub(r'<script src="[^"]+"></script>\n?', '', page)
page = page.replace('</head>', '<style>\n' + css + '\n</style>\n</head>')
page = page.replace('</body>', '<script>\n' + js + '\n</script>\n</body>')
os.makedirs(os.path.join(RACINE, 'rendu'), exist_ok=True)
sortie = os.path.join(RACINE, 'rendu', 'tempete-sur-mars.html')
open(sortie, 'w', encoding='utf-8').write(page)
print('Écrit :', sortie, '(%d Kio)' % (len(page.encode()) // 1024))
