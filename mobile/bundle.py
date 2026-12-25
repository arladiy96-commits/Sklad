import base64
from pathlib import Path
import re
root=Path(__file__).resolve().parent
web=root/'web'
shared=root.parent/'desktop'/'src'
core=(shared/'core.js').read_text()
css=(shared/'style.css').read_text()
printing=css[css.index('@page{size:A4 portrait'):css.index('.idle{')].rstrip()
dest=root/'build'/'assets'
dest.mkdir(parents=True,exist_ok=True)
app=(web/'app.js').read_text()
# Local scripts only. Nothing is fetched on first launch.
page=(web/'index.html').read_text().replace('/* MOBILE */',(web/'style.css').read_text()).replace('/* PRINT */','@media print{'+printing)
page=page.replace('GRAIN',base64.b64encode((shared/'grain.svg').read_bytes()).decode()).replace('/* SCRIPT */',"(function(){\n"+re.sub('^export ','',core,flags=re.M)+'\n'+app+'\n})();')
(dest/'index.html').write_text(page)
