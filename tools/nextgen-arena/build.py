import json
picks={ (p['A'],p['B']):p for p in json.load(open('picks.json')) }
H=[('Snapjaw','Mauler','L-shape against a flail','Snapjaw has its new L-shaped body. It is dented early, and around the one-minute mark a lot happens at once: Mauler\u2019s spiked shell cracks off, Snapjaw is torn open and then loses its ram cover.'),
 ('Angler','Scythe','Short and nasty: 39 seconds','Angler has its new fork shape. Scythe\u2019s blade snaps early, Angler\u2019s reel spool flies off ten seconds later, and it ends in a fire.'),
 ('Gyro','Scavenger','Your round 9 matchup','Scavenger\u2019s hopper cracks open first. Then Gyro\u2019s shell comes off and it fights on as a bare gold flywheel.'),
 ('Buzzkill','Tarantula','T-shape, and a slow wrecking','Buzzkill has its new T-shaped body. Tarantula loses a leg almost at once. Watch Buzzkill go from dented to torn open.'),
 ('Bricklayer','Hornet','Wide against narrow','Both have new shapes. The brick stack topples, Hornet is torn open, and its spear tip breaks off.'),
 ('Tarantula','Wrecker','Legs against a flail','Tarantula loses a leg; Wrecker is torn open and its spiked ball rolls away in the same second.'),
 ('Mauler','Pogo','Both torn open in half a minute','A quick, heavy fight. Pogo\u2019s casing bursts and its spring ends up on the floor.'),
 ('Thwacker','Bricklayer','Round body, lizard tail','Thwacker has its new round body. A long fight: late on, its tail drops off and thrashes on the floor.'),
 ('Trebuchet','Snapjaw','Arm snaps, robot on its back','Trebuchet\u2019s throwing arm snaps early. Snapjaw is torn open and ends upside down.'),
 ('Yoyo','Angler','41 seconds, two pieces','Angler\u2019s spool goes first, both are torn open soon after, and Yoyo\u2019s winch cover comes off near the end.')]
SHAPE={'Snapjaw':'L','Buzzkill':'T','Angler':'fork','Thwacker':'round','Hornet':'narrow','Bricklayer':'wide','Vertigo':'wedge'}
data=[]
for a,b,t,d in H:
    p=picks[(a,b)]
    data.append({'a':a,'b':b,'seed':p['seed'],'len':p['t'],'title':t,'text':d,'ev':p['ev'],'sa':SHAPE.get(a,''),'sb':SHAPE.get(b,'')})
css=open('page.css').read(); js=open('page.js').read()
html=('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROBOCUS next-gen arena</title>'
 '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800&family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">'
 '<style>'+css+'</style></head><body><div class="wrap"><header><div class="eyebrow">ROBOCUS \u00b7 next generation \u00b7 test arena</div><h1>The next-gen arena</h1>'
 '<p class="lede">Real fights from the next-gen copy, in your browser: <b>damage in four levels</b>, <b>pieces that fly off</b> and the <b>eight new body shapes</b>. Nothing here touches the game you play.</p>'
 '<p class="lede" id="load" role="status">Loading the fight engine\u2026</p></header>'
 '<h2>Ten fights to watch</h2><p class="sub">Each fight is fixed: it plays the same every time. Start from the beginning, or jump straight to a moment (it starts 4 seconds before).</p><div class="grid" id="hl"></div>'
 '<h2>Pick your own</h2><p class="sub">Any two robots. The same robots and number always give the same fight; change the number for another one.</p>'
 '<div class="own"><label>Robot<select id="oa"></select></label><label>Against<select id="ob"></select></label><label>Fight number<input id="os" type="number" min="1" value="1"></label><label>Arena<select id="oar"></select></label>'
 '<label class="chk"><input id="oon" type="checkbox" checked> Next-gen damage and shapes on</label><div class="btns"><button type="button" id="ogo" class="go">Watch</button><button type="button" id="onext">Next fight</button></div></div>'
 '<p class="note">New shapes so far: Bricklayer wide, Hornet narrow, Vertigo wedge, Thwacker round, Snapjaw L, Buzzkill T, Angler fork. In the fight window, the buttons top right set the speed, pause, or skip to the result.</p></div>'
 '<div id="fightView"></div><script id="data" type="application/json">'+json.dumps(data,ensure_ascii=False).replace('<','\\u003c')+'</script>'
 '<script src="src2/dmath.js"></script><script src="https://cdn.jsdelivr.net/npm/planck@1.4.3/dist/planck.min.js"></script><script src="src2/engine.js"></script><script src="src2/lineup.js"></script><script src="src2/sound.js"></script><script src="src2/view.js"></script>'
 '<script>'+js+'</script></body></html>')
open('site/index.html','w').write(html); print(len(html))
