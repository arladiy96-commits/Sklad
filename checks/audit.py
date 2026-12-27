from playwright.sync_api import sync_playwright
from pathlib import Path
import fitz, csv, io, re, json, collections
root=Path(__file__).resolve().parents[1]
out=Path('/tmp/verification')
out.mkdir(exist_ok=True)
script=(root/'checks/scenario.js').read_text()
steps={201:6,202:8,203:12,1955:25,1950:25,1952:10,1957:5,3422:5}
def norm(s):return re.sub(r'\s+','',s)
def sums(rows):
 return (sum(rows.values()),sum(w//steps[c] for c,w in rows.items() if c<1000),sum(w//steps[c] for c,w in rows.items() if c>=1000))
def compare(rows,ref):
 assert len(rows)==len(ref)
 for code,kg,qty in rows:
  code=int(code)
  assert norm(kg).split('кг')[0]==str(ref[code]),(kg,code)
  assert norm(qty)==str(ref[code]//steps[code])+('пал.' if code<1000 else 'меш.'),(code,qty)
def verifyPdf(file,ref,name):
 pdf=fitz.open(file);t=norm(''.join(pg.get_text() for pg in pdf))
 kg,pal,sacks=sums(ref)
 assert len(pdf)==1 and norm(name) in t and 'Листсборки' in t and f'Итого·{kg}кг{pal}пал.{sacks}меш.' in t,(file,t)
 for c,w in ref.items():
  s=f'{w}кгвсего{w//steps[c]}'+('пал.' if c<1000 else 'меш.')
  assert s in t,(file,s,t)
 pdf.close()
def daily():
 data=p.evaluate('audit.report()')
 ref=collections.Counter()
 for _,row in expected:ref.update(row)
 kg,pal,sacks=sums(ref)
 assert f'{kg}кгПалет{pal}Мешков{sacks}' in norm(data['card']),data
 compare(data['lines'],ref)
 if ref:
  lines=list(csv.reader(io.StringIO(data['csv'].lstrip('\ufeff')),delimiter=';'))
  assert len(lines)==len(ref)+4
  compare([(int(r[0][1:]),r[2],r[3]+r[4]) for r in lines[1:-3]],ref)
  assert [int(lines[-3][2]),int(lines[-2][3]),int(lines[-1][3])]==[kg,pal,sacks]
 else:assert not data['csv']
 p.evaluate("audit.tab('home')")
 return kg,pal,sacks
def reload():
 p.reload();p.wait_for_selector('nav');p.evaluate(script)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':390,'height':820},is_mobile=True,has_touch=True,timezone_id='Asia/Almaty')
 p.set_default_timeout(4000)
 errors=[];expected=[];answer=True
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('dialog',lambda d:d.accept() if answer else d.dismiss())
 p.add_init_script("""window.printCount=0;window.Device={load:()=>localStorage.getItem('db'),save:s=>{if(window.failSave)return false;localStorage.setItem('db',s);return true},print:()=>window.printCount++,csv:s=>window.reportCsv=s}""")
 p.goto((root/'mobile/build/assets/index.html').as_uri())
 p.evaluate(script);p.evaluate('audit.setup()')
 count=0
 for n in range(36):
  name=['Булаево','Булаево','Город','ТОО «Покупатель»','Тайынша','Склад № 2'][n%6]
  ref={c:step*(1+(n*11+j*7)%39) for j,(c,step) in enumerate(steps.items())}
  p.evaluate("arg=>{window.before=arg.before;audit.create(arg)}",dict(before=sum(sum(r.values()) for _,r in expected),name=name,values=list(ref.items())))
  if n%6==0:reload()
  count=p.evaluate('printCount')
  data=p.evaluate('audit.finish()')
  p.wait_for_function('n=>printCount>n',arg=count)
  ref[201]+=6;ref[202]+=8;ref[1955]+=25
  compare(data['rows'],ref);compare(data['sheet'],ref)
  assert {int(x['code'][1:]):x['kg'] for x in data['doc']['items']}==ref
  assert not data['doc']['draft'] and data['doc']['direction']==name
  file=out/f'{n+1}.pdf'
  p.pdf(path=str(file),prefer_css_page_size=True);verifyPdf(file,ref,name)
  p.evaluate("audit.click('leave')")
  expected.append((name,ref))
  totals=daily()
  if n%6==5:print('verified',n+1,totals,flush=True)
 assert not errors,errors
 reload();assert daily()==totals
 (out/'report.json').write_text(json.dumps(expected,ensure_ascii=False))
 for n in reversed(range(36)):
  name,ref=expected[-1]
  p.evaluate("()=>{audit.tab('history');audit.click('open');audit.click('print')}")
  p.wait_for_timeout(65)
  file=out/f'history-{n+1}.pdf';p.pdf(path=str(file),prefer_css_page_size=True);verifyPdf(file,ref,name)
  answer=False;p.evaluate("audit.click('delete')");assert p.evaluate("audit.db().invoices.length")==n+1
  answer=True;p.evaluate("audit.click('delete')");expected.pop()
  assert p.evaluate("audit.db().invoices.length")==n
  daily()
 reload();assert daily()==(0,0,0)
 assert not errors,errors
 print('PASS',totals)
 for n in range(36):
  p.evaluate("arg=>{window.before=0;audit.create(arg);audit.click('open')}",dict(name='Черновик '+str(n),values=list(steps.items())))
  saved=p.evaluate('Device.load()')
  p.evaluate('()=>{window.failSave=true;audit.add(201,6)}')
  assert p.evaluate('Device.load()')==saved
  assert 'Запись не удалась' in p.locator('body').inner_text()
  p.evaluate("audit.click('delete')")
  assert p.evaluate('Device.load()')==saved
  reload();p.evaluate("audit.click('open')")
  answer=False;p.evaluate("audit.click('delete')")
  assert p.evaluate('Device.load()')==saved
  answer=True;p.evaluate("audit.click('delete')")
  assert not p.evaluate('audit.db().invoices')
 reload();assert daily()==(0,0,0)
 assert not errors,errors
 print('PASS 36 draft delete, cancel, failed write and recovery')
 p.clock.set_fixed_time('2026-12-27T23:59:55+05:00')
 p.evaluate('refreshDay()')
 for n in range(2):
  p.evaluate("arg=>{audit.click('new');audit.field('#direction',arg);audit.enter('#direction')}",'Булаево')
  for c,w in steps.items():p.evaluate('v=>audit.add(...v)',[c,w])
  if not n:p.evaluate("()=>{audit.click('finish');audit.click('leave')}")
 p.evaluate("()=>{audit.field('#code','201');audit.field('#kg','60')}")
 p.clock.set_fixed_time('2026-12-28T00:00:05+05:00')
 p.evaluate('refreshDay()')
 assert p.locator('#code').input_value()=='201' and p.locator('#kg').input_value()=='60'
 p.evaluate("()=>{audit.enter('#kg');audit.click('finish');audit.click('leave')}")
 ref=steps.copy();ref[201]+=60
 expected.append(('Булаево',ref))
 assert daily()==sums(ref)
 p.evaluate("audit.tab('history')")
 assert p.locator('main h2').count()==2
 p.evaluate("()=>{audit.click('open',1)}")
 assert not p.locator('[data-act=reopen]').count()
 p.evaluate("()=>{audit.click('delete')}")
 assert daily()==sums(ref)
 p.evaluate("()=>{audit.click('new');audit.field('#direction','Тайынша')}")
 p.clock.set_fixed_time('2026-12-29T00:00:05+05:00')
 p.evaluate('refreshDay()')
 assert p.locator('#direction').input_value()=='Тайынша'
 assert not errors,errors
 print('PASS midnight, previous day deletion, direction and pending weight')
