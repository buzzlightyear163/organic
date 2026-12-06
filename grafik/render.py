import sys, pathlib
from playwright.sync_api import sync_playwright
from PIL import Image
out=pathlib.Path('/home/claude/organic/grafik/v7'); out.mkdir(parents=True,exist_ok=True)
variants=sys.argv[1:] or ['a','b','c']
SIZES={'pfp':(500,500),'banner':(1500,500),'launch':(1600,900),'og':(1200,630)}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
    for v in variants:
        for art,(w,h) in SIZES.items():
            pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2)
            errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
            pg.goto(f'file:///home/claude/grafikkit/organic7.html?art={art}&v={v}');pg.wait_for_selector('body[data-ready]');pg.wait_for_timeout(300)
            f=out/f'{v}-{art}.png';pg.locator('#art').screenshot(path=str(f))
            if errs:print(v,art,errs)
            pg.close()
        pg=b.new_page(viewport={'width':1360,'height':900},device_scale_factor=1)
        pg.goto(f'file:///home/claude/grafikkit/organic7-profile.html?v={v}&banner=file://{out}/{v}-banner.png&pfp=file://{out}/{v}-pfp.png');pg.wait_for_timeout(600)
        pg.screenshot(path=str(out/f'{v}-profile.png'),full_page=True);pg.close()
    b.close()
ims=[Image.open(out/f'{v}-profile.png') for v in variants]
W=max(i.width for i in ims);H=sum(i.height for i in ims)
sheet=Image.new('RGB',(W,H),'#0e0f11');y=0
for i in ims: sheet.paste(i,(0,y));y+=i.height
sheet.save(out/'sheet.png');print('ok',sheet.size)
