// ============================================================
//  THE DEVIL'S DINNER: HIDDEN WORD (2-Player Phone Edition)
//  Phones: /    TV (optional): /tv    Host (optional): /host
//  Optional env: GEMINI_API_KEY or OPENAI_API_KEY for live LLM scoring
//                (works 100% out-of-the-box with built-in semantic engine)
// ============================================================
'use strict';

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const OPENAI_KEY = process.env.OPENAI_API_KEY || '';
const now = () => Date.now();

// ============================================================
//  1. BUILT-IN SEMANTIC SIMILARITY ENGINE + OPTIONAL AI
// ============================================================
// Each envelope has 5 secret nouns (like Season 3).
// Each secret word has curated tiers:
//   syn (90-98%), ant (72-84%), sup (74-86%), ctx (54-78%), weak (30-50%)
// Plus semantic dimension tags so 500+ general nouns also score meaningfully.
const WORD_BANK = {
  // Envelope 1: Weather & Travel
  raincoat:   { env: 0, tags: ['weather','water','clothing','outdoor'], syn: ['slicker','poncho','anorak','mackintosh','waterproof','parka'], ant: ['swimsuit','sunscreen','sunglasses','umbrella'], sup: ['coat','jacket','outerwear','garment','apparel'], ctx: ['rain','storm','puddle','downpour','drizzle','hood','cloud','boot','boots','thunder'], weak: ['wind','autumn','wet','sky','travel','walk'] },
  airport:    { env: 0, tags: ['travel','building','transport','crowd'], syn: ['airfield','terminal','runway','aerodrome','airstrip'], ant: ['harbor','station','seaport','subway'], sup: ['hub','facility','transport','transit'], ctx: ['plane','airplane','flight','luggage','passport','gate','pilot','ticket','boarding','baggage','customs','jet','security'], weak: ['sky','cloud','trip','vacation','hotel','city','delay'] },
  umbrella:   { env: 0, tags: ['weather','water','tool','outdoor'], syn: ['parasol','canopy','brolly'], ant: ['sunglasses','raincoat','sunscreen'], sup: ['shelter','gear','accessory'], ctx: ['rain','storm','drizzle','handle','wind','puddle','shade','cloud','drop'], weak: ['wet','sky','coat','walk','street'] },
  compass:    { env: 0, tags: ['travel','tool','nature','direction'], syn: ['navigator','magnet','needle','bearing'], ant: ['anchor','blindfold'], sup: ['instrument','device','tool','gauge'], ctx: ['north','south','east','west','map','direction','hike','trail','forest','sea','ship','expedition'], weak: ['mountain','lost','journey','metal','pocket'] },
  suitcase:   { env: 0, tags: ['travel','container','clothing'], syn: ['luggage','baggage','trunk','valise','carryon'], ant: ['backpack','briefcase'], sup: ['bag','container','case','carrier'], ctx: ['flight','hotel','vacation','clothes','zipper','wheel','airport','trip','packing','passport'], weak: ['train','ticket','handle','tag','closet'] },

  // Envelope 2: Kitchen & Food
  cookbook:   { env: 1, tags: ['food','kitchen','book','education'], syn: ['recipe','manual','almanac','guidebook'], ant: ['takeout','restaurant','menu'], sup: ['book','volume','guide','text'], ctx: ['kitchen','chef','oven','ingredient','baking','spoon','meal','dinner','dish','spice','page'], weak: ['table','paper','author','library','taste'] },
  blender:    { env: 1, tags: ['kitchen','tool','food','electric'], syn: ['mixer','processor','juicer','whisk'], ant: ['oven','freezer','toaster'], sup: ['appliance','machine','device','gadget'], ctx: ['smoothie','fruit','ice','blade','kitchen','shake','juice','cup','soup','pitcher','spin'], weak: ['counter','plug','noise','glass','drink'] },
  cinnamon:   { env: 1, tags: ['food','spice','nature','autumn'], syn: ['spice','nutmeg','clove','cardamom','allspice'], ant: ['salt','pepper','vinegar'], sup: ['seasoning','flavoring','herb','bark'], ctx: ['apple','pie','roll','sugar','autumn','tea','coffee','toast','bakery','oatmeal','pumpkin'], weak: ['brown','smell','sweet','wood','jar'] },
  freezer:    { env: 1, tags: ['kitchen','cold','container','electric'], syn: ['icebox','cooler','chiller','refrigerator','fridge'], ant: ['oven','stove','microwave','toaster'], sup: ['appliance','storage','box'], ctx: ['ice','frost','cold','frozen','cream','meat','winter','door','cube','popsicle'], weak: ['kitchen','white','electric','food','chill'] },
  apron:      { env: 1, tags: ['kitchen','clothing','tool'], syn: ['smock','pinafore','bib','coverall'], ant: ['tuxedo','gown'], sup: ['garment','clothing','cloth','wear'], ctx: ['chef','cooking','kitchen','baking','flour','stain','pocket','string','stain','grill'], weak: ['cotton','dinner','mess','tie','waist'] },

  // Envelope 3: Nature & Outdoors
  acorn:      { env: 2, tags: ['nature','plant','autumn','food'], syn: ['nut','seed','oaknut','kernel'], ant: ['pinecone','berry','flower'], sup: ['seed','nut','fruit'], ctx: ['oak','tree','squirrel','forest','autumn','leaf','fall','wood','branch','shell'], weak: ['brown','park','ground','animal','winter'] },
  waterfall:  { env: 2, tags: ['nature','water','outdoor','sound'], syn: ['cascade','cataract','rapids','falls'], ant: ['desert','drought','pond','glacier'], sup: ['landmark','stream','waterway'], ctx: ['river','cliff','rock','mist','splash','stream','rainbow','forest','canyon','pool'], weak: ['height','noise','hike','wet','blue'] },
  glacier:    { env: 2, tags: ['nature','cold','water','mountain'], syn: ['iceberg','icecap','snowfield','floe'], ant: ['volcano','desert','lava','geyser'], sup: ['ice','landform','mass'], ctx: ['snow','cold','mountain','arctic','freeze','frost','melt','polar','valley','winter'], weak: ['white','slow','ocean','rock','climate'] },
  cactus:     { env: 2, tags: ['nature','plant','desert','danger'], syn: ['succulent','agave','prickly','aloe'], ant: ['lily','seaweed','moss','fern'], sup: ['plant','flora','shrub'], ctx: ['desert','sand','spine','needle','thorn','sun','dry','pot','bloom','heat'], weak: ['green','water','sharp','arizona','window'] },
  campfire:   { env: 2, tags: ['nature','fire','outdoor','night'], syn: ['bonfire','hearth','blaze','ember'], ant: ['rainstorm','waterfall','iceberg'], sup: ['fire','flame','heat'], ctx: ['tent','woods','smoke','marshmallow','wood','spark','night','ash','circle','forest','lantern'], weak: ['warm','story','summer','star','glow'] },

  // Envelope 4: Arts & Music
  metronome:  { env: 3, tags: ['music','time','tool','sound'], syn: ['pendulum','clicker','tempo','beat'], ant: ['silence','chaos'], sup: ['instrument','device','timer','tool'], ctx: ['piano','music','rhythm','tempo','tick','practice','violin','beat','measure','musician'], weak: ['wood','triangle','count','fast','slow'] },
  origami:    { env: 3, tags: ['art','paper','craft','japan'], syn: ['papercraft','folding','crane','kirigami'], ant: ['sculpture','pottery'], sup: ['craft','art','hobby'], ctx: ['paper','fold','crane','crease','square','japan','wing','model','angle'], weak: ['hand','shape','animal','thin','color'] },
  spotlight:  { env: 3, tags: ['art','light','theater','stage'], syn: ['beam','floodlight','limelight','projector'], ant: ['shadow','darkness','curtain'], sup: ['light','lamp','fixture'], ctx: ['stage','theater','actor','singer','concert','curtain','crowd','drama','fame','focus'], weak: ['bright','show','night','circle','audience'] },
  palette:    { env: 3, tags: ['art','color','tool'], syn: ['easel','canvas','swatch','spectrum'], ant: ['eraser','blank'], sup: ['board','tray','tool'], ctx: ['paint','brush','color','artist','studio','oil','watercolor','mix','shade','painter'], weak: ['wood','thumb','thumbhole','art','hue'] },
  symphony:   { env: 3, tags: ['music','sound','art','crowd'], syn: ['orchestra','concerto','sonata','philharmonic'], ant: ['solo','silence','noise'], sup: ['music','composition','piece','performance'], ctx: ['violin','conductor','cello','concert','hall','instrument','movement','stage','note','brass'], weak: ['evening','crowd','ticket','sound','grand'] },

  // Envelope 5: Time & Mystery
  hourglass:  { env: 4, tags: ['time','glass','tool','sand'], syn: ['sandglass','timer','sundial','chronometer'], ant: ['stopwatch','calendar'], sup: ['clock','timepiece','instrument'], ctx: ['sand','glass','time','grain','minute','flip','neck','turn','wait','deadline'], weak: ['wood','flow','empty','old','watch'] },
  keyhole:    { env: 4, tags: ['building','mystery','metal','tool'], syn: ['lock','latch','deadbolt','padlock'], ant: ['window','doorway'], sup: ['opening','slot','lock'], ctx: ['key','door','secret','peek','brass','turn','room','vault','gate','prison'], weak: ['metal','small','dark','inside','privacy'] },
  shadow:     { env: 4, tags: ['light','dark','nature','mystery'], syn: ['silhouette','shade','eclipse','gloom'], ant: ['sunlight','spotlight','glare','glow'], sup: ['darkness','shape','outline'], ctx: ['sun','light','dark','night','wall','noon','cast','ghost','alley','follow'], weak: ['black','ground','tall','quiet','fear'] },
  mirror:     { env: 4, tags: ['glass','light','home','mystery'], syn: ['glass','reflection','lookingglass','vanity'], ant: ['window','painting','curtain'], sup: ['glass','surface','furniture'], ctx: ['reflection','face','bathroom','frame','silver','image','crack','comb','look'], weak: ['wall','shine','break','truth','light'] },
  footprint:  { env: 4, tags: ['nature','mystery','travel','body'], syn: ['track','trail','step','imprint','bootprint'], ant: ['fingerprint','wing'], sup: ['mark','trace','clue','print'], ctx: ['sand','mud','snow','shoe','boot','detective','beach','walk','path','clue'], weak: ['ground','size','follow','left','soil'] },

  // Envelope 6: City & Everyday
  elevator:   { env: 5, tags: ['building','transport','metal','electric'], syn: ['lift','escalator','hoist'], ant: ['stairs','staircase','ladder'], sup: ['machine','transport','shaft'], ctx: ['floor','button','building','hotel','lobby','cable','door','up','down','tower','music'], weak: ['tall','ride','office','wait','bell'] },
  crosswalk:  { env: 5, tags: ['city','transport','street','safety'], syn: ['zebra','crossing','walkway','intersection'], ant: ['highway','bridge','tunnel'], sup: ['path','street','lane'], ctx: ['street','traffic','light','pedestrian','car','stripe','curb','sign','corner','walk'], weak: ['white','city','wait','paint','road'] },
  mailbox:    { env: 5, tags: ['city','home','paper','container'], syn: ['postbox','letterbox','slot','drop'], ant: ['email','inbox'], sup: ['box','container','post'], ctx: ['letter','stamp','envelope','post','carrier','flag','key','package','address','bill'], weak: ['street','red','blue','porch','metal'] },
  lantern:    { env: 5, tags: ['light','outdoor','tool','night'], syn: ['lamp','torch','flashlight','beacon'], ant: ['darkness','candle','shadow'], sup: ['light','lamp','fixture'], ctx: ['night','camping','flame','oil','handle','glass','glow','dark','tent','hike'], weak: ['hang','yellow','warm','metal','porch'] },
  fountain:   { env: 5, tags: ['city','water','art','outdoor'], syn: ['spring','geyser','cascade','spigot'], ant: ['well','drain','desert'], sup: ['monument','waterwork','basin'], ctx: ['water','coin','park','plaza','statue','wish','spray','stone','pool','bird'], weak: ['square','drink','splash','center','summer'] },

  // Envelope 7: Games & Strategy
  chessboard: { env: 6, tags: ['game','wood','strategy'], syn: ['checkerboard','grid','board'], ant: ['dice','deck'], sup: ['board','game','table'], ctx: ['king','queen','knight','pawn','rook','bishop','square','checkmate','black','white'], weak: ['wood','turn','clock','match','piece'] },
  domino:     { env: 6, tags: ['game','math','wood'], syn: ['tile','pip','ivory'], ant: ['card','die'], sup: ['tile','piece','game'], ctx: ['dot','chain','fall','table','line','match','number','topple','ivory','effect'], weak: ['black','white','stack','flick','row'] },
  roulette:   { env: 6, tags: ['game','betting','luck','circle'], syn: ['wheel','casino','gamble','spin'], ant: ['chess','poker'], sup: ['game','gamble','wheel'], ctx: ['ball','spin','red','black','zero','bet','chip','table','slot','dealer','luck'], weak: ['money','risk','number','green','night'] },
  trophy:     { env: 6, tags: ['game','luxury','metal','victory'], syn: ['cup','award','medal','prize','ribbon'], ant: ['penalty','forfeit','loss'], sup: ['prize','award','object'], ctx: ['winner','champion','gold','silver','shelf','contest','victory','ceremony','engraving'], weak: ['shine','pride','base','team','first'] },
  blindfold:  { env: 6, tags: ['game','mystery','clothing','dark'], syn: ['eyemask','scarf','veil','bandage'], ant: ['glasses','telescope','spotlight'], sup: ['cloth','cover','band'], ctx: ['eyes','dark','hide','guess','trust','knot','peek','vision','sight','game'], weak: ['black','tie','sense','touch','face'] },

  // Envelope 8: Home & Objects
  bookshelf:  { env: 7, tags: ['home','book','wood','container'], syn: ['bookcase','shelf','rack','cabinet'], ant: ['desk','drawer'], sup: ['furniture','storage','rack'], ctx: ['book','novel','library','wood','dust','row','spine','reading','study','wall'], weak: ['room','tall','paper','heavy','corner'] },
  fireplace:  { env: 7, tags: ['home','fire','winter','building'], syn: ['hearth','chimney','mantel','stove'], ant: ['freezer','airconditioner'], sup: ['structure','heater','room'], ctx: ['fire','chimney','log','smoke','ash','santa','winter','warm','stocking','brick','spark'], weak: ['cozy','living','wood','orange','night'] },
  hammock:    { env: 7, tags: ['home','outdoor','sleep','fabric'], syn: ['swing','cot','lounger','cradle'], ant: ['mattress','chair','desk'], sup: ['bed','seat','sling'], ctx: ['tree','nap','summer','rope','beach','swing','backyard','relax','breeze','mesh'], weak: ['sleep','lazy','knot','cloth','shade'] },
  typewriter: { env: 7, tags: ['tool','paper','office','sound'], syn: ['keyboard','printer','press'], ant: ['pencil','quill','laptop'], sup: ['machine','device','tool'], ctx: ['key','ink','ribbon','paper','author','novel','letter','ding','desk','carriage'], weak: ['vintage','click','black','word','story'] },
  pendulum:   { env: 7, tags: ['time','science','metal','tool'], syn: ['bob','metronome','oscillator','weight'], ant: ['anchor','statue'], sup: ['weight','mechanism','device'], ctx: ['clock','swing','gravity','hypnosis','arc','tick','grandfather','string','rhythm'], weak: ['brass','back','forth','motion','period'] },

  // Envelope 9: Science & Space
  telescope:  { env: 8, tags: ['science','space','glass','tool'], syn: ['spyglass','binoculars','observatory','lens'], ant: ['microscope','blindfold'], sup: ['instrument','optic','tool'], ctx: ['star','planet','moon','sky','lens','galaxy','night','mars','astronomer','tripod'], weak: ['space','far','zoom','mirror','dome'] },
  microscope: { env: 8, tags: ['science','glass','tool'], syn: ['lens','magnifier','scope'], ant: ['telescope'], sup: ['instrument','optic','device'], ctx: ['cell','lab','slide','bacteria','tiny','biology','focus','sample','science','germ'], weak: ['glass','eye','small','white','table'] },
  magnet:     { env: 8, tags: ['science','metal','tool'], syn: ['lodestone','compass','pole','attractor'], ant: ['insulator','rubber'], sup: ['metal','object','tool'], ctx: ['iron','steel','north','south','fridge','attract','repel','field','pull','metal'], weak: ['stick','force','forcefield','silver','note'] },
  eclipse:    { env: 8, tags: ['space','light','dark','nature'], syn: ['shadow','occultation','alignment'], ant: ['sunrise','noon','noonlight'], sup: ['event','phenomenon','alignment'], ctx: ['sun','moon','earth','shadow','dark','corona','sky','glasses','orbit','total'], weak: ['rare','circle','ring','night','star'] },
  volcano:    { env: 8, tags: ['nature','fire','mountain','danger'], syn: ['crater','caldera','geyser','mountain'], ant: ['glacier','iceberg','ocean'], sup: ['mountain','landform','peak'], ctx: ['lava','magma','ash','eruption','smoke','island','cone','rock','heat','pompeii'], weak: ['red','rumble','danger','earth','tall'] },

  // Envelope 10: Animals & Creatures
  chameleon:  { env: 9, tags: ['animal','nature','color'], syn: ['lizard','iguana','gecko','reptile'], ant: ['peacock','zebra'], sup: ['reptile','lizard','animal'], ctx: ['color','camouflage','tongue','branch','eye','tail','tree','green','blend','bug'], weak: ['scale','slow','hide','tropical','leaf'] },
  lighthouse: { env: 9, tags: ['building','water','light','travel'], syn: ['beacon','tower','pharos','signal'], ant: ['submarine','cave','anchor'], sup: ['tower','building','landmark'], ctx: ['ship','sea','ocean','rock','cliff','beam','fog','sailor','coast','wave','keeper'], weak: ['tall','stripe','night','warning','shore'] },
  honeycomb:  { env: 9, tags: ['animal','food','nature','geometry'], syn: ['hive','beehive','wax','comb'], ant: ['cobweb','anthill'], sup: ['structure','nest','food'], ctx: ['bee','honey','hexagon','wax','sweet','queen','swarm','nectar','golden','cell'], weak: ['yellow','sticky','pattern','six','summer'] },
  penguin:    { env: 9, tags: ['animal','cold','water','bird'], syn: ['puffin','albatross','seabird'], ant: ['eagle','flamingo','camel'], sup: ['bird','animal','swimmer'], ctx: ['ice','snow','antarctica','tuxedo','waddle','fish','swim','cold','flipper','egg'], weak: ['black','white','bird','flightless','zoo'] },
  octopus:    { env: 9, tags: ['animal','water','ocean'], syn: ['squid','cuttlefish','kraken','mollusk'], ant: ['starfish','crab'], sup: ['cephalopod','creature','animal'], ctx: ['tentacle','eight','ink','ocean','sea','sucker','camo','coral','arm','deep'], weak: ['smart','blue','swim','hide','rock'] },

  // Envelope 11: Abstract & Concepts
  nostalgia:  { env: 10, tags: ['emotion','time','memory'], syn: ['longing','reminiscence','wistfulness','homesickness'], ant: ['anticipation','amnesia','futurism'], sup: ['feeling','emotion','memory'], ctx: ['memory','past','childhood','old','photo','song','home','year','remember','yesterday'], weak: ['warm','sad','sweet','mind','heart'] },
  compromise: { env: 10, tags: ['social','strategy','agreement'], syn: ['agreement','deal','truce','settlement','bargain'], ant: ['conflict','stubbornness','standoff','war'], sup: ['agreement','negotiation','choice'], ctx: ['middle','half','trade','peace','argument','negotiate','both','give','take','terms'], weak: ['fair','talk','people','two','bridge'] },
  alibi:      { env: 10, tags: ['mystery','social','crime','time'], syn: ['excuse','defense','proof','evidence'], ant: ['confession','motive','guilt'], sup: ['proof','claim','statement'], ctx: ['detective','crime','witness','court','suspect','time','innocent','receipt','lawyer','story'], weak: ['lie','truth','night','police','question'] },
  patience:   { env: 10, tags: ['emotion','time','virtue'], syn: ['endurance','calm','tolerance','composure'], ant: ['impatience','rage','panic','haste'], sup: ['virtue','trait','calm'], ctx: ['wait','line','traffic','time','calm','breath','fishing','chess','quiet','long'], weak: ['mind','slow','virtue','steady','peace'] },
  mirage:     { env: 10, tags: ['nature','light','desert','mystery'], syn: ['illusion','hallucination','phantom','vision'], ant: ['oasis','reality','fact'], sup: ['illusion','phenomenon','image'], ctx: ['desert','sand','heat','water','sun','thirst','horizon','trick','eye','shimmer'], weak: ['fake','hot','far','light','dream'] },

  // Envelope 12: Thanksgiving & Party
  cranberry:  { env: 11, tags: ['food','autumn','fruit','red'], syn: ['berry','lingonberry','currant'], ant: ['lemon','coconut'], sup: ['fruit','berry','food'], ctx: ['sauce','thanksgiving','turkey','tart','red','bog','harvest','pie','juice','sugar'], weak: ['november','bowl','sweet','sour','dinner'] },
  wishbone:   { env: 11, tags: ['food','luck','tradition','bone'], syn: ['furcula','luckybone','charm'], ant: ['curse','badluck'], sup: ['bone','tradition','game'], ctx: ['turkey','thanksgiving','snap','break','wish','luck','two','pull','half','dinner'], weak: ['white','dry','hand','winner','feast'] },
  candlelight:{ env: 11, tags: ['light','home','fire','night'], syn: ['glow','lamplight','flicker','taper'], ant: ['spotlight','daylight','fluorescent'], sup: ['light','illumination','glow'], ctx: ['wax','wick','flame','dinner','romantic','dark','match','table','shadow','warm'], weak: ['quiet','evening','soft','yellow','melt'] },
  leftovers:  { env: 11, tags: ['food','kitchen','home'], syn: ['remains','remnants','scraps','extras'], ant: ['appetizer','fresh'], sup: ['food','meal','dish'], ctx: ['fridge','tupperware','thanksgiving','turkey','sandwich','reheat','microwave','friday','plate'], weak: ['box','cold','night','extra','full'] },
  stuffing:   { env: 11, tags: ['food','kitchen','autumn'], syn: ['dressing','filling'], ant: ['salad','soup'], sup: ['sidedish','food','dish'], ctx: ['turkey','bread','herb','sage','thanksgiving','pan','broth','celery','onion','roast'], weak: ['warm','spoon','bowl','feast','plate'] }
};

