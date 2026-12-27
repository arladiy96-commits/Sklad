import uiautomator2 as u, time,subprocess
d=u.connect()
import os
pkg=os.environ['SKLAD_PACKAGE']
def shell(*args):subprocess.run(['adb','shell',*args],check=True)
def launch():
 shell('am','start','-W','-n',pkg+'/kz.sklad.picking.MainActivity')
 time.sleep(8)
def tap(t):
 x=d(textContains=t)
 if not x.wait(8):
  x=d(descriptionContains=t)
 if not x.wait(1):
  d.swipe_ext('up',scale=.52)
  x=d(textContains=t)
 x.click(timeout=3)
def enter(value,index):
 x=d(className='android.widget.EditText',instance=index)
 x.click(timeout=4)
 shell('input','text',str(value))
try:
 launch()
 print(d.app_current())
 d(textContains='Got it').click_exists(timeout=6)
 time.sleep(2)
 tap('Новая накладная')
 enter('Bulaevo',0);tap('К товарам')
 for code,kg in [(1955,500),(1950,100),(1952,60),(1957,25),(3422,10),(1955,25)]:
  enter(code,0);enter(kg,1);shell('input','keyevent','66')
  time.sleep(2)
  if d(className='android.widget.EditText',instance=1).get_text()==str(kg):tap('＋')
  print('ADDED',code,kg)
 tap('Сформировать')
 time.sleep(2)
 assert '720кг' in ''.join(d.dump_hierarchy().split())
 d.app_stop(pkg)
 launch()
 tap('Bulaevo')
 tap('Печать накладной')
 time.sleep(8)
 print('PRINT',d.app_current())
 assert 'print' in d.app_current()['package']
 print('SMOKE OK')
finally:
 import xml.etree.ElementTree as ET
 tree=ET.fromstring(d.dump_hierarchy())
 print([(x.get('text'),x.get('content-desc'),x.get('bounds')) for x in tree.iter() if x.get('text') or x.get('content-desc')][-40:])
 shell('logcat','-d','-s','AndroidRuntime:E','chromium:E')
