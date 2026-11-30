import math
INK='#2B2118';BLUE='#3A78B5';DBLUE='#2C5E91';TREAD='#2a2622';STEEL='#A9ADA8';GOLD='#E3B83A';RUST='#C4521E';FLOOR='#EFE8DA';CARD='#FBF8F1';MUTE='#5E5446';BARE='#8C8F8A'
P=lambda pts:' '.join(f'{x:.1f},{y:.1f}' for x,y in pts)
def tread(x,y,w,h,broken=False):
    s=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{TREAD}" stroke="{INK}" stroke-width="2"/>'
    for k in range(int(h//11)): s+=f'<line x1="{x+3}" y1="{y+8+k*11}" x2="{x+w-3}" y2="{y+8+k*11}" stroke="#55504a" stroke-width="2"/>'
    return s
def spark(cx,cy,r=9):
    pts=[]
    for i in range(14):
        rr=r if i%2==0 else r*.42; a=math.pi*i/7; pts.append((cx+rr*math.cos(a),cy+rr*math.sin(a)))
    return f'<polygon points="{P(pts)}" fill="{GOLD}" stroke="{RUST}" stroke-width="1.5"/>'
def smoke(cx,cy):
    return ''.join(f'<circle cx="{cx+dx}" cy="{cy+dy}" r="{r}" fill="#3b352f" opacity="{o}"/>' for dx,dy,r,o in ((0,0,10,.55),(9,-12,13,.4),(-4,-26,16,.28),(10,-42,19,.18)))
def text(x,y,t,size=15,w=600,fill=INK,anchor='middle',font='IBM Plex Sans,Arial,sans-serif'): return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-family="{font}" font-size="{size}" font-weight="{w}" fill="{fill}">{t}</text>'
def robot(cx,cy,lvl):
    w=h=120; x=cx-w/2; y=cy-h/2; s=f'<ellipse cx="{cx+5}" cy="{cy+8}" rx="80" ry="68" fill="{INK}" opacity=".12"/>'
    # treads
    s+=tread(x-17,y-5,17,h+10)
    if lvl<3: s+=tread(x+w,y-5,17,h+10)
    else:
        s+=tread(x+w,y-5,17,58)+f'<g transform="rotate(24 {x+w+34} {y+110})">'+tread(x+w+22,y+78,17,52)+'</g>'
    body=[(x,y),(x+w,y),(x+w,y+h),(x,y+h)]
    if lvl>=2: body=[(x,y),(x+w-26,y),(x+w-8,y+14),(x+w,y+34),(x+w,y+h),(x+22,y+h),(x+8,y+h-10),(x,y+h-28)]
    col=BLUE if lvl<4 else '#4b4a47'
    s+=f'<polygon points="{P(body)}" fill="{col}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
    s+=f'<rect x="{x+14}" y="{y+14}" width="{w-28}" height="{h-28}" rx="4" fill="{DBLUE if lvl<4 else "#353431"}" stroke="{INK}" stroke-width="2"/>'
    # weapon: a simple front blade
    if lvl<4: s+=f'<rect x="{cx-38}" y="{y-20}" width="76" height="14" rx="3" fill="{STEEL}" stroke="{INK}" stroke-width="2.5"/>'
    else: s+=f'<g transform="rotate(-28 {cx-70} {y-30})"><rect x="{cx-110}" y="{y-36}" width="76" height="14" rx="3" fill="{STEEL}" stroke="{INK}" stroke-width="2.5"/></g>'
    if lvl>=1:  # scuffs: scratches and bare metal patches
        for (a,b,c,d) in ((x+20,y+26,x+52,y+40),(x+60,y+84,x+98,y+72),(x+26,y+70,x+44,y+96)): s+=f'<line x1="{a}" y1="{b}" x2="{c}" y2="{d}" stroke="{FLOOR}" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>'
        s+=f'<polygon points="{P([(x+2,y+40),(x+12,y+36),(x+13,y+58),(x+2,y+62)])}" fill="{BARE}"/><polygon points="{P([(x+70,y+2),(x+92,y+2),(x+88,y+12),(x+74,y+11)])}" fill="{BARE}"/>'
    if lvl>=2:  # dents, open seam, spark
        s+=f'<polyline points="{P([(x+w-30,y+2),(x+w-40,y+22),(x+w-28,y+40),(x+w-44,y+60)])}" fill="none" stroke="{INK}" stroke-width="2.5"/>'
        s+=f'<path d="M{x+16} {y+h-40} q14 -12 30 0" fill="none" stroke="{INK}" stroke-width="2"/><path d="M{x+50} {y+30} q12 10 26 -2" fill="none" stroke="{INK}" stroke-width="2"/>'
        s+=spark(x+w-6,y+20,10)
    if lvl>=3:  # panel torn off: internals
        s+=f'<polygon points="{P([(x+40,y+34),(x+w-20,y+30),(x+w-16,y+h-34),(x+52,y+h-22),(x+34,y+h-50)])}" fill="#1d1a18" stroke="{INK}" stroke-width="2.5" stroke-linejoin="round"/>'
        for (gx,gy,r,c) in ((cx-4,cy-8,15,GOLD),(cx+22,cy+16,10,STEEL)):
            pts=[]
            for i in range(16):
                rr=r if i%2==0 else r*.72; a=math.pi*i/8; pts.append((gx+rr*math.cos(a),gy+rr*math.sin(a)))
            s+=f'<polygon points="{P(pts)}" fill="{c}" stroke="{INK}" stroke-width="1.5"/><circle cx="{gx}" cy="{gy}" r="{r*.25:.1f}" fill="#1d1a18"/>'
        s+=f'<path d="M{cx-26} {cy+26} q10 -18 22 -4 t20 2" fill="none" stroke="{RUST}" stroke-width="3" stroke-linecap="round"/>'
        s+=f'<g transform="rotate(18 {x-40} {y+h+10})"><polygon points="{P([(x-70,y+h-6),(x-20,y+h-10),(x-14,y+h+30),(x-62,y+h+34)])}" fill="{BLUE}" stroke="{INK}" stroke-width="2.5"/></g>'
        s+=smoke(cx+30,cy-30)
    if lvl>=4:
        s+=smoke(cx-30,cy+10)+smoke(cx+10,cy-10)
        for (fx,fy) in ((cx-10,cy+6),(cx+26,cy-18)): s+=f'<path d="M{fx} {fy} q-12 -16 0 -32 q4 12 10 6 q8 14 -2 26z" fill="#F08A2B" stroke="{RUST}" stroke-width="1.5"/>'
    return s
S=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1010" width="1600" height="1010"><rect width="1600" height="1010" fill="{FLOOR}"/>'
S+=text(40,58,'1 · DAMAGE YOU CAN READ AT A GLANCE: FOUR LEVELS',30,800,INK,'start','Big Shoulders Display,Impact,sans-serif')
S+=text(40,86,'The same robot as it takes hits. Each of its three zones (drive, weapon, body) would step through these looks on its own.',16,400,MUTE,'start')
L=[('NEW','Clean paint.'),('SCUFFED','Scratches, paint off the edges.'),('DENTED','Corners crumple, seams open, sparks.'),('TORN OPEN','Panel off, insides showing, a track off.'),('WRECK','Counted out: dark, burning, weapon gone.')]
for i,(n,d) in enumerate(L):
    cx=170+i*315
    S+=f'<rect x="{cx-140}" y="110" width="280" height="330" rx="10" fill="{CARD}" stroke="{INK}" stroke-width="2"/>'+robot(cx,250,i)
    S+=text(cx,378,f'LEVEL {i} · {n}' if i<4 else n,20,800,RUST if i>=3 else INK,'middle','Big Shoulders Display,Impact,sans-serif')+text(cx,404,d,13,400,MUTE)
    if i<4: S+=f'<path d="M{cx+146} 250 h18 m-7 -7 l7 7 -7 7" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
S+=text(40,500,'2 · DIFFERENT BODY SHAPES',30,800,INK,'start','Big Shoulders Display,Impact,sans-serif')
S+=text(40,528,'Today most robots are the same blue square. The shape would be real in the fight: it changes what gets hit, how the robot turns and what it can trap.',16,400,MUTE,'start')
def shape(cx,cy,kind):
    s=f'<ellipse cx="{cx+4}" cy="{cy+7}" rx="72" ry="58" fill="{INK}" opacity=".12"/>'
    def body(pts): return f'<polygon points="{P(pts)}" fill="{BLUE}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
    if kind=='square': s+=tread(cx-62,cy-50,14,100)+tread(cx+48,cy-50,14,100)+body([(cx-48,cy-46),(cx+48,cy-46),(cx+48,cy+46),(cx-48,cy+46)])
    if kind=='wide': s+=tread(cx-86,cy-34,14,68)+tread(cx+72,cy-34,14,68)+body([(cx-72,cy-30),(cx+72,cy-30),(cx+72,cy+30),(cx-72,cy+30)])
    if kind=='narrow': s+=tread(cx-40,cy-66,12,132)+tread(cx+28,cy-66,12,132)+body([(cx-28,cy-62),(cx+28,cy-62),(cx+28,cy+62),(cx-28,cy+62)])
    if kind=='L': s+=tread(cx-64,cy-54,14,108)+tread(cx+50,cy+4,14,50)+body([(cx-50,cy-50),(cx-6,cy-50),(cx-6,cy+6),(cx+50,cy+6),(cx+50,cy+50),(cx-50,cy+50)])
    if kind=='wedge': s+=tread(cx-64,cy-6,14,58)+tread(cx+50,cy-6,14,58)+body([(cx,cy-60),(cx+50,cy+10),(cx+50,cy+50),(cx-50,cy+50),(cx-50,cy+10)])
    if kind=='T': s+=tread(cx-80,cy-52,14,40)+tread(cx+66,cy-52,14,40)+tread(cx-34,cy-4,12,58)+tread(cx+22,cy-4,12,58)+body([(cx-66,cy-50),(cx+66,cy-50),(cx+66,cy-14),(cx+22,cy-14),(cx+22,cy+54),(cx-22,cy+54),(cx-22,cy-14),(cx-66,cy-14)])
    if kind=='U': s+=tread(cx-66,cy-50,14,100)+tread(cx+52,cy-50,14,100)+body([(cx-52,cy-54),(cx-18,cy-54),(cx-18,cy+4),(cx+18,cy+4),(cx+18,cy-54),(cx+52,cy-54),(cx+52,cy+48),(cx-52,cy+48)])
    if kind=='round': s+=f'<circle cx="{cx}" cy="{cy}" r="56" fill="{BLUE}" stroke="{INK}" stroke-width="3"/><circle cx="{cx}" cy="{cy}" r="38" fill="{DBLUE}" stroke="{INK}" stroke-width="2"/>'
    s+=f'<path d="M{cx} {cy-78} v-14 m-6 6 l6 -6 6 6" fill="none" stroke="{MUTE}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
    return s
SH=[('square','SQUARE','Today. No strong or weak side.','e.g. Thumper, Popcorn'),('wide','WIDE','Hard to turn over, easy to hit.','e.g. Bricklayer, Forklift'),('narrow','NARROW','Fast, small target, spins round on a side hit.','e.g. Hornet, Railgun'),('L','L-SHAPE','Hooks a robot in its corner.','e.g. Snapjaw, Pincher'),
    ('wedge','WEDGE','Gets under others, weak at the back.','e.g. Trebuchet, Vertigo'),('T','T-SHAPE','Wide weapon bar, thin tail to bite.','e.g. Buzzkill, Scythe'),('U','FORK','Catches a robot between two prongs.','e.g. Whaler, Angler'),('round','ROUND','Hits glance off, nothing to grab.','e.g. Gyro, Orbiter')]
for i,(k,n,d,e) in enumerate(SH):
    cx=120+i*194
    S+=f'<rect x="{cx-90}" y="552" width="180" height="290" rx="10" fill="{CARD}" stroke="{INK}" stroke-width="2"/>'+shape(cx,668,k)
    S+=text(cx,768,n,20,800,INK,'middle','Big Shoulders Display,Impact,sans-serif')
    words=d.split(); l1=''; l2=''
    for wd in words:
        if len(l1)+len(wd)<24 and not l2: l1+=(' ' if l1 else '')+wd
        else: l2+=(' ' if l2 else '')+wd
    S+=text(cx,790,l1,12.5,400,MUTE)+text(cx,806,l2,12.5,400,MUTE)+text(cx,828,e,12,600,INK)
S+=text(40,884,'3 · HOW THE TWO FIT TOGETHER',30,800,INK,'start','Big Shoulders Display,Impact,sans-serif')
for j,t in enumerate(['Each shape has its own soft spot, so damage shows up in a different place per robot: the L loses its hook arm, the T its tail, the fork a prong.','Level 3 is where the special piece from the last round comes off (Gyro’s shell, Buzzkill’s half bar): one system instead of two.','Rough concept drawing, not from the game. Robot examples are first guesses.']):
    S+=text(40,914+j*26,t,16,400 if j<2 else 400,INK if j<2 else MUTE,'start')
S+='</svg>'
open('sheet.svg','w').write(S)