// General 500+ word tag dictionary so arbitrary hints share semantic dimensions
const TAG_LEXICON = {
  // weather & water
  rain:['weather','water','outdoor'], snow:['weather','cold','nature'], storm:['weather','water','outdoor','danger'],
  wind:['weather','outdoor','nature'], cloud:['weather','outdoor','light'], sun:['weather','light','nature','space'],
  thunder:['weather','sound','danger'], lightning:['weather','light','danger'], fog:['weather','water','mystery'],
  ice:['cold','water','nature'], frost:['cold','weather','nature'], flood:['water','danger','nature'],
  ocean:['water','nature','travel'], sea:['water','nature','travel'], river:['water','nature'], lake:['water','nature'],
  pond:['water','nature'], pool:['water','sport'], beach:['water','nature','travel'], wave:['water','nature'],
  // travel & city
  plane:['travel','transport'], flight:['travel','transport'], train:['travel','transport','city'],
  car:['travel','transport','city'], bus:['travel','transport','city'], ship:['travel','water','transport'],
  boat:['travel','water','transport'], bike:['travel','transport','sport'], road:['travel','city'],
  street:['city','travel'], bridge:['city','travel','building'], tunnel:['city','travel','dark'],
  hotel:['travel','building','home'], ticket:['travel','paper','game'], passport:['travel','paper','mystery'],
  map:['travel','paper','tool'], luggage:['travel','container'], backpack:['travel','container'],
  // food & kitchen
  kitchen:['kitchen','home','food'], oven:['kitchen','fire','electric'], stove:['kitchen','fire','kitchen'],
  fridge:['kitchen','cold','container'], microwave:['kitchen','electric','fire'], toaster:['kitchen','electric','food'],
  knife:['kitchen','tool','metal'], spoon:['kitchen','tool','metal'], fork:['kitchen','tool','metal'],
  plate:['kitchen','food','home'], bowl:['kitchen','food','container'], cup:['kitchen','food','container'],
  pan:['kitchen','metal','fire'], pot:['kitchen','metal','container'], turkey:['food','animal','autumn'],
  pie:['food','autumn','home'], bread:['food','kitchen'], cake:['food','art'], sugar:['food','kitchen'],
  salt:['food','kitchen'], spice:['food','kitchen'], apple:['food','nature','autumn'],
  // nature & animals
  tree:['nature','plant'], forest:['nature','plant','dark'], wood:['nature','plant','building'],
  leaf:['nature','plant','autumn'], flower:['nature','plant','color'], grass:['nature','plant'],
  mountain:['nature','outdoor'], desert:['nature','outdoor'], valley:['nature','nature'],
  rock:['nature','building'], sand:['nature','time'], dirt:['nature','nature'], mud:['nature','water'],
  bird:['animal','nature'], fish:['animal','water'], dog:['animal','home'], cat:['animal','home'],
  squirrel:['animal','nature','autumn'], bear:['animal','nature'], whale:['animal','water'],
  // art, music, books
  music:['music','sound','art'], song:['music','sound'], piano:['music','sound','wood'],
  guitar:['music','sound','wood'], violin:['music','sound','wood'], drum:['music','sound'],
  paint:['art','color'], brush:['art','tool'], canvas:['art','fabric'], drawing:['art','paper'],
  book:['book','paper','education'], page:['book','paper'], paper:['paper','art'],
  pen:['tool','paper'], pencil:['tool','paper','wood'], ink:['art','paper','dark'],
  // time, light, mystery, science
  clock:['time','tool','metal'], watch:['time','tool','clothing'], calendar:['time','paper'],
  hour:['time'], minute:['time'], second:['time'], night:['night','dark','time'], day:['light','time'],
  light:['light'], dark:['dark','night','mystery'], flame:['fire','light'], fire:['fire','danger'],
  smoke:['fire','weather'], ash:['fire','nature'], glass:['glass','light'], metal:['metal','tool'],
  star:['space','light','night'], moon:['space','light','night'], planet:['space','science'],
  secret:['mystery','social'], clue:['mystery','game'], code:['mystery','science','game'],
  lock:['mystery','metal','building'], key:['mystery','metal','tool'], door:['building','mystery'],
  window:['building','glass','light'], wall:['building'], roof:['building'], floor:['building'],
  // games & emotions
  game:['game','social'], card:['game','paper'], dice:['game','luck'], board:['game','wood'],
  bet:['game','betting'], win:['game','victory'], lose:['game'], luck:['game','luck'],
  love:['emotion','social'], fear:['emotion','mystery'], joy:['emotion'], anger:['emotion'],
  memory:['memory','emotion','time'], dream:['memory','night','mystery'], truth:['social','mystery'],
  lie:['social','mystery']
};

function normWord(w) {
  return String(w || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}
function stemWord(w) {
  return normWord(w).replace(/(ies|ied)$/, 'y').replace(/(ing|ed|es|s)$/, '');
}
function trigrams(s) {
  const p = `  ${s}  `; const out = new Set();
  for (let i = 0; i < p.length - 2; i++) out.add(p.slice(i, i + 3));
  return out;
}
function trigramSim(a, b) {
  const ta = trigrams(a), tb = trigrams(b);
  let inter = 0; ta.forEach(x => { if (tb.has(x)) inter++; });
  return inter / Math.max(1, ta.size + tb.size - inter);
}
function hashJitter(a, b, span = 4.0) {
  const s = [a, b].sort().join(':');
  const h = crypto.createHash('md5').update(s).digest();
  return ((h[0] * 256 + h[1]) % 1000) / 1000 * span;
}

function localSimilarity(secretRaw, hintRaw) {
  const secret = normWord(secretRaw), hint = normWord(hintRaw);
  const sStem = stemWord(secret), hStem = stemWord(hint);
  if (!secret || !hint) return { score: 0, method: 'local', reason: 'Invalid word' };
  if (secret === hint || sStem === hStem) return { score: 99.5, method: 'local', reason: 'Direct match' };

  const entry = WORD_BANK[secret];
  const j = hashJitter(secret, hint, 3.6);
  if (entry) {
    const has = arr => arr.some(x => normWord(x) === hint || stemWord(x) === hStem);
    if (has(entry.syn))  return { score: Number((91.2 + j * 1.9).toFixed(1)), method: 'local', reason: 'High semantic overlap' };
    if (has(entry.sup))  return { score: Number((76.5 + j * 2.2).toFixed(1)), method: 'local', reason: 'Category / superordinate relation' };
    if (has(entry.ant))  return { score: Number((73.0 + j * 2.4).toFixed(1)), method: 'local', reason: 'Antonym / relational contrast' };
    if (has(entry.ctx))  return { score: Number((57.0 + j * 5.2).toFixed(1)), method: 'local', reason: 'Strong contextual co-occurrence' };
    if (has(entry.weak)) return { score: Number((34.0 + j * 4.5).toFixed(1)), method: 'local', reason: 'Moderate contextual link' };
  }

  // Check shared semantic dimension tags
  const sTags = new Set((entry && entry.tags) || TAG_LEXICON[secret] || TAG_LEXICON[sStem] || []);
  const hEntry = WORD_BANK[hint];
  const hTags = new Set((hEntry && hEntry.tags) || TAG_LEXICON[hint] || TAG_LEXICON[hStem] || []);
  if (sTags.size && hTags.size) {
    let shared = 0;
    sTags.forEach(t => { if (hTags.has(t)) shared++; });
    if (shared > 0) {
      const union = new Set([...sTags, ...hTags]).size;
      const base = 24 + (shared / union) * 44;
      return { score: Number(Math.min(72.5, base + j * 2.5).toFixed(1)), method: 'local', reason: 'Shared semantic domain' };
    }
  }

  // Fallback: trigram + deterministic hash baseline (2.0 - 19.5%)
  const tri = trigramSim(sStem, hStem);
  const base = 2.5 + tri * 24 + hashJitter(secret, hint, 12.5);
  return { score: Number(Math.min(24.9, Math.max(1.5, base)).toFixed(1)), method: 'local', reason: 'Low semantic proximity' };
}

async function scoreHintAI(secret, hint) {
  if (GEMINI_KEY) {
    try {
      const prompt = `Rate the semantic similarity between the secret noun "${secret}" and the hint noun "${hint}" on a scale from 0.0 to 99.9, combining (1) semantic distance (synonyms/antonyms), (2) contextual co-occurrence, and (3) relational structure (category/part-whole). Respond ONLY with JSON: {"score": number, "reason": "short 4-word note"}`;
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_KEY)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.1, responseMimeType: 'application/json' } }),
        signal: AbortSignal.timeout(4500)
      });
      if (res.ok) {
        const data = await res.json();
        const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(txt);
        if (typeof parsed.score === 'number') {
          return { score: Number(Math.max(0, Math.min(99.9, parsed.score)).toFixed(1)), method: 'gemini', reason: String(parsed.reason || 'AI similarity').slice(0, 60) };
        }
      }
    } catch (e) { /* fall back to local */ }
  }
  if (OPENAI_KEY) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${OPENAI_KEY}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini', temperature: 0.1, response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: `Rate semantic similarity between "${secret}" and "${hint}" from 0.0 to 99.9 (semantic distance, contextual co-occurrence, relational structure). Return JSON {"score": number, "reason": "short 4-word note"}.` }]
        }),
        signal: AbortSignal.timeout(4500)
      });
      if (res.ok) {
        const data = await res.json();
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
        if (typeof parsed.score === 'number') {
          return { score: Number(Math.max(0, Math.min(99.9, parsed.score)).toFixed(1)), method: 'openai', reason: String(parsed.reason || 'AI similarity').slice(0, 60) };
        }
      }
    } catch (e) { /* fall back to local */ }
  }
  return localSimilarity(secret, hint);
}

const ENVELOPES = Array.from({ length: 12 }, (_, e) =>
  Object.entries(WORD_BANK).filter(([, v]) => v.env === e).map(([k]) => k)
);

// ============================================================
//  2. EMBEDDED FRONTEND ASSETS (Season 3 Broadcast Visuals)
// ============================================================
const ART_JS = `const ART = {
  MASK: \`<svg viewBox="0 0 100 100"><path d="M14 4 C20 20 25 29 33 33 L67 33 C75 29 80 20 86 4 C92 24 89 39 81 47 C84 71 68 94 50 96 C32 94 16 71 19 47 C11 39 8 24 14 4Z" fill="#d4af37" stroke="#7a5a10" stroke-width="2.5"/><path d="M22 14 C26 24 29 29 34 32 L40 32 C33 27 28 20 22 14Z M78 14 C74 24 71 29 66 32 L60 32 C67 27 72 20 78 14Z" fill="#f7dc8c"/><path d="M27 51 L46 56 L43 63 L27 58Z M73 51 L54 56 L57 63 L73 58Z" fill="#0b0b0d"/><path d="M50 64 L46 74 L54 74Z" fill="#7a5a10"/><path d="M37 81 Q50 88 63 81" stroke="#0b0b0d" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M50 36 L50 47" stroke="#7a5a10" stroke-width="2"/></svg>\`,
  PIECE: \`<svg viewBox="0 0 100 100"><polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="#d4af37" stroke="#7a5a10" stroke-width="6"/><polygon points="50,22 74,50 50,78 26,50" fill="#0b0b0d"/><polygon points="50,34 62,50 50,66 38,50" fill="#f3d27a"/></svg>\`,
  CROWN: \`<svg viewBox="0 0 100 100"><path d="M10 74 L16 30 L34 52 L50 20 L66 52 L84 30 L90 74Z" fill="#d4af37" stroke="#7a5a10" stroke-width="4" stroke-linejoin="round"/><rect x="10" y="76" width="80" height="12" rx="3" fill="#b8901f"/><circle cx="50" cy="20" r="6" fill="#c1121f"/><circle cx="16" cy="30" r="5" fill="#f3d27a"/><circle cx="84" cy="30" r="5" fill="#f3d27a"/></svg>\`,
  ENVELOPE: \`<svg viewBox="0 0 160 110"><defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#241c18"/><stop offset="100%" stop-color="#120e14"/></linearGradient></defs><rect x="6" y="10" width="148" height="90" rx="10" fill="url(#eg)" stroke="#d4af37" stroke-width="2.5"/><path d="M8 12 L80 62 L152 12" fill="none" stroke="#d4af37" stroke-width="2"/><path d="M8 98 L58 55 M152 98 L102 55" stroke="#d4af3755" stroke-width="1.5"/><circle cx="80" cy="60" r="16" fill="#8e0f19" stroke="#f3d27a" stroke-width="2"/><path d="M73 53 L80 64 L87 53 L85 68 L75 68 Z" fill="#f3d27a"/></svg>\`
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pieceIcon = \`<span class="piece">\${ART.PIECE}</span>\`;`;

const COMMON_CSS = `@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@600;800&family=Inter:wght@400;600;800&display=swap');
:root{--bg:#060508;--panel:#131018;--panel2:#1b1722;--line:#2d2636;--gold:#d4af37;--gold2:#f5d782;--red:#c1121f;--red2:#ff4d5a;--text:#f4eee1;--mute:#9a91a8;--green:#3ddc97;--blue:#5aa9ff}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:var(--bg);color:var(--text);font-family:'Inter',system-ui,-apple-system,sans-serif}
body{background:radial-gradient(900px 480px at 50% -140px,#3d0c14 0%,transparent 65%),radial-gradient(600px 400px at 50% 110%,#241806 0%,transparent 70%),var(--bg);min-height:100vh}
h1,h2,h3,.cinzel{font-family:'Cinzel',Georgia,serif;letter-spacing:.05em;color:var(--gold2);margin:.2em 0 .4em}
h1{font-size:1.75rem;text-shadow:0 2px 18px #d4af3733}
.hidden{display:none!important}
button{font:inherit;border-radius:12px;padding:12px 14px;background:var(--panel2);color:var(--text);border:1px solid var(--line);cursor:pointer;font-weight:600;transition:transform .12s,box-shadow .2s,border-color .2s}
button:active{transform:scale(.97)}
button.gold{background:linear-gradient(180deg,var(--gold2),#b88b1e);color:#170f04;border:0;box-shadow:0 4px 18px #d4af3738}
button.red{background:linear-gradient(180deg,#e63946,var(--red));color:#fff;border:0;box-shadow:0 4px 16px #c1121f44}
button:disabled{opacity:.35;cursor:not-allowed;box-shadow:none}
input,textarea{font:inherit;background:#0b090f;color:var(--text);border:1px solid var(--line);border-radius:10px;padding:12px;width:100%;transition:border-color .2s}
input:focus{outline:none;border-color:var(--gold)}
.card{background:linear-gradient(180deg,#16121c,#0e0c12);border:1px solid #352b3d;border-radius:18px;padding:15px;margin:10px 0;box-shadow:0 10px 30px #0008,inset 0 1px 0 #ffffff0a}
.card.hero-glow{border-color:#6b5617;box-shadow:0 0 28px #d4af371f,0 10px 30px #0009}
.chip{display:inline-block;font-size:.68rem;font-weight:800;letter-spacing:.09em;text-transform:uppercase;padding:4px 9px;border-radius:99px;background:#1e1a24;border:1px solid var(--line);color:var(--mute)}
.chip.gold{color:var(--gold2);border-color:#7a5f19;background:#241c0a}
.chip.green{color:var(--green);border-color:#1f5a43;background:#0b241a}
.chip.red{color:var(--red2);border-color:#6b1d25;background:#260a0e}
.mute{color:var(--mute)} .gold-t{color:var(--gold2)} .red-t{color:var(--red2)} .green-t{color:var(--green)} .blue-t{color:var(--blue)}
.small{font-size:.83rem} .big{font-size:1.5rem;font-weight:800}
.row{display:flex;gap:8px;align-items:center} .row.wrap{flex-wrap:wrap} .grow{flex:1} .center{text-align:center}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.piece{width:1em;height:1em;vertical-align:-.12em;display:inline-block} .piece svg,.mask svg{width:100%;height:100%;display:block}
body.phone{padding-bottom:78px}
#hdr{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:10px;padding:10px 12px;background:#08060ce8;backdrop-filter:blur(10px);border-bottom:1px solid #33293c}
#hdr .mask{width:38px;height:38px;flex:none;filter:drop-shadow(0 0 8px #d4af3755)}
#phasebar{display:flex;justify-content:space-between;align-items:center;padding:8px 14px;background:#110d16;border-bottom:1px solid var(--line);font-size:.82rem;font-weight:700;letter-spacing:.03em}
#devilbar{padding:8px 14px;background:linear-gradient(90deg,#1f0b10,#140c12);border-bottom:1px solid #441a22;font-size:.84rem;line-height:1.35}
main.tab{padding:8px 12px 24px;max-width:620px;margin:0 auto}
#tabs{position:fixed;bottom:0;left:0;right:0;display:grid;grid-template-columns:repeat(3,1fr);background:#09070df5;backdrop-filter:blur(8px);border-top:1px solid #33293c;z-index:30;padding-bottom:env(safe-area-inset-bottom)}
#tabs button{background:none;border:0;border-radius:0;padding:10px 2px 12px;color:var(--mute);font-size:.74rem}
#tabs button .i{font-size:1.25rem;display:block}
#tabs button.on{color:var(--gold2);text-shadow:0 0 10px #d4af3755}
.join{max-width:420px;margin:0 auto;padding:28px 18px;text-align:center}
.join .logo{width:110px;margin:0 auto;filter:drop-shadow(0 0 20px #d4af3744)}
.err{color:var(--red2);min-height:1.2em;margin-top:8px;font-size:.85rem}

/* Duel Scoreboard */
.duel-card{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center}
.duel-player{padding:10px;border-radius:14px;background:#0e0c13;border:1px solid #2b2333;text-align:center;transition:all .25s}
.duel-player.active{border-color:var(--gold);background:linear-gradient(180deg,#261d0b,#141008);box-shadow:0 0 18px #d4af372a}
.duel-vs{font-family:'Cinzel',serif;font-weight:800;color:#7a6c85;font-size:.9rem}

/* Envelope & Word Cards */
.env-btn{background:none;border:0;padding:10px;width:100%;max-width:240px;margin:8px auto;display:block;animation:floatEnv 2.8s ease-in-out infinite}
.env-btn svg{width:100%;height:auto;filter:drop-shadow(0 12px 24px #000b)}
@keyframes floatEnv{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.word-card{padding:16px 12px;border-radius:14px;border:1px solid #4a3c22;background:linear-gradient(180deg,#1a1510,#100d0a);text-align:center;letter-spacing:.06em;font-family:'Cinzel',serif;color:var(--gold2);animation:cardPop .35s ease backwards}
.word-card:nth-child(1){animation-delay:.03s}.word-card:nth-child(2){animation-delay:.08s}.word-card:nth-child(3){animation-delay:.13s}.word-card:nth-child(4){animation-delay:.18s}.word-card:nth-child(5){animation-delay:.23s}
.word-card:hover,.word-card:active{border-color:var(--gold2);box-shadow:0 0 18px #d4af3733}
@keyframes cardPop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}

/* AI Similarity Radar & Hint Rows */
.radar-wrap{background:#0b090f;border:1px solid #2d2536;border-radius:12px;padding:10px 12px;margin:8px 0 12px}
.radar-track{position:relative;height:10px;border-radius:99px;background:#1d1824;overflow:hidden;margin-top:6px}
.radar-fill{height:100%;border-radius:99px;transition:width .5s cubic-bezier(.22,1,.36,1)}
.radar-mark{position:absolute;top:0;bottom:0;left:95%;width:2px;background:#fff8}
.hint-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:#0d0b12;margin:7px 0;border:1px solid #26202e;animation:hintIn .28s ease}
.hint-row.hot{border-color:#c1121f88;background:linear-gradient(90deg,#1f0b10,#0d0b12);box-shadow:0 0 14px #c1121f22}
@keyframes hintIn{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
.sim-bar{height:6px;border-radius:99px;background:#1e1926;overflow:hidden;margin-top:5px}
.sim-fill{height:100%;border-radius:99px;transition:width .45s cubic-bezier(.22,1,.36,1)}
.score-pill{font-weight:800;font-size:1.1rem;min-width:60px;text-align:right;font-variant-numeric:tabular-nums}

/* Stinger Banner */
.stinger{padding:18px 14px;border-radius:16px;text-align:center;animation:cardPop .35s ease}
.stinger.win{background:radial-gradient(circle at 50% 0%,#143d2b,#0b1310);border:1px solid #3ddc9766}
.stinger.defend{background:radial-gradient(circle at 50% 0%,#3d1016,#120a0c);border:1px solid #ff4d5a66}

#toast{position:fixed;left:12px;right:12px;bottom:84px;z-index:60;display:flex;flex-direction:column;gap:6px;pointer-events:none}
#toast .t{background:#1d1820f5;border:1px solid #5b4615;border-radius:12px;padding:10px 12px;font-size:.88rem;box-shadow:0 8px 30px #000a}
ul.rules{padding-left:18px;margin:6px 0} ul.rules li{margin:6px 0;line-height:1.4}`;

const INDEX_HTML = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#060508">
<title>The Devil's Plan: Hidden Word</title>
<link rel="stylesheet" href="/common.css">
</head>
<body class="phone">
<div id="join" class="join hidden">
  <div class="logo" id="jlogo"></div>
  <h1>Hidden Word</h1>
  <p class="mute small">The Devil's Plan · Season 3 (2-Player Edition)</p>
  <div class="card hero-glow" style="text-align:left">
    <label class="small mute">Your name</label>
    <input id="jname" maxlength="16" autocomplete="off" placeholder="e.g. Alex">
    <div style="height:10px"></div>
    <label class="small mute">4-digit PIN (to rejoin if your phone locks)</label>
    <input id="jpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="••••">
    <div style="height:12px"></div>
    <button class="gold" id="jgo" style="width:100%">Take my seat</button>
    <div class="err" id="jerr"></div>
  </div>
</div>

<div id="app" class="hidden">
  <header id="hdr">
    <div class="mask" id="mask"></div>
    <div class="grow" style="min-width:0">
      <b id="myname" class="cinzel"></b>
      <div class="small mute"><span id="mypts" class="gold-t">0</span> pts · <span id="mypieces">3</span> <span id="pico"></span></div>
    </div>
    <button id="sfxBtn" style="padding:6px 10px;font-size:.85rem" title="Sound effects">🔇</button>
    <span class="chip gold" id="aiBadge">Semantic AI</span>
  </header>
  <div id="phasebar"><span id="phaselabel"></span><span id="roundbadge" class="gold-t"></span></div>
  <div id="devilbar">😈 <span id="devtext">Welcome to Hidden Word.</span></div>

  <main class="tab" id="tab-game"></main>
  <main class="tab hidden" id="tab-history"></main>
  <main class="tab hidden" id="tab-rules"></main>

  <nav id="tabs">
    <button data-tab="game" class="on"><span class="i">🎯</span>Play</button>
    <button data-tab="history"><span class="i">📜</span>History</button>
    <button data-tab="rules"><span class="i">📖</span>Rules</button>
  </nav>
</div>
<div id="toast"></div>
<script src="/socket.io/socket.io.js"></script>
<script src="/art.js"></script>
<script src="/play.js"></script>
</body></html>`;

const PLAY_JS = `const sock = io({ transports: ['websocket', 'polling'] });
const $ = s => document.querySelector(s);
let V = null, TAB = 'game', lastLogId = 0, envOpenedRound = 0, sfxOn = false, AC = null;

$('#jlogo').innerHTML = ART.MASK; $('#mask').innerHTML = ART.MASK; $('#pico').innerHTML = ART.PIECE;

function tone(freq, dur, type = 'sine', vol = 0.14, when = 0) {
  if (!sfxOn || !AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = freq;
  const t = AC.currentTime + when;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.04);
}
const SFX = {
  ping(score) { tone(score >= 70 ? 587 : 392, 0.18, 'triangle', 0.12); if (score >= 90) tone(880, 0.28, 'sine', 0.15, 0.12); },
  win() { [392, 523, 659].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.09)); },
  lose() { tone(180, 0.35, 'sawtooth', 0.1); tone(130, 0.45, 'sawtooth', 0.09, 0.14); }
};

$('#sfxBtn').onclick = () => {
  sfxOn = !sfxOn;
  if (sfxOn && !AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  $('#sfxBtn').textContent = sfxOn ? '🔊' : '🔇';
  if (sfxOn) tone(523, 0.15, 'triangle', 0.1);
};

sock.on('connect', () => sock.emit('hello', { token: localStorage.getItem('hw_token') }));
sock.on('needJoin', () => { $('#join').classList.remove('hidden'); $('#app').classList.add('hidden'); });
sock.on('joinError', e => { $('#jerr').textContent = e; });
sock.on('joined', ({ token }) => { localStorage.setItem('hw_token', token); $('#join').classList.add('hidden'); $('#app').classList.remove('hidden'); });
sock.on('actionError', msg => toast(msg));
sock.on('state', v => {
  const prevHints = V ? (V.hints || []).length : 0;
  const prevPhase = V ? V.phase : null;
  V = v;
  if (v.me) {
    if ((v.hints || []).length > prevHints) { const lastH = v.hints[v.hints.length - 1]; SFX.ping(lastH.score); }
    if (v.phase === 'turn_result' && prevPhase !== 'turn_result' && v.lastResult) { v.lastResult.guessed ? SFX.win() : SFX.lose(); }
    render();
  }
});

$('#jgo').onclick = () => sock.emit('join', { name: $('#jname').value, pin: $('#jpin').value });
$('#jpin').addEventListener('keydown', e => { if (e.key === 'Enter') $('#jgo').click(); });

function toast(text) {
  const t = document.createElement('div'); t.className = 't'; t.textContent = text;
  $('#toast').appendChild(t); setTimeout(() => t.remove(), 4500);
}
function setHTML(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
function simColor(score) {
  if (score >= 90) return 'var(--red2)';
  if (score >= 70) return 'var(--gold2)';
  if (score >= 45) return 'var(--blue)';
  return '#7c748a';
}
function simGrad(score) {
  if (score >= 90) return 'linear-gradient(90deg,#d97706,#ff4d5a)';
  if (score >= 70) return 'linear-gradient(90deg,#b88b1e,#f5d782)';
  if (score >= 45) return 'linear-gradient(90deg,#3b82f6,#60a5fa)';
  return 'linear-gradient(90deg,#4b5563,#7c748a)';
}

function render() {
  const v = V, me = v.me;
  $('#myname').textContent = me.name;
  $('#mypts').textContent = me.score;
  $('#mypieces').textContent = me.pieces;
  $('#aiBadge').textContent = v.aiMode === 'gemini' ? 'Gemini AI' : v.aiMode === 'openai' ? 'OpenAI' : 'Semantic AI';
  $('#phaselabel').textContent = v.phaseLabel;
  $('#roundbadge').textContent = v.round ? ('ROUND ' + v.round + '/2' + (v.round === 2 ? ' · 2× PTS' : '')) : '';

  const latest = v.log[v.log.length - 1];
  if (latest && latest.id !== lastLogId) {
    lastLogId = latest.id;
    $('#devtext').textContent = latest.text;
  }

  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === TAB));
  ['game', 'history', 'rules'].forEach(t => $('#tab-' + t).classList.toggle('hidden', t !== TAB));

  setHTML($('#tab-game'), gameHTML(v));
  setHTML($('#tab-history'), historyHTML(v));
  setHTML($('#tab-rules'), rulesHTML(v));
}

function scoreboardHTML(v) {
  const p0 = v.players[0], p1 = v.players[1];
  const card = p => !p ? '' :
    '<div class="duel-player ' + (p.isTurn ? 'active' : '') + '">' +
      '<div class="small"><b>' + esc(p.name) + (p.id === v.me.id ? ' (you)' : '') + '</b></div>' +
      '<div class="big gold-t">' + p.score + ' <span class="small mute">pts</span></div>' +
      '<div class="small mute">' + p.pieces + ' ' + pieceIcon + '</div>' +
    '</div>';
  return '<div class="card duel-card">' + card(p0) + '<div class="duel-vs">VS</div>' + card(p1) + '</div>';
}

function radarHTML(hints) {
  const maxS = hints.length ? Math.max(...hints.map(h => h.score)) : 0;
  const label = maxS >= 90 ? '🔥 CRITICAL PROXIMITY' : maxS >= 70 ? '⚡ WARM TRAIL' : maxS >= 40 ? '🔎 SIGNAL DETECTED' : '❄️ COLD';
  return '<div class="radar-wrap"><div class="row small"><span class="mute">Peak AI Similarity</span><span class="grow"></span><b style="color:' + simColor(maxS) + '">' + maxS.toFixed(1) + '% · ' + label + '</b></div>' +
    '<div class="radar-track"><div class="radar-fill" style="width:' + Math.min(100, maxS) + '%;background:' + simGrad(maxS) + '"></div><div class="radar-mark" title="95% Lockout"></div></div></div>';
}

function hintListHTML(hints) {
  if (!hints.length) return '<p class="mute small center">Awaiting first hint…</p>';
  return radarHTML(hints) + hints.map((h, i) => {
    const col = simColor(h.score);
    return '<div class="hint-row ' + (h.score >= 90 ? 'hot' : '') + '">' +
      '<span class="mute small" style="width:22px">#' + (i + 1) + '</span>' +
      '<div class="grow"><div><b style="text-transform:uppercase;letter-spacing:.04em">' + esc(h.word) + '</b> <span class="small mute">· ' + esc(h.reason || '') + '</span></div>' +
      '<div class="sim-bar"><div class="sim-fill" style="width:' + Math.min(100, h.score) + '%;background:' + simGrad(h.score) + '"></div></div></div>' +
      '<div class="score-pill" style="color:' + col + '">' + h.score.toFixed(1) + '%</div>' +
    '</div>';
  }).join('');
}

function gameHTML(v) {
  const me = v.me;
  if (v.phase === 'lobby') {
    const url = location.origin + '/';
    return '<div class="card hero-glow center"><div style="width:76px;margin:0 auto">' + ART.MASK + '</div><h2>The Gathering</h2>' +
      '<p class="mute small">Players seated: <b>' + v.players.length + '/2</b></p>' +
      '<div style="margin:12px 0">' + v.players.map(p => '<div style="padding:6px 0"><b>' + esc(p.name) + '</b> ' + (p.ready ? '<span class="chip green">Ready</span>' : '<span class="chip">Waiting</span>') + '</div>').join('') + '</div>' +
      (v.players.length < 2
        ? '<img src="/qr.svg?u=' + encodeURIComponent(url) + '" style="width:170px;height:170px;border-radius:12px;background:#f5ecd2;padding:6px"><p class="small mute">Have your wife scan this QR code, or:</p><button data-act="share" style="width:100%">📤 Share Join Link</button>'
        : '<button class="gold" data-act="ready" style="width:100%">' + (me.ready ? 'Waiting for partner…' : '✅ Ready to Play') + '</button>') +
      '</div>';
  }

  if (v.phase === 'pick_word') {
    const picked = me.pickedWord;
    if (picked) {
      return scoreboardHTML(v) + '<div class="card hero-glow center"><h2>Secret Word Sealed</h2>' +
        '<p class="big gold-t cinzel" style="margin:12px 0">' + esc(picked.toUpperCase()) + '</p>' +
        '<p class="small mute">Waiting for your partner to unseal their envelope…</p></div>';
    }
    if (envOpenedRound !== v.round) {
      return scoreboardHTML(v) + '<div class="card hero-glow center"><h2>Round ' + v.round + (v.round === 2 ? ' · 2× Points' : '') + '</h2>' +
        '<p class="small mute">Tap the wax-sealed envelope to reveal your secret word choices.</p>' +
        '<button class="env-btn" data-act="openEnv">' + ART.ENVELOPE + '<div class="gold-t cinzel small" style="margin-top:6px">Tap to Unseal</div></button></div>';
    }
    return scoreboardHTML(v) + '<div class="card hero-glow"><h2>Choose Your Secret Word</h2>' +
      '<p class="small mute">Select 1 noun. Your opponent will try to deduce it from your AI-scored hints.</p>' +
      '<div class="grid2" style="margin-top:10px">' + v.myEnvelope.map(w => '<button class="word-card" data-pickword="' + esc(w) + '"><b>' + esc(w.toUpperCase()) + '</b></button>').join('') + '</div></div>';
  }

  if (v.phase === 'hinting') {
    const isQ = v.questionerId === me.id;
    return scoreboardHTML(v) + '<div class="card hero-glow">' +
      '<div class="row"><span class="chip gold">Attempt ' + v.attempt + '/3</span><span class="grow"></span><span class="small mute">' + v.hints.length + '/10 hints</span></div>' +
      (isQ
        ? '<h2 style="margin-top:10px">Secret: <span class="gold-t">' + esc(v.secretWord.toUpperCase()) + '</span></h2>' +
          '<p class="small mute">Submit single nouns. Use antonyms or broad categories to spike similarity without giving it away (95%+ ends hinting immediately).</p>' +
          '<div class="row" style="margin:10px 0"><input id="hintInput" placeholder="Type 1 noun hint…" maxlength="24"><button class="gold" data-act="sendHint">Score</button></div>' +
          '<button style="width:100%;margin-top:4px" data-act="lockHints" ' + (v.hints.length < 1 ? 'disabled' : '') + '>Send Hints to Guesser (' + v.hints.length + ')</button>'
        : '<h2 style="margin-top:10px">' + esc(v.questionerName) + ' is testing hints…</h2><p class="small mute">Watch the AI Similarity Radar update live.</p>') +
      '</div><div class="card"><h3>AI Similarity Radar</h3>' + hintListHTML(v.hints) + '</div>';
  }

  if (v.phase === 'guessing') {
    const isG = v.guesserId === me.id;
    return scoreboardHTML(v) + '<div class="card hero-glow">' +
      '<div class="row"><span class="chip gold">Attempt ' + v.attempt + '/3</span><span class="grow"></span><span class="small mute">Worth ' + (v.round === 2 ? '2 pts' : '1 pt') + ' if cracked</span></div>' +
      (isG
        ? '<h2 style="margin-top:10px">Deduce the Hidden Word</h2>' +
          '<p class="small mute">Submit 1 guess.' + (me.pieces > 0 ? ' You may spend <b>1 Piece</b> for a 2nd guess.' : '') + '</p>' +
          '<input id="guess1" placeholder="Your guess (1 noun)…" maxlength="24">' +
          (me.pieces > 0 ? '<div style="height:8px"></div><input id="guess2" placeholder="Optional 2nd guess (costs 1 Piece)…" maxlength="24">' : '') +
          '<button class="gold" data-act="submitGuess" style="width:100%;margin-top:10px">Lock In Guess</button>'
        : '<h2 style="margin-top:10px">' + esc(v.guesserName) + ' is deducing…</h2><p class="small mute">Your secret word: <b class="gold-t">' + esc(v.secretWord.toUpperCase()) + '</b></p>') +
      '</div><div class="card"><h3>AI Similarity Radar</h3>' + hintListHTML(v.hints) + '</div>';
  }

  if (v.phase === 'turn_result') {
    const lr = v.lastResult;
    return scoreboardHTML(v) + '<div class="card stinger ' + (lr.guessed ? 'win' : 'defend') + '">' +
      '<span class="chip ' + (lr.guessed ? 'green' : 'red') + '">' + (lr.guessed ? 'WORD CRACKED!' : 'DEFENDED!') + '</span>' +
      '<h2 style="margin-top:10px">' + esc(lr.headline) + '</h2>' +
      (lr.revealedWord ? '<p class="big gold-t cinzel">Secret Word: ' + esc(lr.revealedWord.toUpperCase()) + '</p>' : '<p class="mute small">The secret word stays hidden for the next attempt.</p>') +
      '<p class="small mute">Guesses submitted: <b>' + lr.guesses.map(esc).join(', ') + '</b></p>' +
      '<button class="gold" data-act="nextTurn" style="width:100%;margin-top:10px">Continue ▶</button>' +
      '</div><div class="card"><h3>Hints Used</h3>' + hintListHTML(v.hints) + '</div>';
  }

  if (v.phase === 'gameover') {
    const w = v.winner;
    return '<div class="card hero-glow center"><div style="width:94px;margin:0 auto">' + ART.CROWN + '</div>' +
      '<h1>' + (w ? esc(w.name) + ' Wins!' : 'Draw Game!') + '</h1>' +
      '<p class="mute">' + v.players.map(p => esc(p.name) + ': ' + p.score + ' pts (' + p.pieces + ' pieces)').join(' · ') + '</p>' +
      '<button class="gold" data-act="playAgain" style="width:100%;margin-top:10px">Play Again</button></div>' + scoreboardHTML(v);
  }
  return '';
}

function historyHTML(v) {
  if (!v.history.length) return '<div class="card"><p class="mute small">No completed turns yet.</p></div>';
  return v.history.slice().reverse().map(h =>
    '<div class="card"><div class="row"><b>Round ' + h.round + ' · ' + esc(h.questioner) + ' vs ' + esc(h.guesser) + '</b><span class="grow"></span><span class="chip ' + (h.guessed ? 'green' : 'gold') + '">' + (h.guessed ? 'Cracked' : 'Defended') + '</span></div>' +
    '<p class="small" style="margin:6px 0">Secret word: <b class="gold-t">' + esc(h.word || '???') + '</b> · Guesses: ' + h.guesses.map(esc).join(', ') + '</p>' +
    '<p class="small mute" style="margin:0">' + h.hints.map(x => esc(x.word) + ' (' + x.score.toFixed(1) + '%)').join(' · ') + '</p></div>'
  ).join('');
}

function rulesHTML(v) {
  return '<div class="card"><h2>Hidden Word — 2-Player Rules</h2><ul class="rules small">' +
    '<li><b>2 Rounds:</b> Unseal your 5-word envelope and pick 1 secret noun (Round 2 uses your remaining 4 words and all points are <b>doubled</b>).</li>' +
    '<li><b>Hint Phase:</b> The Questioner enters up to 10 single-noun hints. The AI scores each hint from <b>0% to 99.9%</b> based on meaning, context, and word relationships. Hitting <b>95%+</b> ends hinting immediately.</li>' +
    '<li><b>Deduction Phase:</b> The Guesser gets 1 guess (or may spend <b>1 Piece</b> out of their 3 starting Pieces for a 2nd guess).</li>' +
    '<li><b>Scoring:</b> Guessing correctly earns <b>+1 pt</b> (×2 in Round 2) and swaps roles. Stumping the Guesser earns the Questioner <b>+1 / +2 / +3 pts</b> across up to 3 attempts (×2 in Round 2).</li>' +
    '</ul><button class="red" data-act="resetGame" style="width:100%;margin-top:8px">Reset Match</button></div>';
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.tab) { TAB = d.tab; render(); return; }
  if (d.act === 'openEnv') { envOpenedRound = V ? V.round : 1; tone(440, 0.2, 'triangle', 0.12); render(); return; }
  if (d.pickword) { sock.emit('act', { kind: 'pickWord', word: d.pickword }); return; }
  if (d.act === 'ready') sock.emit('act', { kind: 'ready' });
  if (d.act === 'sendHint') {
    const inp = $('#hintInput'); if (!inp) return;
    const w = inp.value.trim(); if (!w) return;
    sock.emit('act', { kind: 'hint', word: w }); inp.value = '';
  }
  if (d.act === 'lockHints') sock.emit('act', { kind: 'lockHints' });
  if (d.act === 'submitGuess') {
    const g1 = ($('#guess1') && $('#guess1').value || '').trim();
    const g2 = ($('#guess2') && $('#guess2').value || '').trim();
    if (!g1) return toast('Enter a guess first.');
    sock.emit('act', { kind: 'guess', g1, g2 });
  }
  if (d.act === 'nextTurn') sock.emit('act', { kind: 'nextTurn' });
  if (d.act === 'playAgain') { envOpenedRound = 0; sock.emit('act', { kind: 'playAgain' }); }
  if (d.act === 'resetGame' && confirm('Reset the entire match for both players?')) { envOpenedRound = 0; sock.emit('act', { kind: 'reset' }); }
  if (d.act === 'share') {
    const url = location.origin + '/';
    try { if (navigator.share) { await navigator.share({ title: "The Devil's Plan: Hidden Word", url }); return; } } catch (x) {}
    try { await navigator.clipboard.writeText(url); toast('Link copied: ' + url); } catch (x) { toast(url); }
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.activeElement && document.activeElement.id === 'hintInput') {
    const btn = document.querySelector('[data-act="sendHint"]');
    if (btn && !btn.disabled) btn.click();
  }
});`;

// ============================================================
//  3. GAME STATE & SERVER ENGINE
// ============================================================
let G = freshState();
function freshState() {
  return {
    phase: 'lobby', // lobby | pick_word | hinting | guessing | turn_result | gameover
    round: 0,
    turnIndex: 0, // 0 = player[0] is Questioner, 1 = player[1] is Questioner
    attempt: 1,   // 1..3 per word
    players: {},  // id -> { id, name, pin, token, score, pieces, ready, envelope, pickedWord, connected }
    order: [],    // [id0, id1]
    hints: [],    // [{ word, score, reason, method }]
    lastResult: null,
    history: [],
    log: [{ id: 1, text: 'Seat 2 players to begin Hidden Word.' }],
    logSeq: 1
  };
}
function addLog(text) {
  G.log.push({ id: ++G.logSeq, text });
  if (G.log.length > 30) G.log.shift();
}
function getP(id) { return G.players[id]; }
function aiMode() { return GEMINI_KEY ? 'gemini' : OPENAI_KEY ? 'openai' : 'local'; }

function startRound(r) {
  G.round = r;
  G.phase = 'pick_word';
  G.turnIndex = 0;
  G.attempt = 1;
  G.hints = [];
  G.lastResult = null;
  if (r === 1) {
    const envs = ENVELOPES.slice().sort(() => Math.random() - 0.5);
    G.order.forEach((id, idx) => {
      G.players[id].envelope = envs[idx].slice();
      G.players[id].pickedWord = null;
    });
  } else {
    G.order.forEach(id => { G.players[id].pickedWord = null; });
  }
  addLog(`Round ${r} begins! Both players: pick 1 secret word from your envelope.`);
}

function startTurn() {
  G.phase = 'hinting';
  G.attempt = 1;
  G.hints = [];
  G.lastResult = null;
  const q = getP(G.order[G.turnIndex]);
  addLog(`${q.name} is the Questioner (Attempt 1/3).`);
}

function viewFor(pid) {
  const me = getP(pid);
  if (!me) return null;
  const qId = G.order[G.turnIndex] || null;
  const gId = G.order[1 - G.turnIndex] || null;
  const phaseLabels = {
    lobby: 'Lobby · Waiting for 2 Players',
    pick_word: `Round ${G.round} · Pick Secret Word`,
    hinting: `Round ${G.round} · Hint Phase`,
    guessing: `Round ${G.round} · Deduction Phase`,
    turn_result: `Round ${G.round} · Turn Result`,
    gameover: 'Match Complete'
  };
  const players = (G.order.length ? G.order : Object.keys(G.players)).map(id => {
    const p = G.players[id];
    return { id: p.id, name: p.name, score: p.score, pieces: p.pieces, ready: p.ready, isTurn: id === qId && (G.phase === 'hinting' || G.phase === 'guessing') };
  });
  let winner = null;
  if (G.phase === 'gameover' && G.order.length === 2) {
    const [a, b] = G.order.map(getP);
    if (a.score !== b.score) winner = a.score > b.score ? { id: a.id, name: a.name } : { id: b.id, name: b.name };
    else if (a.pieces !== b.pieces) winner = a.pieces > b.pieces ? { id: a.id, name: a.name } : { id: b.id, name: b.name };
  }
  return {
    phase: G.phase,
    phaseLabel: phaseLabels[G.phase] || G.phase,
    round: G.round,
    attempt: G.attempt,
    aiMode: aiMode(),
    players,
    me: { id: me.id, name: me.name, score: me.score, pieces: me.pieces, ready: me.ready, pickedWord: me.pickedWord },
    myEnvelope: me.envelope || [],
    questionerId: qId,
    questionerName: qId && getP(qId) ? getP(qId).name : '',
    guesserId: gId,
    guesserName: gId && getP(gId) ? getP(gId).name : '',
    secretWord: qId === pid && getP(qId) ? getP(qId).pickedWord : null,
    hints: G.hints,
    lastResult: G.lastResult,
    history: G.history,
    log: G.log,
    winner
  };
}

let io;
function broadcast() {
  for (const [, sock] of io.of('/').sockets) {
    if (sock.data.pid && getP(sock.data.pid)) {
      sock.emit('state', viewFor(sock.data.pid));
    }
  }
}

const app = express();
app.get('/', (q, r) => r.type('html').send(INDEX_HTML));
app.get('/common.css', (q, r) => r.type('text/css').send(COMMON_CSS));
app.get('/art.js', (q, r) => r.type('application/javascript').send(ART_JS));
app.get('/play.js', (q, r) => r.type('application/javascript').send(PLAY_JS));
app.get('/qr.svg', async (q, r) => {
  try {
    const svg = await QRCode.toString(String(q.query.u || ''), { type: 'svg', margin: 1, color: { dark: '#0b0b0d', light: '#f5ecd2' } });
    r.type('image/svg+xml').send(svg);
  } catch (e) { r.status(400).end(); }
});
app.get('/health', (q, r) => r.send('ok'));

const server = http.createServer(app);
io = new Server(server, { pingInterval: 10000, pingTimeout: 20000 });

io.on('connection', sock => {
  sock.on('hello', ({ token } = {}) => {
    const p = Object.values(G.players).find(x => x.token === token);
    if (p) { sock.data.pid = p.id; p.connected = true; sock.emit('joined', { id: p.id, token: p.token }); sock.emit('state', viewFor(p.id)); }
    else sock.emit('needJoin');
  });

  sock.on('join', ({ name, pin } = {}) => {
    const nm = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    const pn = String(pin || '').replace(/\D/g, '').slice(0, 4);
    if (!nm || pn.length !== 4) return sock.emit('joinError', 'Enter a name and a 4-digit PIN.');
    const existing = Object.values(G.players).find(x => x.name.toLowerCase() === nm.toLowerCase());
    if (existing) {
      if (existing.pin !== pn) return sock.emit('joinError', 'Name taken or wrong PIN.');
      sock.data.pid = existing.id; existing.connected = true;
      sock.emit('joined', { id: existing.id, token: existing.token });
      return broadcast();
    }
    if (Object.keys(G.players).length >= 2) return sock.emit('joinError', 'This 2-player table is already full.');
    const id = crypto.randomBytes(5).toString('hex');
    const token = crypto.randomBytes(16).toString('hex');
    G.players[id] = { id, name: nm, pin: pn, token, score: 0, pieces: 3, ready: false, envelope: [], pickedWord: null, connected: true };
    G.order.push(id);
    sock.data.pid = id;
    addLog(`${nm} took a seat.`);
    sock.emit('joined', { id, token });
    broadcast();
  });

  sock.on('act', async a => {
    const pid = sock.data.pid, me = getP(pid);
    if (!me || !a) return;

    if (a.kind === 'reset') {
      const saved = G.order.map(id => ({ ...G.players[id], score: 0, pieces: 3, ready: false, envelope: [], pickedWord: null }));
      G = freshState();
      saved.forEach(p => { G.players[p.id] = p; G.order.push(p.id); });
      addLog('Match reset. Ready when you are!');
      return broadcast();
    }

    if (a.kind === 'playAgain' && G.phase === 'gameover') {
      G.order.forEach(id => { const p = getP(id); p.score = 0; p.pieces = 3; p.pickedWord = null; });
      G.history = [];
      startRound(1);
      return broadcast();
    }

    if (a.kind === 'ready' && G.phase === 'lobby') {
      me.ready = !me.ready;
      if (G.order.length === 2 && G.order.every(id => getP(id).ready)) startRound(1);
      return broadcast();
    }

    if (a.kind === 'pickWord' && G.phase === 'pick_word') {
      const w = normWord(a.word);
      if (!me.envelope.includes(w) || me.pickedWord) return;
      me.pickedWord = w;
      me.envelope = me.envelope.filter(x => x !== w);
      if (G.order.every(id => getP(id).pickedWord)) startTurn();
      return broadcast();
    }

    if (a.kind === 'hint' && G.phase === 'hinting' && G.order[G.turnIndex] === pid) {
      if (G.hints.length >= 10) return sock.emit('actionError', 'Max 10 hints reached.');
      const hw = normWord(a.word);
      if (!hw || hw.length < 2) return sock.emit('actionError', 'Enter a valid single noun.');
      const sec = me.pickedWord;
      if (hw === sec || stemWord(hw) === stemWord(sec)) return sock.emit('actionError', 'Hint cannot be the secret word itself!');
      if (G.hints.some(x => x.word === hw)) return sock.emit('actionError', 'You already used that hint.');
      const sim = await scoreHintAI(sec, hw);
      G.hints.push({ word: hw, score: sim.score, reason: sim.reason, method: sim.method });
      if (sim.score >= 95.0 || G.hints.length >= 10) {
        G.phase = 'guessing';
        addLog(sim.score >= 95.0 ? `95%+ similarity hit! Deduction phase begins.` : `10 hints used. Deduction phase begins.`);
      }
      return broadcast();
    }

    if (a.kind === 'lockHints' && G.phase === 'hinting' && G.order[G.turnIndex] === pid) {
      if (!G.hints.length) return;
      G.phase = 'guessing';
      addLog(`${me.name} locked in ${G.hints.length} hint${G.hints.length > 1 ? 's' : ''}. Time to guess!`);
      return broadcast();
    }

    if (a.kind === 'guess' && G.phase === 'guessing' && G.order[1 - G.turnIndex] === pid) {
      const g1 = normWord(a.g1), g2 = normWord(a.g2);
      if (!g1) return;
      const guesses = [g1];
      if (g2) {
        if (me.pieces < 1) return sock.emit('actionError', 'Not enough pieces for a 2nd guess.');
        me.pieces -= 1;
        guesses.push(g2);
      }
      const q = getP(G.order[G.turnIndex]);
      const mult = G.round === 2 ? 2 : 1;
      const hit = guesses.some(g => g === q.pickedWord || stemWord(g) === stemWord(q.pickedWord));
      const wordDone = hit || G.attempt >= 3;
      if (hit) {
        me.score += 1 * mult;
        G.lastResult = { guessed: true, guesses, revealedWord: q.pickedWord, headline: `${me.name} cracked it! +${1 * mult} pt${mult > 1 ? 's' : ''}.` };
        addLog(G.lastResult.headline);
      } else {
        const pts = G.attempt * mult;
        q.score += pts;
        G.lastResult = { guessed: false, guesses, revealedWord: wordDone ? q.pickedWord : null, headline: `${me.name} missed! ${q.name} earns +${pts} pt${pts > 1 ? 's' : ''}.` };
        addLog(G.lastResult.headline);
      }
      if (wordDone) {
        G.history.push({ round: G.round, questioner: q.name, guesser: me.name, guessed: hit, word: q.pickedWord, guesses, hints: G.hints.slice() });
      }
      G.phase = 'turn_result';
      return broadcast();
    }

    if (a.kind === 'nextTurn' && G.phase === 'turn_result') {
      const lr = G.lastResult;
      if (lr && !lr.guessed && G.attempt < 3) {
        G.attempt++;
        G.phase = 'hinting';
        addLog(`${getP(G.order[G.turnIndex]).name} moves to Attempt ${G.attempt}/3.`);
      } else if (G.turnIndex === 0) {
        G.turnIndex = 1;
        startTurn();
      } else if (G.round === 1) {
        startRound(2);
      } else {
        G.phase = 'gameover';
        addLog('Match complete! Check the final score.');
      }
      return broadcast();
    }
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Hidden Word (2P) listening on :${PORT} [mode: ${aiMode()}]`));
}
module.exports = { scoreHintAI, localSimilarity, WORD_BANK, ENVELOPES };