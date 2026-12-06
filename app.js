'use strict';
const VERSION='1.2.29', $=id=>document.getElementById(id), main=$('main');
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const cleanPersonName=name=>String(name??'').normalize('NFC').trim().replace(/\s+/g,' ');
const personKey=name=>cleanPersonName(name).toLocaleLowerCase('en-GB');
function uniquePeople(names){
 const people=new Map();
 for(const value of names){
  const name=cleanPersonName(value),key=personKey(name);
  if(name&&!people.has(key))people.set(key,name);
 }
 return [...people.values()];
}
function eventCompanions(event){
 if(event.attendedAlone===true)return [];
 const names=Array.isArray(event.companionNames)&&event.companionNames.join(', ')===event.companions
  ?event.companionNames:String(event.companions??'').split(/[,;&\n]|\s+and\s+/i);
 return uniquePeople(names);
}
function setEventCompanions(event,names){
 event.companionNames=uniquePeople(names);
 event.companions=event.companionNames.join(', ');
}
const companionNote=event=>event.attendedAlone!==true&&event.companions?`With ${event.companions}`:'';
function collectionPeople(){
 return uniquePeople(state.events.flatMap(eventCompanions)).sort((a,b)=>a.localeCompare(b,'en-GB'));
}
const slug=v=>norm(v).replace(/ /g,'-');
const rid=(kind,sport,name)=>`${kind}:${slug(sport)}:${slug(name)}`;
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const split=v=>v.split('|'); const cats=['Programme','Ticket','Match action','Ground','Scoreboard','People','Other memorabilia'];
const statuses={'attended':'Attended','tv':'Watched on TV','planned':'Planning to attend','interested':'Interested','programme':'Programme only','uncertain':'Attendance uncertain'};
const uniq=a=>[...new Set(a)]; const safeUrl=v=>{try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const isYT=v=>{try{return /(^|\.)youtube\.com$|^youtu\.be$/.test(new URL(v).hostname)}catch{return false}};
function initial(){
 const s={schema:1,revision:0,updatedAt:new Date().toISOString(),sports:Object.entries(SPORTS).map(([name,fields])=>({id:rid('sport','',name),name,fields})),teams:[],competitions:[],grounds:[],links:[],events:[],favourites:[]};
 function t(sport,name,meta={}){const id=rid('team',sport,name);if(!s.teams.some(x=>x.id===id))s.teams.push({id,sport,name,...meta});return id}
 for(const [tier,league,clubs] of LEAGUES)for(const name of split(clubs))t('Football',name,{league,tier,season:'2026/27',provisional:['Guernsey','Peacehaven & Telscombe'].includes(name)});
 for(const name of split(FOOTBALL_EXTRA))t('Football',name);for(const name of split(FOOTBALL_NATIONS))t('Football',name,{category:'International'});for(const name of split(CRICKET_COUNTIES))t('Cricket',name,{category:'County'});for(const name of split(CRICKET_NATIONS))t('Cricket',name,{category:'International'});
 for(const name of ['England','Wales','Scotland','Ireland','France','Italy','New Zealand','Australia','South Africa','Argentina','Japan','Leicester Tigers','Northampton Saints','Bath','Bristol Bears','Saracens','Harlequins','Gloucester','Sale Sharks','Exeter Chiefs'])t('Rugby union',name);
 for(const [sport,comps] of Object.entries(COMPETITIONS))for(const name of uniq(comps))s.competitions.push({id:rid('competition',sport,name),sport,name});
 for(const [name,lat,lon,city,team,from,to,sport] of GROUND_SEED){const id=rid('ground',city,name);if(!s.grounds.some(x=>x.id===id))s.grounds.push({id,name,city,lat,lon,approx:true});if(team)s.links.push({id:uid(),teamId:t(sport,team),groundId:id,from,to});}
 s.favourites=[['Football','Aston Villa'],['Football','Solihull Moors'],['Football','Bromsgrove Sporting'],['Football','England'],['Cricket','Worcestershire'],['Cricket','England']].map(([sport,name])=>rid('team',sport,name));
 applyVenueCatalogue(s);applyHistoricFootballDivisions(s);return s;
}
// Apply this expansion once, including when an older backup replaces the catalogue.
function applyVenueCatalogue(collection){
 const version=collection.venueCatalogueVersion||0;
 if(version>=2)return false;
 function addMissing(rows,item,matches){
  const existing=rows.find(row=>row.id===item.id||matches(row,item));
  if(existing)return existing;
  rows.push(item);
  return item;
 }
 const sameSportName=(a,b)=>norm(a.name)===norm(b.name)&&norm(a.sport)===norm(b.sport);
 const groundNames=ground=>[ground.name,...String(ground.aliases||'').split('|')].map(norm).filter(Boolean);
 function addTeam(sport,name,metadata={}){
  const item={id:rid('team',sport,name),sport,name,...metadata};
  return addMissing(collection.teams,item,(a,b)=>sameSportName(a,b)&&teamDivision(a)===teamDivision(b));
 }
 function addVenue(sport,[teamName,name,city,lat,lon,aliases='',from='',to='']){
  const item={id:rid('ground',city,name),name,city,lat,lon,aliases,approx:true};
  const names=groundNames(item);
  const ground=addMissing(collection.grounds,item,(candidate)=>
   (!norm(candidate.city)||norm(candidate.city)===norm(city))&&groundNames(candidate).some(n=>names.includes(n)));
  const team=addTeam(sport,teamName);
  if(!collection.links.some(link=>link.teamId===team.id&&link.groundId===ground.id)){
   collection.links.push({id:rid('venue-link',team.id,ground.id),teamId:team.id,groundId:ground.id,from,to});
  }
 }
 if(version<1){
  for(const [name,{fields,competitions}] of Object.entries(SPORT_CATALOGUE)){
   addMissing(collection.sports,{id:rid('sport','',name),name,fields:[...fields]},(a,b)=>norm(a.name)===norm(b.name));
   for(const competition of competitions){
    addMissing(collection.competitions,{id:rid('competition',name,competition),sport:name,name:competition},sameSportName);
   }
  }
  for(const [sport,venues] of Object.entries(VENUE_CATALOGUE)){
   for(const venue of venues)addVenue(sport,venue);
  }
 }
 for(const [sport,league,clubs] of NORTH_AMERICAN_TEAM_SEED){
  for(const name of split(clubs))addTeam(sport,name,{league});
 }
 addVenue('American football',['Denver Broncos','Empower Field at Mile High','Denver',39.744,-105.020,'Invesco Field at Mile High|Sports Authority Field at Mile High','2001']);
 collection.venueCatalogueVersion=2;
 return true;
}
let state,db,page='home',draft=null,dirty=false,filter={q:'',year:'',sport:'',team:'',status:'',competition:'',person:''},selected=new Set(),mapYear='',mapSport='',mapMode='pins',mapTeam='',mapObj=null,exportSelection=new Set(),exportFilter={year:'',season:'',sport:'',team:'',status:'attended',competition:'',person:''},bookTitle='My Sporting Life',bookStyle='memoir',storageError='',toastTimer,saveQueue=Promise.resolve(),autoTimer,autoRunning=false,autoAgain=false;
let config={auto:false,token:'',endpoint:'',lastCloud:'',lastManual:'',lastCloudRevision:-1,geminiModel:'gemini-2.5-flash',openaiModel:'gpt-5-mini',grounding:false};
try{Object.assign(config,JSON.parse(localStorage.getItem('iwt-config')||'{}'))}catch{};
const researchKeysStorage='iwt-research-keys';
let geminiKey='',youtubeKey='',openaiKey='';
try{
 const keys=JSON.parse(localStorage.getItem(researchKeysStorage)||'{}');
 if(typeof keys?.geminiKey==='string')geminiKey=keys.geminiKey;
 if(typeof keys?.youtubeKey==='string')youtubeKey=keys.youtubeKey;
 if(typeof keys?.openaiKey==='string')openaiKey=keys.openaiKey;
}catch{}
const workerResearchReady=()=>Boolean(config.useWorker&&cloudReady());
const aiEnabled=()=>config.aiEnabled??Boolean(geminiKey.trim()||openaiKey.trim()||workerResearchReady());
const canUseGemini=()=>aiEnabled()&&Boolean(geminiKey.trim()||workerResearchReady());
const canUseChatGPT=()=>aiEnabled()&&Boolean(openaiKey.trim());
function cfg(){try{localStorage.setItem('iwt-config',JSON.stringify(config))}catch{}}
function flash(msg,ms=4000){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,ms)}
function fail(e){console.error(e);flash(e?.message||String(e),7500)}
function openDB(){return new Promise((resolve,reject)=>{let r=indexedDB.open('IWasThereArchive',1);r.onupgradeneeded=()=>r.result.createObjectStore('archive');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function loadCollection(){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('archive','readwrite'),store=tx.objectStore('archive');
  const request=store.get('collection');
  let collection,error;
  request.onsuccess=()=>{
   try{
    collection=request.result;
    if(!collection){collection=initial();store.put(collection,'collection');return}
    if(collection.schema!==1)throw Error('This version does not understand the stored archive.');
    const catalogueChanged=applyVenueCatalogue(collection);
    const divisionsChanged=applyHistoricFootballDivisions(collection);
    const teamsChanged=combineTeamNameVariants(collection);
    if(teamsChanged){
     collection.revision=(collection.revision||0)+1;
     collection.updatedAt=new Date().toISOString();
    }
    if(catalogueChanged||divisionsChanged||teamsChanged)store.put(collection,'collection');
   }catch(err){error=err;tx.abort()}
  };
  tx.oncomplete=()=>resolve(collection);
  tx.onabort=()=>reject(error||tx.error||Error('Could not load this collection.'));
 });
}
function writeState(snapshot){return new Promise((resolve,reject)=>{let t=db.transaction('archive','readwrite');t.objectStore('archive').put(snapshot,'collection');t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Local database write aborted'))})}
async function persist(){state.revision=(state.revision||0)+1;state.updatedAt=new Date().toISOString();const snapshot=structuredCloneSafe(state);const op=saveQueue.catch(()=>{}).then(()=>writeState(snapshot));saveQueue=op;try{await op;storageError='';scheduleAuto()}catch(e){storageError='Could not save to this device. Export a backup now before closing the app.';flash(storageError,9000);throw e}}
const structuredCloneSafe=v=>typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v));
const list=kind=>state[kind]||[];const ref=(kind,id)=>list(kind).find(x=>x.id===id);const name=(kind,id)=>ref(kind,id)?.name||'';
const teamName=id=>teamDisplayName(ref('teams',id));const groundName=id=>name('grounds',id);const compName=id=>name('competitions',id);
function wholeNumber(value){
 const text=String(value??'').trim();
 if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text))return null;
 return text.replace(/,/g,'').replace(/^\+/,'').replace(/^(-?)0+(?=\d)/,'$1').replace(/^-0$/,'0');
}
function equivalentFieldValue(first,second){
 const a=String(first??'').trim(),b=String(second??'').trim();
 return a===b||(wholeNumber(a)!==null&&wholeNumber(a)===wholeNumber(b));
}
function scorerSummary(value){
 const players=new Map();
 const text=String(value).trim();
 const teamLabels=(text.match(/(?:^|[;\n])[^:;,\n]+:/g)||[]).length;
 let detail=teamLabels;
 for(const item of text.replace(/(?:^|[;\n])[^:;,\n]+:/g,';').split(/[;,\n]+/).map(part=>part.trim()).filter(Boolean)){
  const times=[...item.matchAll(/(\d{1,3}(?:\+\d{1,2})?)\s*['’′]/g)].map(match=>match[1]);
  let name=item.replace(/\d{1,3}(?:\+\d{1,2})?\s*['’′]/g,'');
  const markers=name.match(/\b(?:penalty|pen|p|og|own goal)\s*\)?\s*$/i);
  if(markers)name=name.slice(0,markers.index).replace(/\(\s*$/,'');
  const total=name.match(/\s+(?:\(\s*|x\s*)?(\d{1,2})(?:\s+goals?)?\s*\)?\s*$/i);
  if(total)name=name.slice(0,total.index);
  const player=norm(name);
  if(!player||/\d/.test(player)||(total&&times.length))return null;
  const summary=players.get(player)||{count:0,times:new Set()};
  summary.count+=times.length||(total?Number(total[1]):1);
  for(const time of times)summary.times.add(time);
  players.set(player,summary);
  detail+=times.length*3+(markers?1:0);
 }
 return players.size?{players,detail}:null;
}
function preferredScorerList(first,second){
 if(equivalentFieldValue(first,second))return first;
 const a=scorerSummary(first),b=scorerSummary(second);
 if(!a||!b||a.players.size!==b.players.size)return null;
 for(const [name,player] of a.players){
  const other=b.players.get(name);
  if(!other||player.count!==other.count)return null;
 }
 const includesTimes=(larger,smaller)=>[...smaller.players].every(([name,player])=>
  [...player.times].every(time=>larger.players.get(name).times.has(time)));
 const aIncludes=includesTimes(a,b),bIncludes=includesTimes(b,a);
 if(!aIncludes&&!bIncludes)return null;
 return bIncludes&&(!aIncludes||b.detail>a.detail)?second:first;
}
function cleanMergeField(key,value){
 if(key!=='Attendance figure'&&key!=='Goalscorers')return value;
 if(!value)return value;
 const parts=String(value).split(' / ');
 if(key==='Goalscorers'){
  let preferred=parts[0];
  for(const alternative of parts.slice(1)){
   preferred=preferredScorerList(preferred,alternative);
   if(preferred===null)return value;
  }
  return preferred;
 }
 const number=wholeNumber(parts[0]);
 return number!==null&&parts.every(part=>wholeNumber(part)===number)
  ?number.replace(/\B(?=(\d{3})+(?!\d))/g,','):value;
}
const isMatchAwardField=field=>/^(?:(?:player|man|woman)of(?:the)?(?:match|game)|(?:match|game)?mvp|mostvaluableplayer)$/.test(norm(field).replace(/ /g,''));
const planningFieldNames=new Set(['format','round','stage','players','discipline','disciplines','athletes','race','drivers','riders','horses jockeys','bout','boxers']);
const displayEventFields=(e,planning=false)=>Object.entries(e.fields||{}).filter(([key,value])=>key!=='Research status'&&!isMatchAwardField(key)&&value&&(!planning||planningFieldNames.has(norm(key)))).map(([key,value])=>[key,cleanMergeField(key,value)]);
const sportsInDisplayOrder=()=>[...state.sports].sort((a,b)=>Number(norm(a.name)==='other')-Number(norm(b.name)==='other'));
const activeSports=()=>sportsInDisplayOrder().filter(sport=>!sport.removed);
const selectableSports=current=>sportsInDisplayOrder().filter(sport=>!sport.removed||sport.name===current);
function sportsForRecords(current){
 const recorded=new Set(state.events.flatMap(event=>[event.sport,...eventGames(event).map(game=>game.sport)]));
 return sportsInDisplayOrder().filter(sport=>!sport.removed||recorded.has(sport.name)||sport.name===current).map(sport=>sport.name);
}
const competitionRound=/(?:(?:league phase|group stage|group [A-Z])[\s,–—-]+match\s*day\s*\d+|match\s*day\s*\d+|(?:gameweek|matchweek)\s*\d+|round of \d+|round\s+\d+(?:\s+(?:proper|qualifying))?|(?:first|second|third|fourth|fifth|sixth) (?:qualifying )?round(?: proper)?|(?:quarter|semi)[ -]?finals?|final|group stage|league phase|group [A-Z])/.source;
const competitionLeg=/(?:(?:first|second|1st|2nd|[12])\s+leg|leg\s+[12])/.source;
const stageWithLeg=String.raw`${competitionRound}(?:(?:\s*[,;·:–—-]\s*|\s+)${competitionLeg}|\s*\(${competitionLeg}\))?`;
const competitionStagePattern=new RegExp(String.raw`^(.+?)(?:\s+[·–—-]\s*|\s*[,:(]\s*|\s+)(${stageWithLeg}|${competitionLeg})\)?$`,'i');
function splitCompetitionStage(value){
 const name=String(value??'').trim();
 const parts=name.match(competitionStagePattern);
 return parts?{name:parts[1].trim().replace(/[·–—-]\s*$/,'').trim(),stage:parts[2].trim()}:{name,stage:''};
}
const competitionAliases={'english premier league':'premier league','football league cup':'league cup','the fa cup':'fa cup','champions league':'uefa champions league','europa league':'uefa europa league'};
function findCompetition(sport,name,date){
 const key=norm(name);
 const canonical=sport==='Football'?norm(footballDivision(name,date)?.name)||competitionAliases[key]||key:key;
 return canonical&&state.competitions.find(record=>record.sport===sport&&norm(record.name)===canonical);
}
function competitionDetails(e,date=e.date){
 const record=ref('competitions',e.competition);
 const parts=splitCompetitionStage(record?.name);
 const uefaLeague=record?.sport==='Football'&&/^(?:uefa )?(?:champions|europa) league$/.test(norm(parts.name));
 const base=record&&(parts.stage||uefaLeague)&&findCompetition(record.sport,parts.name,date);
 const resolved=base||record;
 const name=resolved?.name||'';
 const division=resolved?.sport==='Football'?footballDivision(name,date):undefined;
 const tier=resolved?.sport==='Football'?division?.tier||englishTopTierByName.get(norm(name)):undefined;
 return {id:base?.id||e.competition||'',name:division?.name||(needsDivisionEra(resolved)?`${name} (era unknown)`:name),tier,stage:String(e.stage||(base?parts.stage:'')).trim()};
}
function setEventCompetition(e,name,stage=''){
 if(name){
  const parts=splitCompetitionStage(name);
  const base=parts.name.replace(/\s+\(era unknown\)$/i,'');
  const label=needsDivisionEra({sport:e.sport,name:base})?base:parts.name;
  e.competition=findCompetition(e.sport,label,e.date)?.id||ensureReference('competitions',e.sport,label);
  if(!stage)stage=parts.stage;
 }
 if(stage)e.stage=stage;
}
const competitionFilterId=competition=>competition.tier?`english-league-tier-${competition.tier}`:competition.id;
function competitionFilters(current){
 const choices=new Map();
 for(const event of state.events)for(const match of [event,...eventGames(event)]){
  const competition=competitionDetails(match,match.date||event.date);
  if(!competition.id||!competition.name)continue;
  const {tier,name}=competition,id=competitionFilterId(competition);
  choices.set(id,{id,tier,name:tier?englishTierLabel(tier):name});
 }
 if(current&&!choices.has(current)){
  const tier=Number(/^english-league-tier-([1-4])$/.exec(current)?.[1]);
  const name=tier?englishTierLabel(tier):compName(current);
  if(name)choices.set(current,{id:current,tier,name});
 }
 return [...choices.values()].sort((a,b)=>(a.tier||Infinity)-(b.tier||Infinity)||a.name.localeCompare(b.name));
}
const sportFields=(s,planning=false)=>(state.sports.find(x=>x.name===s)?.fields||['Details']).filter(field=>norm(field)!=='half time score'&&!isMatchAwardField(field)&&(!planning||planningFieldNames.has(norm(field))));
const parseSportFields=text=>uniq(text.split('\n').map(field=>field.trim()).filter(field=>field&&!isMatchAwardField(field)));
const displayDate=d=>{if(!d)return 'Date unknown';if(/^\d{4}$/.test(d))return d+' · approximate';if(/^\d{4}-\d{2}$/.test(d)){const a=new Date(d+'-01T12:00:00');return a.toLocaleDateString('en-GB',{month:'long',year:'numeric'})+' · approximate'}if(/^\d{4}-\d{2}-\d{2}$/.test(d)){return new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}return d};
const dateValid=d=>!d||(/^\d{4}$/.test(d)&&+d>=1800&&+d<=2200)||(/^\d{4}-\d{2}$/.test(d)&&+d.slice(0,4)>=1800&&+d.slice(0,4)<=2200&&+d.slice(5,7)>=1&&+d.slice(5,7)<=12)||(/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d&&+d.slice(0,4)>=1800&&+d.slice(0,4)<=2200);

function parseDateEntry(value){
 const raw=String(value??'').trim();if(!raw)return '';
 let m=raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
 if(m)return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
 m=raw.match(/^(\d{1,2})[\/.-](\d{4})$/);if(m)return `${m[2]}-${m[1].padStart(2,'0')}`;
 m=raw.match(/^(\d{4})[\/.-](\d{1,2})(?:[\/.-](\d{1,2}))?$/);if(m)return `${m[1]}-${m[2].padStart(2,'0')}${m[3]?'-'+m[3].padStart(2,'0'):''}`;
 m=raw.match(/^(\d{2})(\d{2})(\d{4})$/);if(m)return `${m[3]}-${m[2]}-${m[1]}`;
 return raw;
}
function dateEntry(d){if(!dateValid(d))return d||'';if(d?.length===10)return d.split('-').reverse().join('/');if(d?.length===7)return d.split('-').reverse().join('/');return d||''}
const eventTitle=e=>e.title||[teamName(e.home),teamName(e.away)].filter(Boolean).join(' v ')||`${e.sport||'Sporting'} memory`;
const divisions={men:'Men’s',women:'Women’s'};
const squads={first:'Senior',youth:'Youth',reserves:'Reserves'};
const eventGames=e=>Array.isArray(e.games)?e.games:[];
function unqualifiedTeamName(name){
 const text=String(name??'').trim();
 return text.replace(/\s+(?:women(?:['’]?s)?(?:\s+team)?|ladies)$|\s*\((?:women(?:['’]?s)?|ladies|w)\)$/i,'').trim()||text;
}
function teamDivision(team){
 if(team?.division==='men'||team?.division==='women')return team.division;
 const name=String(team?.name??'').trim();
 return name!==unqualifiedTeamName(name)||/\b(women|womens|ladies|female|wta)\b/.test(norm([name,team?.league,team?.category].join(' ')))?'women':'men';
}
const matchDivision=e=>e.division==='women'||(e.division!=='men'&&[e.home,e.away].some(id=>teamDivision(ref('teams',id))==='women'))?'women':'men';
const matchCategory=e=>(e.division||e.home||e.away)?divisions[matchDivision(e)]:'';
const matchSquad=e=>e.squad==='youth'||e.squad==='reserves'?e.squad:'first';
const squadLabel=e=>matchSquad(e)==='first'?'':squads[matchSquad(e)];
const teamDisplayName=team=>teamDivision(team)==='women'?unqualifiedTeamName(team.name):team?.name||'';
function sameTeamReference(a,b){
 return a.sport===b.sport&&teamDivision(a)===teamDivision(b)&&norm(teamDisplayName(a))===norm(teamDisplayName(b));
}
// Consolidate suffix variants only when there is one plain reference and their metadata agrees.
function combineTeamNameVariants(collection,incomingEvents=[]){
 const groups=new Map(),replacements=new Map();
 for(const team of collection.teams){
  const base=norm(teamDisplayName(team));
  if(!base||teamDivision(team)!=='women')continue;
  const key=JSON.stringify([team.sport,base]);
  const group=groups.get(key)||[];
  group.push(team);
  groups.set(key,group);
 }
 for(const group of groups.values()){
  const plain=group.filter(team=>norm(team.name)===norm(teamDisplayName(team)));
  if(group.length<2||plain.length!==1)continue;
  const [primary]=plain;
  const variants=group.filter(team=>team!==primary);
  const updated={...primary,division:'women'};
  const present=value=>value!==undefined&&value!==null&&value!=='';
  const metadata=variants.flatMap(team=>Object.entries(team)).filter(([key,value])=>
   !['id','name','sport','division','aliases'].includes(key)&&present(value));
  const compatible=metadata.every(([key,value])=>{
   if(present(updated[key]))return JSON.stringify(updated[key])===JSON.stringify(value);
   updated[key]=value;
   return true;
  });
  if(!compatible)continue;
  updated.aliases=uniq([primary.aliases,...variants.flatMap(team=>[team.aliases,team.name])]
   .filter(Boolean).join('|').split('|').map(alias=>alias.trim()).filter(Boolean)).join('|');
  Object.assign(primary,updated);
  for(const team of variants)replacements.set(team.id,primary.id);
 }
 if(!replacements.size)return false;
 const replace=id=>replacements.get(id)||id;
 collection.teams=collection.teams.filter(team=>!replacements.has(team.id));
 collection.favourites=uniq(collection.favourites.map(replace));
 for(const link of collection.links)link.teamId=replace(link.teamId);
 for(const event of [...collection.events,...incomingEvents]){
  for(const match of [event,...eventGames(event)]){
   if(replacements.has(match.home))match.home=replace(match.home);
   if(replacements.has(match.away))match.away=replace(match.away);
   if(Array.isArray(match.participants)&&match.participants.some(id=>replacements.has(id)))match.participants=uniq(match.participants.map(replace));
  }
 }
 return true;
}
const eventTeamIds=e=>[e.home,e.away,...(e.participants||[]),...eventGames(e).flatMap(game=>[game.home,game.away])];
function gameLine(game,sport,eventDate,planning){
 const heading=memoryHeading({...game,sport:game.sport||sport,result:planning?'':game.result});
 const competition=competitionDetails(game,game.date||eventDate);
 return [heading.title,heading.teams,heading.result,game.sport!==sport?game.sport:'',
  divisions[matchDivision(game)],squadLabel(game),game.date&&displayDate(game.date),competition.name,competition.stage].filter(Boolean).join(' · ');
}
function gameDescription(game,sport,eventDate,planning=false){
 return [gameLine(game,sport,eventDate,planning),...displayEventFields(game,planning).map(([name,value])=>`${name}: ${value}`)].join('\n');
}
function hasGameDetails(game){
 return Boolean(game.home||game.away||game.date||game.title?.trim()||game.result?.trim()||
  game.competition||game.stage?.trim()||displayEventFields(game).length);
}
function matchCategoryControls(match,gameId=''){
 const division=matchDivision(match),squad=matchSquad(match);
 const squadId=gameId?`game-${gameId}-squad`:'eSquad';
 return `<div class="pills spaced match-category-controls" role="group" aria-label="Team category">
  ${Object.entries(divisions).map(([key,label])=>`<button type="button" class="pill ${division===key?'active':''}" data-act="match-division" data-id="${esc(gameId)}" data-division="${key}" aria-pressed="${division===key}">${label}</button>`).join('')}
  <span class="squad-picker"><select id="${esc(squadId)}" class="pill squad-select" aria-label="Squad">${Object.entries(squads).map(([key,label])=>`<option value="${key}" ${squad===key?'selected':''}>${label}</option>`).join('')}</select></span>
 </div>`;
}
function wireSquad(match,id){
 const select=$(id);
 select.onchange=()=>{
  match.squad=select.value;
  dirty=true;
  updateLeagueArchiveVisibility(match,select);
  if(researchJob?.match===match){
   researchJob.controller.abort();researchJob=null;renderResearch();
  }
  if(match===draft)dupHint();
 };
}
const openGameCards=new WeakSet();
function renderEventGames(){
 const area=$('eventGames');
 if(!area)return;
 const games=eventGames(draft),planning=future(draft);
 area.innerHTML=games.map((game,index)=>{
  const prefix=`game-${game.id}-`,field=esc(prefix),id=esc(game.id);
  const sport=game.sport||draft.sport,competition=competitionDetails(game,game.date||draft.date);
  const match={...game,sport};
  return `<details class="card" data-game-card="${id}" ${openGameCards.has(game)?'open':''}>
   <summary>Additional match ${index+1}${game.title||game.home||game.away?` · ${esc(eventTitle(match))}`:''}</summary>
   <label for="${field}sport">Sport</label><select id="${field}sport" data-game-field="sport">${selectableSports(sport).map(choice=>`<option ${choice.name===sport?'selected':''}>${esc(choice.name)}</option>`).join('')}</select>
   <label for="${field}date">Date (optional)</label><input id="${field}date" data-game-field="date" value="${esc(dateEntry(game.date))}" placeholder="DD/MM/YYYY">
   ${matchCategoryControls(game,game.id)}
   <div class="grid2">${['home','away'].map((side,i)=>{
    const label=i?'Away / second side':'Home / first side';
    return `<div><label for="${field}${side}">${label}</label>${button(esc(teamName(game[side])||'Choose team / competitor'),'game-pick','secondary full',`id="${field}${side}" data-id="${id}" data-kind="teams" data-field="${side}"`)}</div>`;
   }).join('')}</div>
   <label for="${field}title">Match title (optional)</label><input id="${field}title" data-game-field="title" value="${esc(game.title)}" placeholder="e.g. Women’s singles semi-final">
   <label for="${field}competition">Competition</label>${button(esc(competition.name||'Choose or add competition'),'game-pick','refpick',`id="${field}competition" data-id="${id}" data-kind="competitions" data-field="competition"`)}
   <label for="${field}stage">Stage (optional)</label><input id="${field}stage" data-game-field="stage" value="${esc(competition.stage)}" placeholder="e.g. Matchday 3 or Semi-final">
   ${matchResearchControls(match,game.id)}
   ${planning?'':scoreFields(match,prefix)}
   ${extraMatchFields(match,prefix,planning)}
   ${button('Remove match','game-remove','plain spaced',`data-id="${id}"`)}
  </details>`;
 }).join('');
 for(const game of games){
  const prefix=`game-${game.id}-`;
  const card=$(prefix+'sport').closest('[data-game-card]');
  card.ontoggle=()=>{if(!card.isConnected)return;if(card.open)openGameCards.add(game);else openGameCards.delete(game)};
  wireScoreFields(game,prefix,game.sport||draft.sport);
  wireExtraMatchFields(game,card);
  wireSquad(game,prefix+'squad');
  $(prefix+'sport').onchange=ev=>{
   Object.assign(game,{sport:ev.target.value,home:'',away:'',competition:'',stage:''});
   dirty=true;renderEventGames();$(prefix+'sport').focus();
  };
  card.addEventListener('input',ev=>{
   const field=ev.target.dataset.gameField;
   if(!field||field==='sport')return;
   game[field]=field==='date'?parseDateEntry(ev.target.value):ev.target.value;
   if(field==='date'&&game.competition)$(prefix+'competition').textContent=competitionDetails(game,game.date||draft.date).name;
   dirty=true;
  });
  $(prefix+'date').onblur=ev=>{if(dateValid(game.date))ev.target.value=dateEntry(game.date)};
 }
 renderResearch();
}
function eventTeams(e,separator=' v '){
 const sides=uniq([teamName(e.home),teamName(e.away)].filter(Boolean));
 const others=uniq((Array.isArray(e.participants)?e.participants:[]).map(teamName).filter(name=>name&&!sides.includes(name)));
 return [sides.join(separator),...others].filter(Boolean).join(' · ');
}
function memoryHeading(e){
 const teams=eventTeams(e),title=String(e.title??'').trim(),result=String(e.result??'').trim();
 const home=teamName(e.home),away=teamName(e.away),sides=uniq([home,away].filter(Boolean)).join(' v ');
 const division=matchDivision(e);
 const titleTeam=division==='women'&&(!home||!away)?unqualifiedTeamName(title):title;
 const repeatedTeams=Boolean(title&&(norm(titleTeam)===norm(teams)||(teams===sides&&isTeamOnlyTitle(title,home,away,division))));
 const numeric=usesNumericScores(e.sport);
 const titleScores=numeric?namedNumericScore(title,home,away,division):null;
 const scores=numeric?(result?numericScores(result,home,away,division):titleScores):null;
 const score=scores?.every(value=>value!=='')?scores.join('-'):'';
 if(home&&away&&home!==away&&score&&(!title||repeatedTeams||titleScores)){
  return {title:eventTeams(e,` ${score} `),teams:'',result:''};
 }
 if(division==='women'&&titleScores)return {title:eventTeams(e,` ${titleScores.join('-')} `),teams:'',result};
 if(!title&&teams)return {title:[teams,score||result].filter(Boolean).join(' · '),teams:'',result:''};
 return {title:(repeatedTeams&&division==='women'?teams:title)||eventTitle(e),teams:repeatedTeams||titleScores?'':teams,result:score||result};
}
const attended=e=>e.status==='attended';const future=e=>['planned','interested'].includes(e.status);
const eventDates=e=>Array.isArray(e.attendanceDates)?e.attendanceDates:[];
const eventDayNumbers=e=>Array.isArray(e.attendanceDayNumbers)?e.attendanceDayNumbers:[];
const attendedDays=(e,displayDate=dateEntry)=>[...eventDates(e).map(displayDate),...eventDayNumbers(e).map(day=>`Day ${day}`)];
const eventCount=e=>Math.max(1,eventDates(e).length+eventDayNumbers(e).length);
const attendanceInput=new WeakMap();
const multiDaySports=new Set(['Cricket','Golf','Athletics','Tennis','Motorsport','Cycling','Snooker','Horse racing','Darts','Swimming']);
function tracksAttendanceDays(sport){
 if(multiDaySports.has(sport))return true;
 const record=state.sports.find(candidate=>candidate.name===sport);
 return Boolean(record?.multiDayAttendance||record?.fields?.some(field=>norm(field)==='days of play'));
}
function parseAttendance(value,strict=true){
 const dates=[],numbers=[];
 for(const token of value.split(/[,;&]|\band\b/i).map(part=>part.trim()).filter(Boolean)){
  const day=token.match(/^(?:days?\s+)?([1-9]\d{0,2})$/i);
  if(day){numbers.push(Number(day[1]));continue}
  const date=parseDateEntry(token);
  if(date.length===10&&dateValid(date))dates.push(date);
  else if(strict)return null;
 }
 return {attendanceDates:uniq(dates).sort(),attendanceDayNumbers:uniq(numbers).sort((a,b)=>a-b)};
}
const sorted=es=>[...es].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.updatedAt||'').localeCompare(a.updatedAt||''));
const eventPhoto=e=>(e.photos||[]).find(p=>p.category==='Programme')||(e.photos||[])[0];
const imageTag=(p,cls='',alt='')=>p?.data&&/^data:image\/[a-z0-9.+-]+;base64,/i.test(p.data)?`<img class="${cls}" src="${esc(p.data)}" alt="${esc(alt||p.caption||p.category||'Photograph')}" loading="lazy">`:'';
const backupStatus=()=>`<div class="backupstatus"><span class="dot ${config.lastCloudRevision===state.revision?'ok':''}"></span><div>${config.lastCloudRevision===state.revision?'Private cloud backup up to date':config.lastCloud?'Changes may not yet be backed up':'No automatic backup confirmed'}<br><small>${config.lastCloud?'Cloud: '+esc(new Date(config.lastCloud).toLocaleString('en-GB'))+' · ':''}${config.lastManual?'Last export: '+esc(new Date(config.lastManual).toLocaleDateString('en-GB')):'Export a copy to iCloud Drive'}</small></div></div>`;
function button(label,action,cls='secondary',more=''){return `<button type="button" class="${cls}" data-act="${action}" ${more}>${label}</button>`}
function attachmentHeading(title,label,attributes,actions=''){
 return `<div class="row between attachment-heading"><h2>${esc(title)}</h2><div class="attachment-actions">${actions}<button type="button" class="attachment-add" aria-label="${esc(label)}" ${attributes}><span aria-hidden="true">+</span></button></div></div>`;
}
function nav(p,opts={}){if(page==='add'&&dirty&&!opts.force&&!confirm('Leave this unsaved memory?'))return;if(page==='add')clearWebResearchDraft();researchJob?.controller.abort();researchJob=null;if(page==='export'&&p!=='export')releasePhotoZip();page=p;dirty=false;if(p==='add')draft=opts.draft||newEvent(opts.status);if(p==='export')exportSelection=new Set(state.events.filter(e=>matches(e,exportFilter)).map(e=>e.id));render();window.scrollTo(0,0)}
function render(){if(mapObj){try{mapObj.remove()}catch{}mapObj=null}document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));if(page==='home')home();else if(page==='archive')archive();else if(page==='add')edit();else if(page==='map')grounds();else if(page==='export')exportPage();else if(page==='settings')settings();else if(page==='detail')detail();if(storageError)main.insertAdjacentHTML('afterbegin',`<div class="notice warn">${esc(storageError)}</div>`)}
function memoryCard(e){
 const p=eventPhoto(e),heading=memoryHeading(e),competition=competitionDetails(e);
 const badges=[matchCategory(e),squadLabel(e)].filter(Boolean).map(label=>`<span class="badge team-category-badge" role="img" aria-label="${esc(label)}">${label[0]}</span>`).join('');
 const counts=[[(e.photos||[]).length,'photo'],[(e.videos||[]).length,'video']]
  .filter(([count])=>count).map(([count,label])=>`${count} ${label}${count===1?'':'s'}`).join(' · ');
 return `<button class="memory" data-act="open-event" data-id="${esc(e.id)}">${imageTag(p,'thumb')||'<span class="thumb">'+(future(e)?'▦':'▤')+'</span>'}<span class="grow"><span class="date">${esc(displayDate(e.date))} · ${esc(e.sport)}</span><h3>${esc(heading.title)}</h3><small>${esc([heading.teams,heading.result,groundName(e.venue),competition.name,competition.stage].filter(Boolean).join(' · '))||'Details to add'}</small><span class="row memory-badges"><span class="badge ${future(e)?'planned':''}">${esc(statuses[e.status]||e.status)}</span>${badges}${counts?`<small>${counts}</small>`:''}</span></span><span aria-hidden="true">›</span></button>`;
}
const numberFormat=new Intl.NumberFormat('en-GB');
const showNumber=value=>numberFormat.format(value);
function paginateList(container,more,records,renderItem,batch,onShown=()=>{}){
 let shown=0;
 container.replaceChildren();
 function append(){
  const end=Math.min(shown+batch,records.length);
  container.insertAdjacentHTML('beforeend',records.slice(shown,end).map(renderItem).join(''));
  shown=end;
  more.hidden=shown>=records.length;
  onShown(shown);
 }
 more.onclick=()=>{
  const next=shown;
  append();
  const item=container.children[next];
  const focusable=item?.matches('button')?item:item?.querySelector('button,input');
  focusable?.focus({preventScroll:true});
  item?.scrollIntoView({block:'nearest'});
 };
 append();
}
const quickStartActions=[
 ['Record a match','new-event','primary','M12 5v14M5 12h14'],
 ['Add a programme','scan-new','secondary','M12 6v15m0-15c-3-2-6-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2Z'],
 ['Add a photo','photo-new','secondary','M9 4h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l2-3Zm6.5 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z'],
 ['Plan a matchday','plan-new','secondary','M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm3-2v4m10-4v4M3 10h18']
];
function home(){let es=state.events.filter(attended),memories=state.events.filter(e=>attended(e)||e.status==='tv'),venues=new Set(es.map(e=>e.venue).filter(Boolean)),years=uniq(memories.map(e=>e.date?.slice(0,4)).filter(Boolean)),plans=state.events.filter(future).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));let anniversary=memories.find(e=>e.date?.length===10&&e.date.slice(5)===today().slice(5)&&e.date!==today());main.innerHTML=`<h1>Home</h1><div class="grid2 quick-start" aria-label="Quick start">${quickStartActions.map(([label,action,style,path])=>button(`<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg><span>${label}</span>`,action,style)).join('')}</div><div class="grid3 stats"><div><strong>${showNumber(es.length)}</strong><span>Events attended</span></div><div><strong>${showNumber(venues.size)}</strong><span>Grounds visited</span></div><div><strong>${showNumber(years.length)}</strong><span>Years recorded</span></div></div><h2 class="section-title">Coming up</h2>${plans.length?plans.slice(0,3).map(memoryCard).join(''):'<button type="button" class="empty full upcoming-action" data-act="plan-new"><b>More adventures await</b>＋ Plan a matchday</button>'}<section class="home-latest"><div class="row between"><h2>Latest memories</h2>${memories.length?button('View all','archive','plain'):''}</div>${memories.length?sorted(memories).slice(0,5).map(memoryCard).join(''):'<div class="empty"><b>No memories yet</b>Add a match or event to get started.</div>'}</section>${anniversary?'<h2 class="section-title">On this day</h2>'+memoryCard(anniversary):''}<div class="card"><div class="row between"><h3>Protect your memories</h3>${button('Backup settings','settings','plain')}</div>${backupStatus()}</div>`}
function footballSeason(e){
 const date=e.date;
 if(e.sport!=='Football'||typeof date!=='string'||date.length<7||!dateValid(date))return '';
 const year=+date.slice(0,4),month=+date.slice(5,7);
 return String(month>=7?year:year-1);
}
const seasonLabel=start=>`${start}–${Number(start)+1}`;
function matches(e,f){
 if((f.year&&!e.date?.startsWith(f.year))||(f.season&&footballSeason(e)!==f.season)||(f.sport&&e.sport!==f.sport&&!eventGames(e).some(game=>game.sport===f.sport))||(f.team&&!eventTeamIds(e).includes(f.team))||(f.status&&e.status!==f.status)||(f.competition&&![e,...eventGames(e)].some(match=>competitionFilterId(competitionDetails(match,match.date||e.date))===f.competition)))return false;
 const q=norm(f.q);
 if(f.person&&!eventCompanions(e).some(name=>personKey(name)===f.person))return false;
 if(!q)return true;
 const competition=competitionDetails(e);
 return norm([eventTitle(e),eventTeams(e),eventGames(e).map(game=>gameDescription(game,e.sport,e.date)).join(' '),e.date,e.sport,e.notes,e.result,groundName(e.venue),competition.name,competition.stage,squadLabel(e),competition.tier?englishTierLabel(competition.tier):'',companionNote(e)].join(' ')).includes(q);
}
function options(a,sel,placeholder='All'){return `<option value="">${esc(placeholder)}</option>`+a.map(v=>{let x=typeof v==='string'?{id:v,name:v}:v;return `<option value="${esc(x.id)}" ${x.id===sel?'selected':''}>${esc(x.name)}</option>`}).join('')}
function teamFilters(es){return uniq(es.flatMap(eventTeamIds)).filter(Boolean).map(id=>ref('teams',id)).filter(Boolean)
 .map(team=>({id:team.id,name:`${teamDisplayName(team)} · ${divisions[teamDivision(team)]}`})).sort((a,b)=>a.name.localeCompare(b.name));}
const filterFields=['Year','Sport','Team','Status','Competition','Person'];
const peopleFilterOptions=()=>collectionPeople().map(name=>({id:personKey(name),name}));
function filters(f,prefix,people){let years=uniq(state.events.map(e=>e.date?.slice(0,4)).filter(Boolean)).sort().reverse();return `<div class="grid2"><div><label for="${prefix}Year">Year</label><select id="${prefix}Year">${options(years,f.year,'All years')}</select></div><div><label for="${prefix}Sport">Sport</label><select id="${prefix}Sport">${options(sportsForRecords(f.sport),f.sport,'All sports')}</select></div><div><label for="${prefix}Team">Team / competitor</label><select id="${prefix}Team">${options(teamFilters(state.events),f.team,'All teams')}</select></div><div><label for="${prefix}Status">Attendance</label><select id="${prefix}Status">${options(Object.entries(statuses).map(([id,name])=>({id,name})),f.status,'All records')}</select></div><div><label for="${prefix}Competition">Competition</label><select id="${prefix}Competition">${options(competitionFilters(f.competition),f.competition,'All competitions')}</select></div></div><label for="${prefix}Person">Who you went with</label><select id="${prefix}Person">${options(people,f.person,'All people')}</select>`}
function wireFilters(f,prefix,fn){for(const k of filterFields){let el=$(prefix+k);if(el)el.onchange=()=>{f[k.toLowerCase()]=el.value;fn()}}}
function archive(){
 const people=peopleFilterOptions();
 if(filter.person&&!people.some(person=>person.id===filter.person))filter.person='';
 main.innerHTML=`<div class="row between"><h1>Memories</h1>${button('＋ Add','new-event','primary')}</div><div class="card"><label for="archiveSearch" style="margin-top:0">Find a memory</label><input id="archiveSearch" placeholder="Team, year, ground, memory…" value="${esc(filter.q)}" type="search">${filters(filter,'ar',people)}<div class="row spaced"><button type="button" class="plain" id="showAllMemories">Show all</button>${button('Check for duplicates','duplicates','plain')}</div></div><div id="archiveList"><p id="archiveCount" class="muted" role="status" tabindex="-1"></p><div id="archiveCards"></div><button type="button" class="secondary full spaced paged-more" id="moreMemories" hidden>Load more memories</button></div>`;
 const search=$('archiveSearch'),count=$('archiveCount'),cards=$('archiveCards'),more=$('moreMemories');
 function update(){
  const filtered=Object.values(filter).some(Boolean);
  const results=sorted(filtered?state.events.filter(e=>matches(e,filter)):state.events);
  paginateList(cards,more,results,memoryCard,25,shown=>{
   const total=`${showNumber(results.length)} record${results.length===1?'':'s'}`;
   count.textContent=shown<results.length?`${total} · ${showNumber(shown)} shown`:`${filtered?'Showing':'Showing all'} ${total}`;
  });
  if(!results.length)cards.innerHTML=state.events.length
   ?'<div class="empty"><b>No matching memories</b>Try changing the filters or add a new record.</div>'
   :'<div class="empty"><b>No memories yet</b>Add a match or event to get started.</div>';
 }
 search.oninput=()=>{filter.q=search.value;update()};
 wireFilters(filter,'ar',update);
 $('showAllMemories').onclick=()=>{
  search.value=filter.q='';
  for(const name of filterFields)$('ar'+name).value=filter[name.toLowerCase()]='';
  update();
  count.focus({preventScroll:true});
  count.scrollIntoView({block:'start'});
 };
 update();
}
function newEvent(status='attended'){return {id:uid(),sport:activeSports().find(s=>s.name==='Football')?.name||activeSports()[0]?.name||'Football',date:'',status,title:'',home:'',away:'',participants:[],competition:'',stage:'',venue:'',result:'',fields:{},attendanceDates:[],notes:'',companions:'',photos:[],videos:[],sources:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}}
function refButton(kind,field,label,chosen,selectedName){const v=selectedName??(kind==='teams'?teamName(chosen):name(kind,chosen));return `<button type="button" class="refpick ${v?'':'emptyref'}" data-act="pick" data-kind="${kind}" data-field="${field}" id="pick-${field}">${esc(v||label)}</button>`}
const teamSports=['Football','Cricket','Rugby union','Rugby league','Basketball','Hockey','Baseball','American football','Ice hockey'];
const numericScoreSports=teamSports.filter(sport=>sport!=='Cricket').concat(['Tennis','Snooker','Darts']);
const usesTeamFields=sport=>teamSports.includes(sport)||state.sports.some(s=>s.name===sport&&s.footballStyle);
const scoreFormat=sport=>state.sports.find(s=>s.name===sport)?.scoreFormat
 ||(sport==='Cricket'?'innings':numericScoreSports.includes(sport)||usesTeamFields(sport)?'numeric':'text');
const usesNumericScores=sport=>scoreFormat(sport)==='numeric';
const scoreUnit=sport=>state.sports.find(s=>s.name===sport)?.scoreUnit||({Tennis:'sets',Snooker:'frames',Darts:'legs / sets',Baseball:'runs','Ice hockey':'goals',Basketball:'points','American football':'points'}[sport]||'score');
function namedNumericScore(result,home,away,division){
 const named=String(result??'').match(/^(.+?)\s+(\d+)\s*[-–—−:]\s*(\d+)\s+(.+)$/);
 const key=value=>norm(division==='women'?unqualifiedTeamName(value):value);
 const firstTeam=key(home),secondTeam=key(away);
 if(!named||!firstTeam||!secondTeam||firstTeam===secondTeam)return null;
 const [,first,firstScore,secondScore,second]=named;
 if(key(first)===firstTeam&&key(second)===secondTeam)return [firstScore,secondScore];
 if(key(first)===secondTeam&&key(second)===firstTeam)return [secondScore,firstScore];
 return null;
}
function numericScores(result,home,away,division){
 const plain=String(result??'').match(/^(\d*)\s*[-–—−:]\s*(\d*)$/);
 return plain?plain.slice(1):namedNumericScore(result,home,away,division);
}
function scoreFields(e,prefix='e'){
 const cricket=scoreFormat(e.sport)==='innings';
 const paired=cricket||usesNumericScores(e.sport);
 if(!paired)return `<label for="${esc(prefix)}Result">Result</label><input id="${esc(prefix)}Result" value="${esc(e.result)}" placeholder="e.g. winner or finishing time">`;
 const result=String(e.result??'');
 const scores=cricket
  ? result.match(/^(\d.*?)?\s+[–—-]\s+(\d.*?)?$/)?.slice(1)
  : numericScores(result,teamName(e.home),teamName(e.away),matchDivision(e));
 const [home='',away='']=scores?.map(score=>score?.trim())||[];
 const unit=cricket?'innings':scoreUnit(e.sport);
 const placeholder=cricket?'e.g. 245/8 & 190':'e.g. 2';
 const keyboard=cricket?'text':'numeric';
 return `<div class="grid2 score-pair"><div><label for="${esc(prefix)}HomeScore">${esc(teamName(e.home)||(usesTeamFields(e.sport)?'Home / first team':'First competitor'))} · ${unit}</label><input id="${esc(prefix)}HomeScore" inputmode="${keyboard}" value="${esc(home)}" placeholder="${placeholder}"></div><div><label for="${esc(prefix)}AwayScore">${esc(teamName(e.away)||(usesTeamFields(e.sport)?'Away / other team':'Other competitor'))} · ${unit}</label><input id="${esc(prefix)}AwayScore" inputmode="${keyboard}" value="${esc(away)}" placeholder="${placeholder}"></div></div>${cricket?'<small>Enter runs/wickets for each innings. Use &amp; between innings, and add overs or declarations if known.</small>':''}<label for="${esc(prefix)}Result">Other result (instead of scores)</label><input id="${esc(prefix)}Result" value="${esc(scores?'':e.result)}" placeholder="e.g. ${cricket?'draw or match abandoned':'2–2, won on penalties'}">`;
}
function wireScoreFields(e,prefix='e',sport=e.sport,onChange=()=>{dirty=true}){
 const homeScore=$(prefix+'HomeScore'),awayScore=$(prefix+'AwayScore'),otherResult=$(prefix+'Result');
 if(!otherResult)return;
 otherResult.oninput=()=>{
  if(homeScore){homeScore.value='';awayScore.value=''}
  e.result=otherResult.value;onChange();
 };
 if(homeScore)homeScore.oninput=awayScore.oninput=()=>{
  const home=homeScore.value.trim(),away=awayScore.value.trim();
  otherResult.value='';
  e.result=home||away?home+(scoreFormat(sport)==='innings'?' – ':'–')+away:'';
  onChange();
 };
}
function extraMatchFields(e,prefix,planning){
 return sportFields(e.sport,planning).map((field,index)=>{
  const id=esc(prefix+index);
  return `<label for="${id}">${esc(field)}</label><input id="${id}" data-extra="${esc(field)}" value="${esc(cleanMergeField(field,e.fields?.[field])||'')}">`;
 }).join('');
}
function wireExtraMatchFields(e,container){
 for(const input of container.querySelectorAll('[data-extra]')){
  input.oninput=()=>{(e.fields??={})[input.dataset.extra]=input.value;dirty=true};
 }
}
function edit(){const e=draft,competition=competitionDetails(e);
 if(competition.id!==e.competition){e.competition=competition.id;e.stage=competition.stage}
 const isNew=!state.events.some(x=>x.id===e.id),teamSport=usesTeamFields(e.sport),planning=future(e);
 const heading=planning?(isNew?'Add a plan':'Edit plan'):(isNew?'Add an event':'Edit memory');
 main.innerHTML=`<div class="row between"><h1>${heading}</h1>${button('Cancel','cancel-edit','plain')}</div><form id="eventForm"><section class="card"><h2>Match or event</h2><div class="grid2"><div><label for="eSport">Sport</label><select id="eSport">${selectableSports(e.sport).map(s=>`<option ${s.name===e.sport?'selected':''}>${esc(s.name)}</option>`).join('')}<option value="__new__">＋ Add sport</option></select></div><div><label for="eStatus">Record type</label><select id="eStatus">${Object.entries(statuses).map(([k,v])=>`<option value="${k}" ${k===e.status?'selected':''}>${v}</option>`).join('')}</select></div></div><label for="eDate">Date (or approximate year)</label><div class="searchrow"><input id="eDate" type="text" inputmode="text" autocomplete="off" autocorrect="off" placeholder="DD/MM/YYYY" value="${esc(dateEntry(e.date))}">${button('Today','set-today','secondary')}</div><small>Use DD/MM/YYYY (e.g. 26/05/1982), MM/YYYY or just the year. You can also type eight digits without separators.</small>${matchCategoryControls(e)}${teamSport?`<div class="grid2"><div><label>Home / first team</label>${refButton('teams','home','Choose team',e.home)}</div><div><label>Away / other team</label>${refButton('teams','away','Choose opponent',e.away)}</div></div>`:`<label>Teams / competitors (optional)</label><div class="grid2">${refButton('teams','home','Choose competitor',e.home)}${refButton('teams','away','Choose competitor',e.away)}</div>`}<label for="eTitle">Event title ${teamSport?'(optional)':''}</label><input id="eTitle" value="${esc(e.title)}" placeholder="e.g. FA Cup Final or The Open"><div id="dupHint"></div><label>Competition</label>${refButton('competitions','competition','Choose or add competition',e.competition,competition.name)}<label for="eStage">Stage (optional)</label><input id="eStage" value="${esc(competition.stage)}" placeholder="e.g. Matchday 3 or Semi-final"><label>Ground / venue</label>${refButton('grounds','venue','Choose or add ground',e.venue)}<div id="venueSuggestions" class="pills spaced"></div>${matchResearchControls(e)}${planning?'':scoreFields(e)}<div id="extraFields">${extraMatchFields(e,'extra',planning)}</div>${!planning&&tracksAttendanceDays(e.sport)?`<label for="eDays">Days attended (optional)</label><input id="eDays" value="${esc(attendanceInput.get(e)??attendedDays(e).join(', '))}" placeholder="2 &amp; 3" aria-describedby="eDaysHelp"><small id="eDaysHelp">Separate day numbers or full dates with commas or &amp;. For example, 2, 3 or 01/07/2026 &amp; 03/07/2026.</small>`:''}</section><section class="card"><h2>More matches at this event</h2><div id="eventGames"></div>${button('＋ Add match','game-add','secondary spaced')}</section><section class="card"><h2>${planning?companionPrompt(e):'My memories'}</h2><div id="eCompanionPicker" ${e.attendedAlone===true?'hidden':''}>${planning?'':`<label for="eCompanions">${companionPrompt(e)}</label>`}${companionButton(e)}</div><label class="check"><input id="eAlone" type="checkbox" ${e.attendedAlone===true?'checked':''}> ${planning?'I’m going on my own':'I went on my own'}</label><label for="eNotes">${planning?'Memories so far':'What do you remember?'}</label><textarea id="eNotes" placeholder="${planning?'Travel, tickets or other arrangements':'Tell the story of the day…'}">${esc(e.notes)}</textarea><small>Use your iPhone keyboard’s microphone to dictate if you prefer.</small></section><section class="card">${attachmentHeading('Photographs & memorabilia','Add a photo','id="choosePhotos"')}<p class="muted">Photograph the programme, ticket or anything from the day. Originals are kept.</p><label for="photoCategory">Type of photograph</label><select id="photoCategory">${cats.map(c=>`<option>${c}</option>`).join('')}</select><input id="photosInput" type="file" accept="image/*" multiple hidden><div id="photosGallery"></div><div id="programmeActions"></div><div id="programmeResearch" class="spaced"></div></section>${planning?'':`<section class="card">${attachmentHeading('Video links','Add a video link','data-act="video-add"')}<p class="muted">Find archive footage, then keep links to the correct videos.</p><div class="row spaced">${button('Find YouTube videos','youtube-search','primary')}</div><div id="videoList"></div></section>`}<section class="card">${attachmentHeading('Links','Add a link','data-act="source-add"')}<div id="sourceList"></div></section><div class="formfooter">${button(planning?'Save my plan':'Save my memory','save-event','primary full')}</div></form>`;
 const vals={eDate:'date',eTitle:'title',eStage:'stage',eNotes:'notes'};for(const [id,key] of Object.entries(vals))$(id).oninput=()=>{e[key]=key==='date'?parseDateEntry($(id).value):$(id).value;dirty=true;if(key==='date'){if(e.competition)$('pick-competition').textContent=competitionDetails(e).name;for(const game of eventGames(e))if(game.competition&&!game.date)$(`game-${game.id}-competition`).textContent=competitionDetails(game,e.date).name;}if(key==='date'||key==='title'){suggestGrounds();dupHint()}};
 $('eAlone').onchange=ev=>{
  e.attendedAlone=ev.target.checked;
  $('eCompanionPicker').hidden=e.attendedAlone;
  dirty=true;
 };
 $('choosePhotos').onclick=()=>$('photosInput').click();
 $('photosInput').onchange=ev=>addDraftPhotographs(e,ev.target,$('photoCategory').value);
 wireScoreFields(e);
 wireSquad(e,'eSquad');
 wireExtraMatchFields(e,$('extraFields'));
 $('eDate').onblur=()=>{if(dateValid(e.date))$('eDate').value=dateEntry(e.date)};
 $('eSport').onchange=async()=>{if($('eSport').value==='__new__'){$('eSport').value=e.sport;await addSport(true);return}if(e.sport!==$('eSport').value){e.sport=$('eSport').value;e.home='';e.away='';e.competition='';e.stage='';e.participants=[];dirty=true;edit()}};
 $('eStatus').onchange=ev=>{
  e.status=ev.target.value;dirty=true;
  if(future(e)===planning)return;
  researchJob?.controller.abort();researchJob=null;
  edit();$('eStatus').focus({preventScroll:true});
 };
 const days=$('eDays');
 if(days)days.oninput=()=>{attendanceInput.set(e,days.value);dirty=true};
 $('eventForm').onsubmit=ev=>{ev.preventDefault();saveEvent()};photoGallery();videoList();suggestGrounds();dupHint();renderEventGames();}
function readData(f){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(f)})}
async function hashData(data){if(crypto?.subtle){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}let h=2166136261;for(let i=0;i<data.length;i++)h=Math.imul(h^data.charCodeAt(i),16777619);return data.length+'-'+(h>>>0)}
async function preparePhotographs(input,category){
 const files=[...input.files],photos=[],messages=new Set();
 input.value='';
 for(const file of files){
  if(!file.type.startsWith('image/')){messages.add('Choose a recognised image file.');continue}
  if(file.size>25*1024*1024){messages.add('Image too large (25 MB limit per file).');continue}
  try{
   const data=await readData(file);
   photos.push({id:uid(),category,name:file.name,data,hash:await hashData(data),caption:''});
  }catch(error){console.error(error);messages.add('A photograph could not be read.');}
 }
 return {photos,messages};
}
function newPhotographs(existing,prepared){
 const hashes=new Set(existing.map(photo=>photo.hash).filter(Boolean));
 const originals=new Set(existing.map(photo=>photo.data));
 return prepared.photos.filter(photo=>{
  if(hashes.has(photo.hash)||originals.has(photo.data)){
   prepared.messages.add('This photograph is already attached.');
   return false;
  }
  hashes.add(photo.hash);
  originals.add(photo.data);
  return true;
 });
}
async function addDraftPhotographs(event,input,category){
 const prepared=await preparePhotographs(input,category);
 if(draft!==event||page!=='add')return;
 const additions=newPhotographs(event.photos,prepared);
 if(additions.length){
  event.photos.push(...additions);
  dirty=true;
  photoGallery();dupHint();
 }
 if(prepared.messages.size)flash([...prepared.messages].join(' '));
}
const quickPhotoUploads=new Set();
function chooseQuickPhotographs(input,setCategory){
 modal('Add a photo',`<label for="quickPhotoCategory">Type of photograph</label>
 <select id="quickPhotoCategory">${cats.map(category=>`<option ${category==='Other memorabilia'?'selected':''}>${category}</option>`).join('')}</select>
 <button type="button" id="chooseQuickPhotos" class="primary full spaced">Choose photos</button>`);
 $('chooseQuickPhotos').onclick=()=>{
  const category=$('quickPhotoCategory').value;
  closeModal();
  if(!input.isConnected)return;
  setCategory(category);
  input.click();
 };
}
async function addMemoryPhotographs(id,input,category){
 if(page!=='detail'||detailId!==id||!input.isConnected||!input.files.length||quickPhotoUploads.has(id))return;
 const collection=state;
 const addButton=$('detailAddPhoto'),editButton=main.querySelector('[data-act="edit-event"]');
 quickPhotoUploads.add(id);
 addButton.disabled=true;editButton.disabled=true;
 $('detailPhotoStatus').textContent='Adding photos…';
 try{
  const prepared=await preparePhotographs(input,category);
  const event=state===collection&&state.events.find(memory=>memory.id===id);
  if(!event)return;
  const additions=newPhotographs(event.photos||[],prepared);
  if(additions.length){
   event.photos=[...(event.photos||[]),...additions];
   event.updatedAt=new Date().toISOString();
   try{await persist()}catch(error){console.error(error);return}
   flash([additions.length===1?'Photo added to this memory.':`${additions.length} photos added to this memory.`,...prepared.messages].join(' '));
  }else if(prepared.messages.size){
   flash([...prepared.messages].join(' '));
  }
 }finally{
  quickPhotoUploads.delete(id);
  if(page==='detail'&&detailId===id)render();
 }
}
function programmePhoto(event,provider){
 const openAI=provider==='openai';
 const format=openAI?/^data:(image\/(?:jpe?g|png|webp));base64,/i:/^data:(image\/(?:jpe?g|png|webp|heic|heif));base64,/i;
 for(const photo of event.photos){
  if(photo.category!=='Programme')continue;
  const prefix=photo.data?.match(format);
  if(!prefix)continue;
  const offset=prefix[0].length;
  const size=photo.data.length-offset;
  if(size&&size<=(openAI?48:15)*1024*1024)return {photo,offset,type:prefix[1].toLowerCase().replace('image/jpg','image/jpeg')};
 }
 return null;
}
function renderProgrammeActions(){
 const controls=$('programmeActions');
 if(!controls)return;
 const gemini=canUseGemini(),chatGPT=canUseChatGPT();
 const geminiPhoto=gemini&&programmePhoto(draft,'gemini');
 const openAIPhoto=chatGPT&&programmePhoto(draft,'openai');
 if(researchJob?.photo&&(!draft.photos.includes(researchJob.photo)||researchJob.photo.category!=='Programme')){
  researchJob.controller.abort();
  researchJob=null;
  $('programmeResearch').replaceChildren();
 }
 const choices=[geminiPhoto&&['Gemini','Google','scan-programme'],openAIPhoto&&['ChatGPT','OpenAI','openai-scan-programme']].filter(Boolean);
 if(!choices.length){
  controls.innerHTML=(gemini||chatGPT)&&draft.photos.some(photo=>photo.category==='Programme')?'<p class="muted spaced">Try a smaller JPEG, PNG or WebP programme photo for AI reading.</p>':'';
  return;
 }
 controls.innerHTML=`<div class="row">${choices.map(([label,,action])=>button(`Send programme photo to ${label}`,action,'secondary',researchJob?.busy&&researchJob.action===action?'disabled':'')).join('')}</div><p class="muted spaced">Sends the first compatible programme photo to ${choices.map(([,service])=>service).join(' or ')}.</p>`;
}
function photoGallery(){if(!$('photosGallery'))return;$('photosGallery').innerHTML=draft.photos.length?`<div class="gallery">${draft.photos.map(p=>`<div class="photo">${imageTag(p)||'<div class="thumb">▤</div>'}<small>${esc(p.category)}</small><button type="button" data-act="edit-photo" data-id="${esc(p.id)}">Edit label</button><button type="button" data-act="remove-photo" data-id="${esc(p.id)}">Remove</button></div>`).join('')}</div>`:'<p class="muted spaced">No photographs yet.</p>';renderProgrammeActions()}
function videoList(){
 const videos=$('videoList'),sources=$('sourceList');
 if(videos)videos.innerHTML=`<ul class="links">${draft.videos.map(v=>`<li><a href="${esc(safeUrl(v.url)||'#')}" target="_blank" rel="noopener">${esc(v.title||v.url)}</a> ${button('Remove','video-remove','plain',`data-id="${esc(v.id)}"`)}</li>`).join('')}</ul>`;
 if(sources)sources.innerHTML=draft.sources.length?`<ul class="links">${draft.sources.map((v,index)=>`<li><a href="${esc(safeUrl(v.url)||'#')}" target="_blank" rel="noopener">${esc(v.title||v.url)}</a> ${button('Remove','source-remove','plain',`data-id="${index}"`)}</li>`).join('')}</ul>`:''}
function suggestGrounds(){if(!$('venueSuggestions'))return;const e=draft,yr=+String(e.date||'').slice(0,4);const links=state.links.filter(l=>l.teamId===e.home||l.teamId===e.away).sort((a,b)=>Number(b.teamId===e.home)-Number(a.teamId===e.home));const active=links.filter(l=>!yr||((!l.from||yr>=+l.from)&&(!l.to||yr<=+l.to)));const ids=uniq((active.length?active:links).map(l=>l.groundId));$('venueSuggestions').innerHTML=ids.slice(0,6).map(id=>`<button class="pill" type="button" data-act="suggest-ground" data-id="${esc(id)}">${esc(groundName(id))}</button>`).join('')+(ids.length?'<small>Suggested from team history; confirm the actual venue.</small>':'')}
function pair(e){return [e.home,e.away].filter(Boolean).sort().join('|')}
function dupCandidates(e,events=state.events){return events.filter(x=>x.id!==e.id&&x.sport===e.sport&&matchSquad(x)===matchSquad(e)).map(x=>{let score=0,reasons=[];let exactPhoto=e.photos?.some(p=>p.hash&&x.photos?.some(q=>q.hash===p.hash));if(exactPhoto){score+=8;reasons.push('same photograph')}let p=pair(e),q=pair(x);if(p&&q&&p===q&&e.home&&e.away){score+=5;reasons.push('same teams')}else if(e.title&&x.title&&norm(e.title)===norm(x.title)){score+=4;reasons.push('same event title')}else if(p&&q&&[e.home,e.away].filter(Boolean).some(id=>[x.home,x.away].includes(id))){score+=1;reasons.push('one team matches')}if(e.date&&x.date){if(e.date===x.date&&e.date.length===10){score+=5;reasons.push('same date')}else if(e.date.startsWith(x.date)||x.date.startsWith(e.date)){score+=2;reasons.push('matching approximate date')}else if(e.date.slice(0,4)===x.date.slice(0,4)){score+=1;reasons.push('same year')}else if(!exactPhoto)score-=5}if(e.venue&&e.venue===x.venue){score++;reasons.push('same venue')}if(e.competition&&e.competition===x.competition)score++;return {event:x,score,reasons}}).filter(x=>x.score>=7).sort((a,b)=>b.score-a.score)}
function dupHint(){if(!$('dupHint'))return;const ds=dupCandidates(draft);$('dupHint').innerHTML=ds.length?`<div class="notice warn">Possible existing memory: <b>${esc(eventTitle(ds[0].event))}</b> · ${esc(displayDate(ds[0].event.date))}. We’ll ask before saving.</div>`:''}
function validatedEvent(e){
 if(!dateValid(e.date))throw Error('Enter a valid date as DD/MM/YYYY, MM/YYYY or YYYY.');
 const planning=future(e);
 const attendance=!planning&&tracksAttendanceDays(e.sport)&&attendanceInput.has(e)?parseAttendance(attendanceInput.get(e)):undefined;
 if(attendance===null)throw Error('Enter day numbers or valid full dates, separated by commas or &.');
 if(eventGames(e).some(game=>!dateValid(game.date)||!hasGameDetails(game)))throw Error('Give each additional match teams, a title or a result, and check its date.');
 if(!e.home&&!e.away&&!e.title&&!e.notes&&!e.photos.length&&!e.date&&!eventGames(e).length&&!(planning&&(e.venue||e.competition||e.sources?.length)))throw Error(planning?'Enter at least one detail, photograph or link to save a plan.':'Enter at least one detail or photograph to start a memory.');
 const event=attendance?{...e,...attendance}:e;
 return event.attendedAlone===true?{...event,companions:'',companionNames:[]}:event;
}
async function saveEvent(skipDup=false){try{const event=validatedEvent(draft);const ds=dupCandidates(event);if(ds.length&&!skipDup){duplicateDialog(event,ds);return}await commitEvent(event)}catch(e){fail(e)}}
async function commitEvent(e){for(const match of [e,...eventGames(e)])for(const key of ['Attendance figure','Goalscorers'])if(match.fields?.[key])match.fields[key]=cleanMergeField(key,match.fields[key]);e.updatedAt=new Date().toISOString();e.attendanceDates=uniq(eventDates(e)).sort();
 const pending=draft&&pendingGroundLocations.get(draft);
 const ground=pending?.id===e.venue?ref('grounds',e.venue):null;
 const applyLocation=groundNeedsLocation(ground);
 const previous=applyLocation?{lat:ground.lat,lon:ground.lon,approx:ground.approx}:null;
 if(applyLocation)Object.assign(ground,{lat:pending.lat,lon:pending.lon,approx:true});
 const i=state.events.findIndex(x=>x.id===e.id);if(i>=0)state.events[i]=structuredCloneSafe(e);else state.events.push(structuredCloneSafe(e));
 try{await persist()}catch(error){if(previous)Object.assign(ground,previous);throw error}
 clearWebResearchDraft();dirty=false;closeModal();draft=null;detailId=e.id;page='detail';render();window.scrollTo(0,0);flash(future(e)?'Plan saved on this device.':'Memory saved on this device.');}
function duplicateDialog(e,ds){modal('Possible duplicate',`<p class="muted">Choose an existing record to combine the information, or keep this as a separate event. Nothing is removed without confirmation.</p>${ds.map(d=>`<div class="card"><h3>${esc(eventTitle(d.event))}</h3><p>${esc(displayDate(d.event.date))} · ${esc(statuses[d.event.status])}</p><small>${esc(d.reasons.join(', '))}</small><div class="spaced">${button('Merge into this memory','merge-draft','primary',`data-id="${esc(d.event.id)}"`)}</div></div>`).join('')}${button('Keep as a separate event','save-separate','secondary full')}`)}
function mergeEvents(old,inc){let out=structuredCloneSafe(old),conflicts=[];
 const oldCompetition=competitionDetails(old),incomingCompetition=competitionDetails(inc);
 out.competition=oldCompetition.id;out.stage=oldCompetition.stage;
 inc={...inc,competition:incomingCompetition.id,stage:incomingCompetition.stage};for(const k of ['sport','title','home','away','competition','stage','venue','result']){if(!out[k]&&inc[k])out[k]=inc[k];else if(inc[k]&&out[k]!==inc[k]&&(k!=='result'||!equivalentFieldValue(out[k],inc[k]))&&(k!=='competition'||oldCompetition.name!==incomingCompetition.name))conflicts.push(`${k}: ${['home','away'].includes(k)?teamName(inc[k]):k==='venue'?groundName(inc[k]):k==='competition'?compName(inc[k]):inc[k]}`)}if(!out.date||inc.date?.startsWith(out.date)&&inc.date.length>out.date.length)out.date=inc.date;else if(inc.date&&out.date!==inc.date)conflicts.push('Date: '+inc.date);if(inc.status==='attended'||(inc.status==='tv'&&out.status!=='attended')||(out.status==='interested'&&inc.status==='planned'))out.status=inc.status;else if(inc.status!==out.status)conflicts.push('Other record type: '+statuses[inc.status]);out.fields={...(out.fields||{})};
 if(inc.squad){
  if(!out.squad)out.squad=inc.squad;
  else if(matchSquad(out)!==matchSquad(inc))conflicts.push('Squad: '+squads[matchSquad(inc)]);
 }
 const originalPeople=eventCompanions(out),incomingPeople=eventCompanions(inc);
 if(out.attendedAlone===true){
  if(incomingPeople.length)conflicts.push(companionNote(inc));
 }else if(inc.attendedAlone===true){
  if(originalPeople.length)conflicts.push('On my own');
  else{out.attendedAlone=true;setEventCompanions(out,[])}
 }else{
  const combinedPeople=uniquePeople([...originalPeople,...incomingPeople]);
  if(combinedPeople.length>originalPeople.length)setEventCompanions(out,combinedPeople);
 }
 for(const key of Object.keys(out.fields))out.fields[key]=cleanMergeField(key,out.fields[key]);
 for(const [key,incoming] of Object.entries(inc.fields||{})){
  const current=out.fields[key],value=cleanMergeField(key,incoming);
  if(!current){out.fields[key]=value;continue}
  if(!value||equivalentFieldValue(current,value))continue;
  if(key==='Goalscorers'){
   const preferred=preferredScorerList(current,value);
   if(preferred!==null){out.fields[key]=preferred;continue}
  }
  if(key==='Goalscorers'||key==='Attendance figure')conflicts.push(`${key}: ${value}`);
  else out.fields[key]+=' / '+value;
 }
 out.notes=[out.notes,inc.notes!==out.notes?inc.notes:'',conflicts.length?'Alternative details from merged record:\n'+conflicts.join('\n'):''].filter(Boolean).join('\n\n');out.attendanceDates=uniq([...eventDates(out),...eventDates(inc)]).sort();out.attendanceDayNumbers=uniq([...eventDayNumbers(out),...eventDayNumbers(inc)]).sort((a,b)=>a-b);if(!out.division&&inc.division)out.division=inc.division;if(eventGames(out).length||eventGames(inc).length)out.games=[...new Map([...eventGames(inc),...eventGames(out)].map(game=>[game.id,game])).values()];out.participants=uniq([...(out.participants||[]),...(inc.participants||[])]);out.photos=[...(out.photos||[])];for(const p of inc.photos||[])if(!out.photos.some(q=>q.id===p.id||(p.hash&&p.hash===q.hash)))out.photos.push(p);for(const k of ['videos','sources']){out[k]=[...(out[k]||[])];for(const v of inc[k]||[])if(!out[k].some(q=>q.url===v.url))out[k].push(v)}return out}
let referenceFocusFrame=0;
function keepReferenceInputVisible(){
 if(referenceFocusFrame)return;
 referenceFocusFrame=requestAnimationFrame(()=>{
  referenceFocusFrame=0;
  const overlay=$('overlay'),body=$('modalBody'),field=document.activeElement;
  if(overlay.hidden||!overlay.classList.contains('reference-form')||!body.contains(field)||!field.matches('input,select,textarea'))return;
  const visible=body.getBoundingClientRect(),input=field.getBoundingClientRect();
  if(input.bottom>visible.bottom)body.scrollTop+=input.bottom-visible.bottom+8;
  else if(input.top<visible.top)body.scrollTop+=input.top-visible.top-8;
 });
}
function updateReferenceDialogViewport(){
 const overlay=$('overlay'),viewport=window.visualViewport;
 if(!viewport||overlay.hidden||!overlay.classList.contains('reference-dialog'))return;
 // Mobile Safari can move and shrink the visible viewport while the layout viewport stays put.
 const {offsetTop,offsetLeft,width,height}=viewport;
 overlay.style.setProperty('--reference-top',`${Math.max(0,offsetTop)}px`);
 overlay.style.setProperty('--reference-left',`${Math.max(0,offsetLeft)}px`);
 overlay.style.setProperty('--reference-width',`${width}px`);
 overlay.style.setProperty('--reference-height',`${height}px`);
 if(overlay.classList.contains('reference-form'))keepReferenceInputVisible();
}
window.visualViewport?.addEventListener('resize',updateReferenceDialogViewport);
window.visualViewport?.addEventListener('scroll',updateReferenceDialogViewport);
$('modalBody').addEventListener('focusin',keepReferenceInputVisible);
function modal(title,html,{referenceDialog=''}={}){
 const overlay=$('overlay'),body=$('modalBody');
 $('modalTitle').textContent=title;
 body.onclick=null;body.innerHTML=html;
 overlay.classList.toggle('reference-dialog',Boolean(referenceDialog));
 overlay.classList.toggle('reference-form',referenceDialog==='form');
 overlay.hidden=false;
 if(referenceDialog)updateReferenceDialogViewport();
 overlay.scrollTop=0;overlay.querySelector('.sheet').scrollTop=0;body.scrollTop=0;
 document.body.style.overflow='hidden';
}
function closeModal(){
 const overlay=$('overlay');
 overlay.hidden=true;overlay.classList.remove('reference-dialog','reference-form');
 document.body.style.overflow='';$('modalBody').innerHTML='';
}
const companionPrompt=event=>future(event)?'Who are you planning to go with?':'Who were you with?';
function companionButton(event){
 const names=eventCompanions(event);
 return button(esc(names.join(', ')||'Choose or add people'),'choose-companions',`refpick ${names.length?'':'emptyref'}`,'id="eCompanions" aria-haspopup="dialog"');
}
function chooseCompanions(){
 const event=draft;
 if(event.attendedAlone===true)return;
 const original=eventCompanions(event);
 const chosen=new Map(original.map(name=>[personKey(name),name]));
 const people=new Map(uniquePeople([...original,...collectionPeople()]).map(name=>[personKey(name),name]));
 modal(companionPrompt(event),`<form id="addPersonForm"><label for="companionName">Add someone</label><div class="searchrow"><input id="companionName" type="text" autocomplete="off" placeholder="Name"><button type="submit" class="secondary">Add</button></div></form><div id="companionList" class="pickerlist"></div><button type="button" id="confirmCompanions" class="primary full spaced">Done</button>`);
 const input=$('companionName'),list=$('companionList');
 function draw(){
  list.innerHTML=[...people].sort((a,b)=>a[1].localeCompare(b[1],'en-GB')).map(([key,name])=>`<label class="check" style="padding:4px 10px"><input type="checkbox" value="${esc(key)}" ${chosen.has(key)?'checked':''}> ${esc(name)}</label>`).join('');
  list.hidden=!people.size;
 }
 list.onchange=ev=>{
  const control=ev.target;
  if(control.checked)chosen.set(control.value,people.get(control.value));
  else chosen.delete(control.value);
 };
 function addName(){
  const name=cleanPersonName(input.value);
  if(!name)return;
  const key=personKey(name);
  if(!people.has(key))people.set(key,name);
  chosen.set(key,people.get(key));
  input.value='';draw();
 }
 $('addPersonForm').onsubmit=ev=>{ev.preventDefault();addName()};
 $('confirmCompanions').onclick=()=>{
  addName();
  const names=[...chosen.values()];
  if(names.length!==original.length||names.some(name=>!original.includes(name))){
   setEventCompanions(event,names);
   dirty=true;
  }
  closeModal();
  $('eCompanions').outerHTML=companionButton(event);
  $('eCompanions').focus();
 };
 draw();
}
const footballLeagueTiers=new Map(LEAGUES.map(([tier,name])=>[norm(name),tier]));
const englishTierNames=['English Premier League','Championship','League One','League Two'];
const englishTopTierByName=new Map([
 ['premier league',1],['english premier league',1],['championship',2],['league one',3],['league two',4],
 ['football league championship',2],['football league one',3],['football league two',4],
 ['efl championship',2],['efl league one',3],['efl league two',4]
]);
const englishTierLabel=tier=>`Tier ${tier} · ${englishTierNames[tier-1]}`;
const reusedFootballDivisions=new Map(['First','Second','Third'].map((ordinal,index)=>{
 const name=`Football League ${ordinal} Division`,tier=index+1,number=['One','Two','Three'][index];
 const shorthand=`Division ${number} · Division ${tier}`;
 return [norm(name),[
  {name:`${name} (to 1991–92)`,tier,aliases:`Old ${ordinal} Division · Old ${shorthand}`},
  {name:`${name} (1992–93 to 2003–04)`,tier:tier+1,aliases:shorthand}
 ]];
}));
const historicFootballDivisions=[
 ...[...reusedFootballDivisions.values()].flat(),
 {name:'Football League Third Division North',tier:3,aliases:'Division Three North · Division 3 North'},
 {name:'Football League Third Division South',tier:3,aliases:'Division Three South · Division 3 South'},
 {name:'Football League Fourth Division',tier:4,aliases:'Old Division Four · Division 4'}
];
const historicDivisionByName=new Map(historicFootballDivisions.map(division=>[norm(division.name),division]));
const needsDivisionEra=record=>record?.sport==='Football'&&reusedFootballDivisions.has(norm(record.name));
function footballDivision(name,date,tier){
 const key=norm(name);
 const choices=reusedFootballDivisions.get(key);
 if(!choices)return historicDivisionByName.get(key);
 if(tier)return choices.find(division=>division.tier===tier);
 // A year on its own cannot place a 1992 match on either side of the season change.
 if(!date||date==='1992'||date>='2004-07'||!dateValid(date))return undefined;
 return choices[Number(date>='1992-07')];
}
function applyHistoricFootballDivisions(collection){
 const names=new Set(collection.competitions.filter(record=>record.sport==='Football').map(record=>norm(record.name)));
 const missing=historicFootballDivisions.filter(division=>!names.has(norm(division.name)));
 for(const {name} of missing)collection.competitions.push({id:rid('competition','Football',name),sport:'Football',name});
 return missing.length>0;
}
const historicDivision=record=>record.sport==='Football'?historicDivisionByName.get(norm(record.name)):undefined;
function competitionTier(record){
 if(record.sport!=='Football')return Number.MAX_SAFE_INTEGER;
 const key=norm(record.name);
 const historic=historicDivision(record);
 return footballLeagueTiers.get(key)??englishTopTierByName.get(key)??(historic?historic.tier+.5:Number.MAX_SAFE_INTEGER);
}
function competitionPickerTier(record){
 if(record.sport!=='Football')return '';
 const historic=historicDivision(record);
 if(historic)return englishTierLabel(historic.tier);
 const tier=englishTopTierByName.get(norm(record.name));
 return tier?`Tier ${tier}`:'';
}
function competitionPickerName(record){
 return record.sport==='Football'&&norm(record.name)==='premier league'?'English Premier League':record.name;
}
function picker(kind,field,opts={}){let sport=opts.sport!==undefined?opts.sport:(draft?.sport||''),current=opts.current??draft?.[field]??'',callback=opts.callback||((id)=>{draft[field]=id;dirty=true;closeModal();edit()});let records=list(kind).filter(x=>(kind==='grounds'||!sport||x.sport===sport)&&(kind!=='teams'||!opts.division||teamDivision(x)===opts.division));if(kind==='competitions'&&field==='competition')records=records.filter(x=>!needsDivisionEra(x)&&(x.id===current||competitionDetails({competition:x.id}).id===x.id));let title=kind==='teams'?'team / competitor':kind==='grounds'?'ground':'competition';modal('Select '+title,`<input id="pickerSearch" type="search" placeholder="Search by name${kind==='teams'?', league or nickname':''}…" aria-label="Search ${title}"><div id="pickerResults" class="pickerlist"></div><small id="pickerCount"></small><div class="row spaced">${button('＋ Add new '+title,'picker-new','primary')}${button('Clear selection','picker-clear','plain')}</div>${kind==='grounds'?'<button type="button" class="secondary full spaced" id="morePickerGrounds" hidden>Load more grounds</button>':''}`,{referenceDialog:'list'});const preferred=kind==='grounds'?state.links.filter(l=>l.teamId===draft?.home||l.teamId===draft?.away).map(l=>l.groundId):state.favourites;const selectedCompetition=kind==='competitions'?competitionDetails({competition:current,date:opts.date??draft?.date}).name:'';const more=$('morePickerGrounds'),batch=more?25:100;let visible=batch;
function draw(){let q=norm($('pickerSearch').value);let all=records.filter(r=>!q||norm([kind==='competitions'?competitionPickerName(r):r.name,r.league,r.city,r.aliases,r.category,kind==='competitions'?historicDivision(r)?.aliases:'',kind==='competitions'?competitionPickerTier(r):''].join(' ')).includes(q)).sort((a,b)=>(kind==='competitions'?(competitionTier(a)-competitionTier(b)):Number(preferred.includes(b.id))-Number(preferred.includes(a.id)))||a.name.localeCompare(b.name));$('pickerResults').innerHTML=all.slice(0,visible).map(r=>`<button class="pickitem" type="button" data-pick-id="${esc(r.id)}">${esc(kind==='competitions'?competitionPickerName(r):kind==='teams'?teamDisplayName(r):r.name)}${r.id===current||r.name===selectedCompetition?' ✓':''}${preferred.includes(r.id)?' ★':''}<small>${esc([r.league&&[r.tier&&`Tier ${r.tier}`,r.league,r.season].filter(Boolean).join(' · '),r.city,r.category,kind==='competitions'?competitionPickerTier(r):'',kind==='teams'&&!opts.division?divisions[teamDivision(r)]:'',r.provisional?'Provisional allocation':''].filter(Boolean).join(' · '))}</small></button>`).join('')||'<p class="muted" style="padding:12px">No matches. Add the missing reference.</p>';$('pickerCount').textContent=`${all.length} found${all.length>visible?(more?` · showing ${visible}`:' · type to narrow down'):''}`;if(more)more.hidden=visible>=all.length}
if(more)more.onclick=()=>{visible+=batch;draw()};
$('pickerSearch').oninput=()=>{visible=batch;draw();$('pickerResults').scrollTop=0};$('pickerResults').onclick=ev=>{let b=ev.target.closest('[data-pick-id]');if(b){callback(b.dataset.pickId)}};$('modalBody').querySelector('[data-act="picker-new"]').onclick=ev=>{ev.stopPropagation();referenceEditor(kind,null,sport,callback,$('pickerSearch').value,opts.division)};$('modalBody').querySelector('[data-act="picker-clear"]').onclick=ev=>{ev.stopPropagation();callback('')};draw()}
function referenceEditor(kind,existing,sport,callback,defaultName='',division=''){let item=existing||{id:uid(),sport:sport||'Football',name:defaultName,city:'',lat:'',lon:'',aliases:''};modal(existing?'Edit reference':'Add reference',`<label for="refName">Name</label><input id="refName" value="${esc(item.name)}">${kind!=='grounds'?`<label for="refSport">Sport</label><select id="refSport">${selectableSports(item.sport).map(s=>`<option ${s.name===item.sport?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`:groundLocationFields(item)}<label for="refAliases">Other names / nicknames</label><input id="refAliases" value="${esc(item.aliases||'')}">${kind==='teams'?`<label for="refLeague">League (optional)</label><input id="refLeague" value="${esc(item.league||'')}"><label for="refDivision">Team category</label><select id="refDivision">${Object.entries(divisions).map(([key,label])=>`<option value="${key}" ${(division||teamDivision(item))===key?'selected':''}>${label}</option>`).join('')}</select>`:''}<button id="refSave" class="primary full spaced">Save</button>`,{referenceDialog:'form'});if(kind==='grounds')wireGroundCoordinateLookup();$('refSave').onclick=async()=>{let n=$('refName').value.trim();if(!n){flash('Enter a name.');return}let next={...item,name:n,aliases:$('refAliases').value.trim()};if(kind!=='grounds')next.sport=$('refSport').value;else{next.city=$('refCity').value.trim();next.lat=$('refLat').value===''?null:Number($('refLat').value);next.lon=$('refLon').value===''?null:Number($('refLon').value);if((next.lat===null)!==(next.lon===null)||next.lat!==null&&(!Number.isFinite(next.lat)||Math.abs(next.lat)>90||!Number.isFinite(next.lon)||Math.abs(next.lon)>180)){flash('Enter valid latitude and longitude together.');return}next.approx=false}if(kind==='teams'){next.league=$('refLeague').value.trim();next.division=$('refDivision').value;}if(kind==='competitions'&&needsDivisionEra(next))return flash('Choose the division with the right seasons from the competition list.');let duplicate=list(kind).find(x=>x.id!==next.id&&(kind==='teams'?(!existing||!sameTeamReference(existing,next))&&sameTeamReference(x,next):norm(x.name)===norm(next.name)&&(kind==='grounds'?norm(x.city)===norm(next.city):x.sport===next.sport)));if(duplicate){if(confirm('This reference already exists. Use the existing one?'))callback(duplicate.id);return}if(kind==='teams'&&existing&&existing.sport!==next.sport||kind==='competitions'&&existing&&existing.sport!==next.sport){if(!confirm('Change the sport of this reference? Existing records will still point to it.'))return}const i=list(kind).findIndex(x=>x.id===next.id);if(i>=0)state[kind][i]=next;else state[kind].push(next);try{await persist();callback(next.id)}catch(e){fail(e)}};}
function groundLocationFields(ground){
 return `<label for="refCity">Town / city</label><input id="refCity" value="${esc(ground.city)}">
  <div class="row spaced"><button type="button" class="secondary" id="findGroundCoordinates" aria-controls="groundCoordinateResults">Find coordinates</button>${button('Open map search','map-ground-search','plain')}</div>
  <p id="groundCoordinateStatus" class="muted" role="status"></p>
  <div id="groundCoordinateResults" class="pickerlist" hidden></div>
  <p id="groundCoordinateCredit" class="muted" hidden><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://photon.komoot.io/" target="_blank" rel="noopener">Photon</a></p>
  <div class="grid2"><div><label for="refLat">Latitude</label><input id="refLat" type="number" step="any" value="${esc(ground.lat??'')}"></div><div><label for="refLon">Longitude</label><input id="refLon" type="number" step="any" value="${esc(ground.lon??'')}"></div></div><small>Coordinates are optional.</small>`;
}
function groundCoordinateOptions(data){
 const matches=[];
 const seen=new Set();
 for(const feature of data.features||[]){
  const properties=feature.properties||{},coordinates=feature.geometry?.coordinates;
  const name=typeof properties.name==='string'?properties.name.trim():'';
  if(feature.geometry?.type!=='Point'||!Array.isArray(coordinates)||!name||['place','boundary','highway','railway'].includes(properties.osm_key))continue;
  const [lon,lat]=coordinates;
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue;
  const point=`${lat},${lon}`;
  if(seen.has(point))continue;
  seen.add(point);
  const city=[properties.city,properties.town,properties.village].find(value=>typeof value==='string'&&value.trim())?.trim()||'';
  const address=uniq([properties.street,properties.district,properties.locality,city,properties.state,properties.country].filter(Boolean)).join(', ');
  matches.push({name,address,city,lat,lon});
 }
 return matches;
}
function wireGroundCoordinateLookup(){
 const name=$('refName'),town=$('refCity'),lookup=$('findGroundCoordinates'),results=$('groundCoordinateResults');
 const status=$('groundCoordinateStatus'),credit=$('groundCoordinateCredit');
 let request=null,choices=[];
 function reset(){
  request?.abort();request=null;choices=[];
  results.hidden=true;results.replaceChildren();credit.hidden=true;
  status.textContent='';lookup.disabled=!name.value.trim();
 }
 name.addEventListener('input',reset);town.addEventListener('input',reset);
 lookup.onclick=async()=>{
  if(lookup.disabled)return;
  reset();
  const current=request=new AbortController();
  lookup.disabled=true;status.textContent='Finding grounds…';
  const query=[name.value.trim(),town.value.trim()].filter(Boolean).join(', ');
  const parameters=new URLSearchParams({q:query,limit:'5',lang:'en'});
  const timeout=setTimeout(()=>current.abort(),12000);
  try{
   const response=await fetch(`https://photon.komoot.io/api/?${parameters}`,{signal:current.signal});
   if(!response.ok)throw Error('Ground search failed');
   const data=await response.json();
   if(!lookup.isConnected||request!==current)return;
   choices=groundCoordinateOptions(data);
   status.textContent=choices.length?'Choose the matching ground.':'No matching grounds found. Try adding the town or use the map search.';
   if(!choices.length)return;
   results.innerHTML=choices.map((place,index)=>`<button type="button" class="pickitem" data-coordinate-option="${index}">${esc(place.name)}<small>${esc(place.address)}</small></button>`).join('');
   results.hidden=false;credit.hidden=false;
  }catch(error){
   if(lookup.isConnected&&request===current)status.textContent='Could not find coordinates. Try again or use the map search.';
  }finally{
   clearTimeout(timeout);
   if(request===current){request=null;lookup.disabled=false}
  }
 };
 results.onclick=ev=>{
  const item=ev.target.closest('[data-coordinate-option]');
  if(!item)return;
  const place=choices[Number(item.dataset.coordinateOption)];
  name.value=place.name;
  if(place.city)town.value=place.city;
  $('refLat').value=place.lat;$('refLon').value=place.lon;
  status.textContent=place.city?'Name, town / city and coordinates filled in.':'Name and coordinates filled in.';
 };
 reset();
}
function addSport(forDraft=false){
 const event=forDraft?draft:null;
 const templates=activeSports();
 const defaultTemplate=templates.find(sport=>sport.name==='Football')?.id||'';
 modal('Add a sport',`<label for="sportName">Sport name</label><input id="sportName" placeholder="e.g. Speedway"><label for="sportTemplate">Template</label><select id="sportTemplate">${options(templates,defaultTemplate,'Start from scratch')}</select><label for="sportFields">Fields to record (one per line)</label><textarea id="sportFields"></textarea><label class="check"><input type="checkbox" id="sportTeams"> Use home and away team fields</label><label for="sportScoreFormat">Score format</label><select id="sportScoreFormat"><option value="text">Free-text result</option><option value="numeric">Separate numeric scores</option><option value="innings">Cricket innings (runs / wickets)</option></select><button type="button" class="primary full spaced" id="saveSport">Add sport</button>`,{referenceDialog:'form'});
 const template=$('sportTemplate'),fieldsInput=$('sportFields'),teamsInput=$('sportTeams'),formatInput=$('sportScoreFormat');
 const templateName=()=>templates.find(sport=>sport.id===template.value)?.name;
 function applyTemplate(){
  const name=templateName();
  fieldsInput.value=name?sportFields(name).join('\n'):'';
  teamsInput.checked=Boolean(name&&usesTeamFields(name));
  formatInput.value=name?scoreFormat(name):'text';
 }
 template.onchange=applyTemplate;
 applyTemplate();
 const save=$('saveSport');
 save.onclick=async()=>{
  const name=$('sportName').value.trim();
  if(!name)return flash('Enter a sport name.');
  const existing=state.sports.find(s=>norm(s.name)===norm(name));
  if(existing)return flash(existing.removed?'This sport was removed. Restore it in Settings → Reference library → Sports.':'This sport already exists.');
  const fields=parseSportFields(fieldsInput.value);
  const sport={id:uid(),name,fields,footballStyle:teamsInput.checked,scoreFormat:formatInput.value,scoreUnit:scoreUnit(templateName())};
  if(tracksAttendanceDays(templateName()))sport.multiDayAttendance=true;
  save.disabled=true;
  state.sports.push(sport);
  try{await persist()}catch(error){
   state.sports=state.sports.filter(s=>s.id!==sport.id);
   save.disabled=false;fail(error);return;
  }
  if(!save.isConnected)return;
  closeModal();
  if(event&&draft===event&&page==='add'){
   event.sport=name;event.home='';event.away='';event.competition='';event.stage='';event.participants=[];dirty=true;edit();
  }else if(!event){
   settings();manageSports();
  }
 };
}
let detailId='';function detail(){let e=state.events.find(x=>x.id===detailId);if(!e){nav('archive',{force:true});return}const planning=future(e),heading=memoryHeading(planning?{...e,result:''}:e),competition=competitionDetails(e),addingPhoto=quickPhotoUploads.has(e.id);main.innerHTML=`${button('‹ All memories','archive','plain')}<div class="card detail-summary"><div class="row between"><span class="eyebrow">${esc(e.sport)} · ${esc(displayDate(e.date))}</span><span class="badge ${future(e)?'planned':''}">${esc(statuses[e.status]||e.status)}</span></div><h1 class="detailtitle spaced">${esc(heading.title)}</h1>${heading.teams?`<p>${esc(heading.teams)}</p>`:''}${heading.result?`<div class="bigscore">${esc(heading.result)}</div>`:''}<p class="muted">${esc([matchCategory(e),squadLabel(e),competition.name,competition.stage,groundName(e.venue)].filter(Boolean).join(' · '))}</p>${!planning&&attendedDays(e).length?`<p class="muted">Days attended: ${esc(attendedDays(e).join(', '))}</p>`:''}${displayEventFields(e,planning).map(([k,v])=>`<div class="spaced"><small>${esc(k)}</small><div>${esc(v)}</div></div>`).join('')}<div class="row spaced">${button(planning?'Edit plan':'Edit memory','edit-event','primary',`data-id="${esc(e.id)}" ${addingPhoto?'disabled':''}`)}${future(e)?button('I was there!','mark-attended','secondary',`data-id="${esc(e.id)}"`):''}${future(e)&&e.date?.length===10?button('Add to calendar','calendar-event','secondary',`data-id="${esc(e.id)}"`):''}</div></div>${eventGames(e).length?`<section class="card"><h2>More matches at this event</h2><ul class="links">${eventGames(e).map(game=>`<li><span style="white-space:pre-line">${esc(gameDescription(game,e.sport,e.date,planning))}</span></li>`).join('')}</ul></section>`:''}<section class="card"><h2>${planning?'Memories so far':'My memories'}</h2>${companionNote(e)?`<small>${esc(companionNote(e))}</small>`:''}<p style="white-space:pre-wrap" class="spaced">${esc(e.notes||(planning?'No memories added yet.':'No recollections added yet.'))}</p></section><section class="card">${attachmentHeading('Programme & photographs','Add a photo',`id="detailAddPhoto" ${addingPhoto?'disabled':''}`)}<input id="detailPhotosInput" type="file" accept="image/*" multiple hidden><p id="detailPhotoStatus" class="muted" role="status">${addingPhoto?'Adding photos…':''}</p>${e.photos?.length?e.photos.map(p=>`<figure style="margin:14px 0">${imageTag(p,'detailphoto')||'<p class="muted">This image format is not previewable on this browser; the original is retained.</p>'}<figcaption class="muted">${esc(p.category)}${p.caption?' · '+esc(p.caption):''}</figcaption>${button('Save original','download-photo','plain',`data-id="${esc(p.id)}"`)}</figure>`).join(''):'<p class="muted spaced">No photographs added yet.</p>'}</section>${planning?'':savedLinksSection(e,'videos')}${savedLinksSection(e,'sources')}<div class="row">${button('Delete memory','delete-event','danger',`data-id="${esc(e.id)}"`)}</div>`
 const input=$('detailPhotosInput');
 $('detailAddPhoto').onclick=()=>chooseQuickPhotographs(input,category=>{
  input.onchange=()=>addMemoryPhotographs(e.id,input,category);
 });
 if(!planning)wireSavedLinks(e,'videos');
 wireSavedLinks(e,'sources');
}
function promptAttendedScore(event){
 const entry={...event};
 modal('Add the score',`<form id="quickScoreForm">${scoreFields(entry,'quickScore')}
  <div class="row spaced"><button type="submit" class="primary" id="saveQuickScore" disabled>Save score</button>
  <button type="button" class="secondary" id="skipQuickScore">Skip for now</button></div></form>`,{referenceDialog:'form'});
 const form=$('quickScoreForm'),save=$('saveQuickScore');
 wireScoreFields(entry,'quickScore',event.sport,()=>{
  save.disabled=!entry.result.trim()||entry.result===event.result;
 });
 $('skipQuickScore').onclick=closeModal;
 form.onsubmit=async ev=>{
  ev.preventDefault();
  if(save.disabled||page!=='detail'||detailId!==event.id||!state.events.includes(event))return;
  save.disabled=true;
  const previous={result:event.result,updatedAt:event.updatedAt};
  event.result=entry.result;event.updatedAt=new Date().toISOString();
  const operation=persist(),queued=saveQueue;
  try{await operation}catch{
   if(saveQueue===queued)Object.assign(event,previous);
   save.disabled=false;return;
  }
  if(form.isConnected)closeModal();
  if(page==='detail'&&detailId===event.id)detail();
 };
 $('closeModal').focus({preventScroll:true});
}
async function markAttended(event,control){
 if(!event||!future(event)||control.disabled)return;
 const previous=event.status;
 control.disabled=true;event.status='attended';
 const operation=persist(),queued=saveQueue;
 try{await operation}catch{
  if(saveQueue===queued)event.status=previous;
  control.disabled=false;return;
 }
 if(page!=='detail'||detailId!==event.id||!state.events.includes(event))return;
 detail();
 if($('overlay').hidden)promptAttendedScore(event);
}
function savedLinksSection(event,key){
 const video=key==='videos',links=event[key]||[],label=video?'video links':'links';
 const select=links.length?`<button type="button" class="plain" data-select-links aria-label="Select ${label}" aria-expanded="false">Select</button>`:'';
 const heading=attachmentHeading(video?'Video links':'Links',video?'Add a video link':'Add a link',`data-act="${video?'video-add':'source-add'}" data-id="${esc(event.id)}"`,select);
 const list=links.length?`<ul class="links">${links.map((link,index)=>{
  const name=esc(link.title||link.url);
  return `<li class="saved-link"><label class="link-select-box" hidden><input type="checkbox" data-link-index="${index}" aria-label="Select ${name}"></label><a href="${esc(safeUrl(link.url)||'#')}" target="_blank" rel="noopener">${video?'▶ ':''}${name}</a></li>`;
 }).join('')}</ul><button type="button" class="danger" data-delete-links aria-label="Delete selected ${label}" disabled hidden>Delete selected</button>`:`<p class="muted">${video?'No footage linked yet.':'No links yet.'}</p>`;
 const search=video?`<a class="secondary spaced" href="${esc(ytSearchURL(event))}" target="_blank" rel="noopener">Search YouTube</a>`:'';
 return `<section class="card" id="saved-${key}">${heading}${list}${search}</section>`;
}
function wireSavedLinks(event,key){
 const section=$(`saved-${key}`),select=section.querySelector('[data-select-links]');
 if(!select)return;
 const links=[...event[key]],remove=section.querySelector('[data-delete-links]');
 const checks=[...section.querySelectorAll('[data-link-index]')];
 const label=key==='videos'?'video links':'links';
 let selecting=false;
 select.onclick=()=>{
  selecting=!selecting;
  select.textContent=selecting?'Cancel':'Select';
  select.setAttribute('aria-label',selecting?`Cancel ${label} selection`:`Select ${label}`);
  select.setAttribute('aria-expanded',String(selecting));
  for(const check of checks){check.checked=false;check.parentElement.hidden=!selecting}
  remove.hidden=!selecting;remove.disabled=true;
 };
 for(const check of checks)check.onchange=()=>remove.disabled=!checks.some(input=>input.checked);
 remove.onclick=async()=>{
  if(remove.disabled||!state.events.includes(event))return;
  const selected=new Set(checks.filter(check=>check.checked).map(check=>links[Number(check.dataset.linkIndex)]));
  const original=event[key],remaining=original.filter(link=>!selected.has(link));
  const count=original.length-remaining.length;
  if(!count)return;
  select.disabled=true;remove.disabled=true;
  for(const check of checks)check.disabled=true;
  const oldUpdatedAt=event.updatedAt,updatedAt=new Date().toISOString();
  event[key]=remaining;event.updatedAt=updatedAt;
  const operation=persist(),queued=saveQueue;
  try{
   await operation;
   flash(count===1?'Link deleted.':`${count} links deleted.`);
  }catch(error){
   console.error(error);
   if(saveQueue===queued&&event[key]===remaining){
    event[key]=original;
    if(event.updatedAt===updatedAt)event.updatedAt=oldUpdatedAt;
   }
  }finally{
   if(page==='detail'&&detailId===event.id)render();
  }
 };
}
function calendar(e){let d=e.date.replace(/-/g,''),end=new Date(e.date+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);const icsEsc=v=>String(v||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');download(new Blob([`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//I Was There//EN\r\nBEGIN:VEVENT\r\nUID:${e.id}@iwasthere\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'')}\r\nDTSTART;VALUE=DATE:${d}\r\nDTEND;VALUE=DATE:${end.toISOString().slice(0,10).replace(/-/g,'')}\r\nSUMMARY:${icsEsc(eventTitle(e))}\r\nLOCATION:${icsEsc(groundName(e.venue))}\r\nDESCRIPTION:Check actual match time with the club. Remember to photograph your programme.\r\nBEGIN:VALARM\r\nTRIGGER:-PT9H\r\nACTION:DISPLAY\r\nDESCRIPTION:Matchday\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`],{type:'text/calendar'}),'matchday.ics');flash('Calendar file created. Confirm the time in your calendar.');}
const ukMapBounds=[[49.8,-8.7],[60.9,2.2]];
function grounds(){const view=mapObj?{center:mapObj.getCenter(),zoom:mapObj.getZoom()}:null;const batch=25;let shown=0;let f={year:mapYear,sport:mapSport,team:mapTeam,status:'attended'},es=state.events.filter(e=>matches(e,f)),counts=new Map();for(let e of es){if(e.venue)counts.set(e.venue,(counts.get(e.venue)||0)+eventCount(e))}let gs=[...counts].map(([id,count])=>({...ref('grounds',id),id,count})).sort((a,b)=>b.count-a.count);let locs=gs.filter(g=>g.lat!==null&&g.lon!==null&&Number.isFinite(g.lat)&&Number.isFinite(g.lon)),years=uniq(state.events.filter(attended).map(e=>e.date?.slice(0,4)).filter(Boolean)).sort().reverse();main.innerHTML=`<h1 class="grounds-title">Grounds passport</h1><div class="grid3 stats"><div><strong>${showNumber(gs.length)}</strong><span>Grounds</span></div><div><strong>${showNumber(es.length)}</strong><span>Events</span></div><div><strong>${showNumber([...counts.values()].reduce((a,b)=>a+b,0))}</strong><span>Visits / days</span></div></div><div class="card"><div class="grid2"><div><label for="mapYear" style="margin-top:0">Year</label><select id="mapYear">${options(years,mapYear,'All years')}</select></div><div><label for="mapSport" style="margin-top:0">Sport</label><select id="mapSport">${options(sportsForRecords(mapSport),mapSport,'All sports')}</select></div></div><label for="mapTeam">Team</label><select id="mapTeam">${options(teamFilters(state.events.filter(attended)),mapTeam,'All teams')}</select><div class="pills spaced"><button class="pill ${mapMode==='pins'?'active':''}" data-act="map-mode" data-id="pins">Pins</button><button class="pill ${mapMode==='heat'?'active':''}" data-act="map-mode" data-id="heat">Heat map</button><button class="pill ${mapMode==='frequency'?'active':''}" data-act="map-mode" data-id="frequency">Visit counts</button></div><div id="mapCanvas" class="mapbox spaced" aria-label="Map of grounds visited"></div><div id="mapCaption" class="muted spaced">${locs.length} mapped grounds · ${gs.length-locs.length} need coordinates</div><div id="fitVisitedGrounds" hidden><button type="button" class="plain">Fit visited grounds</button></div></div><h2 class="section-title">Grounds visited</h2>${gs.length?'<div id="visitedGrounds"></div><button type="button" class="secondary full spaced" id="moreVisitedGrounds" hidden>Load more grounds</button>':'<div class="empty"><b>Your passport is empty</b>Record an attended event and select its ground to add it to the map.</div>'}`;
 function loadMore(){
  $('visitedGrounds').insertAdjacentHTML('beforeend',gs.slice(shown,shown+batch).map(g=>`<div class="card"><div class="row between"><h3>${esc(g.name||'Unknown ground')}</h3><strong>${showNumber(g.count)} ${g.count===1?'visit':'visits'}</strong></div>${g.city?`<small>${esc(g.city)}</small>`:''}<div class="row spaced">${button('View memories','ground-memories','plain',`data-id="${esc(g.id)}"`)}${button('Edit location','edit-ground','plain',`data-id="${esc(g.id)}"`)}</div></div>`).join(''));
  shown+=batch;
  $('moreVisitedGrounds').hidden=shown>=gs.length;
 }
 if(gs.length){$('moreVisitedGrounds').onclick=loadMore;loadMore()}
 for(const [id,set] of [['mapYear',v=>mapYear=v],['mapSport',v=>mapSport=v],['mapTeam',v=>mapTeam=v]])$(id).onchange=()=>{set($(id).value);grounds()};drawMap(locs,view);}
function schematic(canvas,locs){if(!locs.length){canvas.innerHTML='<div class="empty" style="height:100%;display:grid;align-content:center"><b>No mapped visits yet</b>Locations appear here once you record a ground.</div>';return}let lats=locs.map(x=>x.lat),lons=locs.map(x=>x.lon),latMin=Math.min(...lats)-.3,latMax=Math.max(...lats)+.3,lonMin=Math.min(...lons)-.4,lonMax=Math.max(...lons)+.4,w=400,h=350;const pos=g=>[30+(g.lon-lonMin)/(lonMax-lonMin)*(w-60),25+(latMax-g.lat)/(latMax-latMin)*(h-50)];canvas.innerHTML=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Coordinate plot of sporting venues"><defs><radialGradient id="heat"><stop offset="0" stop-color="#ba3525" stop-opacity=".8"/><stop offset=".5" stop-color="#e4a33e" stop-opacity=".65"/><stop offset="1" stop-color="#e4a33e" stop-opacity="0"/></radialGradient></defs><rect width="400" height="350" fill="#e8eadf"/>${Array.from({length:5},(_,i)=>`<path d="M30 ${25+i*75} H370 M${30+i*85} 25 V325" stroke="#c6cec1" stroke-dasharray="3 4"/>`).join('')}${locs.map(g=>{let[x,y]=pos(g),r=mapMode==='heat'?Math.min(65,18+Math.sqrt(g.count)*10):mapMode==='frequency'?Math.min(38,5+Math.sqrt(g.count)*5):7;return `<g><circle cx="${x}" cy="${y}" r="${r}" fill="${mapMode==='heat'?'url(#heat)':'#245947'}" fill-opacity="${mapMode==='frequency'?'.65':'1'}"><title>${esc(g.name)} · ${g.count} visits</title></circle><text x="${x+9}" y="${y-8}" font-size="9" fill="#173d32">${esc(g.name.slice(0,22))}</text></g>`}).join('')}<text x="12" y="340" font-size="10" fill="#57665b">Coordinate view · online map loads when available</text></svg>`}
function drawMap(locs,view){
 const canvas=$('mapCanvas');
 if(!canvas)return;
 if(mapObj){mapObj.remove();mapObj=null}
 const caption=$('mapCaption'),fitControl=$('fitVisitedGrounds');
 const showFallback=()=>{
  fitControl.hidden=true;
  schematic(canvas,locs);
  caption.textContent+=locs.length?' · Offline coordinate plot (no base map).':' · Base map unavailable offline.';
 };
 if(!window.L||navigator.onLine===false){showFallback();return}
 const L=window.L;
 const map=mapObj=L.map(canvas,{scrollWheelZoom:false});
 map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
 const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
  maxZoom:19,
  referrerPolicy:'strict-origin-when-cross-origin',
  attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
 });
 let loadedTiles=false;
 layer.on('tileload',()=>{loadedTiles=true});
 layer.once('load',()=>setTimeout(()=>{
  if(loadedTiles||mapObj!==map||$('mapCanvas')!==canvas)return;
  map.remove();
  mapObj=null;
  showFallback();
 },0));
 const bounds=[];
 for(const g of locs){
  const ll=[g.lat,g.lon];bounds.push(ll);
  let marker;
  if(mapMode==='heat'){
   for(let i=4;i>=1;i--)L.circleMarker(ll,{radius:(12+Math.sqrt(g.count)*10)*i/2,color:'none',fillColor:i===1?'#b82320':'#e8ae36',fillOpacity:.14+(4-i)*.1,interactive:false}).addTo(map);
   marker=L.circleMarker(ll,{radius:5,fillColor:'#aa3026',color:'#fff',weight:1,fillOpacity:.9});
  }else marker=L.circleMarker(ll,{radius:mapMode==='frequency'?Math.min(35,6+Math.sqrt(g.count)*5):8,fillColor:'#245947',fillOpacity:.8,color:'#fff',weight:2});
  const popup=document.createElement('div');
  popup.textContent=`${g.name} · ${g.count} visit${g.count===1?'':'s'}`;
  marker.addTo(map).bindPopup(popup);
 }
 if(view)map.setView(view.center,view.zoom);
 else map.fitBounds(ukMapBounds,{padding:[12,12]});
 if(bounds.length){
  fitControl.hidden=false;
  fitControl.querySelector('button').onclick=()=>{
   if(bounds.length===1)map.setView(bounds[0],12);
   else map.fitBounds(bounds,{padding:[25,25],maxZoom:12});
  };
  caption.textContent=`${locs.length} mapped grounds · ${mapMode==='heat'?'Heat shading weighted by visits':'Tap a ground to see visit count'}.`;
 }
 layer.addTo(map);
}
function groundMemories(id){
 const records=state.events.filter(e=>e.venue===id&&attended(e));
 modal(groundName(id)||'Ground memories',records.length?'<div id="groundMemoryCards"></div><button type="button" class="secondary full spaced paged-more" id="moreGroundMemories" hidden>Load more memories</button>':'<p>No memories yet.</p>');
 if(records.length)paginateList($('groundMemoryCards'),$('moreGroundMemories'),records,memoryCard,25);
}
function exportPage(){
 const people=peopleFilterOptions();
 if(exportFilter.person&&!people.some(person=>person.id===exportFilter.person)){
  exportFilter.person='';
  exportSelection=new Set(state.events.filter(e=>matches(e,exportFilter)).map(e=>e.id));
 }
 let es,shown=0;const seasons=uniq(state.events.map(footballSeason).filter(Boolean)).sort().reverse();main.innerHTML=`<h1>Export your collection</h1><p class="sub">Create a memory book, download your photographs, or export a spreadsheet.</p><div class="card"><h2>Choose events</h2>${filters(exportFilter,'ex',people)}<label for="exSeason">Football season</label><select id="exSeason" aria-describedby="exportSeasonHelp">${options(seasons.map(id=>({id,name:seasonLabel(id)})),exportFilter.season,'All seasons')}</select><small id="exportSeasonHelp">July to June. Select a season to show football events dated to at least the month.</small>
 <div class="row spaced">${button('Select all shown','export-all','plain')}${button('Clear selection','export-none','plain')}<button type="button" class="plain" id="deselectWithoutPhotos">Deselect memories without photos</button></div><div id="exportList"></div></div><div class="card"><h2>Create a memory book</h2><label for="bookTitle">Book title</label><input id="bookTitle" value="${esc(bookTitle)}"><label for="bookStyle">Layout</label><select id="bookStyle"><option value="memoir" ${bookStyle==='memoir'?'selected':''}>Memory book · one event per section</option><option value="catalogue" ${bookStyle==='catalogue'?'selected':''}>Programme catalogue · compact layout</option></select><button type="button" class="primary full spaced" id="previewMemoryBook" data-act="preview-book">Preview memory book</button><p class="muted spaced">Preview your selection, then create an actual A4 PDF to save or share. No print dialogue or cloud service required. Not a printer-specific hardback template.</p></div><div class="card"><h2>Photographs</h2><p class="muted spaced">Download the original photographs in folders for each selected event.</p>${button('Create photo ZIP','create-photo-zip','primary full spaced','id="createPhotoZip" disabled')}<p id="photoZipStatus" class="muted spaced" role="status"></p><div id="photoZipActions" class="row spaced" hidden></div></div><div class="card"><h2>Spreadsheet</h2><p class="muted spaced">All selected event details, notes, video links, photo names and sport-specific fields. Use the photo ZIP to download the original files.</p><div class="grid2 spaced">${button('Excel (.xlsx)','xlsx','primary')}${button('CSV','csv','secondary')}</div></div><div class="card"><h2>Complete archive</h2><p class="muted">Back up every record and original photograph, independently of the app.</p>${button('Backup & restore','settings','secondary full spaced')}</div>`;
 function count(){
  let selected=0,photos=0;
  for(const event of es)if(exportSelection.has(event.id)){
   selected++;photos+=event.photos?.length||0;
  }
  $('exportCount').textContent=`${showNumber(selected)} of ${showNumber(es.length)} selected${shown<es.length?` · ${showNumber(shown)} shown`:''}`;
  $('createPhotoZip').disabled=!photos||Boolean(photoZip&&!photoZip.url);
  if(!photoZip)$('photoZipStatus').textContent=`${showNumber(photos)} photograph${photos===1?'':'s'} selected.`;
  $('previewMemoryBook').disabled=!selected;
 }
 $('deselectWithoutPhotos').onclick=()=>{
  for(const event of es)if(!event.photos?.length)exportSelection.delete(event.id);
  for(const input of $('exportCards').querySelectorAll('input[data-export-id]')){
   input.checked=exportSelection.has(input.dataset.exportId);
  }
  releasePhotoZip();
  count();
 };
 function update(){
  releasePhotoZip();
  es=sorted(state.events.filter(e=>matches(e,exportFilter)));
  const list=$('exportList');
  list.innerHTML='<p class="muted" id="exportCount" role="status"></p><div style="max-height:340px;overflow:auto"><div id="exportCards"></div><button type="button" class="secondary full spaced paged-more" id="moreExportEvents" hidden>Load more events</button></div>';
  shown=0;
  const cards=$('exportCards');
  paginateList(cards,$('moreExportEvents'),es,e=>`<label class="check" style="border-bottom:1px solid var(--line);padding:6px 0"><input type="checkbox" data-export-id="${esc(e.id)}" ${exportSelection.has(e.id)?'checked':''}><span>${esc(eventTitle(e))}<br><small>${esc(displayDate(e.date))} · ${esc(e.sport)}</small></span></label>`,50,value=>{shown=value;count()});
  if(!es.length)cards.innerHTML='<p class="muted">No records match your filters.</p>';
  list.onchange=ev=>{
   const id=ev.target.dataset.exportId;
   if(!id)return;
   if(ev.target.checked)exportSelection.add(id);else exportSelection.delete(id);
   releasePhotoZip();
   count();
  };
 }
 const season=$('exSeason'),year=$('exYear'),sport=$('exSport');
 function selectMatching(){
  exportSelection=new Set(state.events.filter(e=>matches(e,exportFilter)).map(e=>e.id));
  update();
 }
 season.disabled=!!exportFilter.sport&&exportFilter.sport!=='Football';
 wireFilters(exportFilter,'ex',selectMatching);
 year.onchange=()=>{
  exportFilter.year=year.value;
  if(year.value)season.value=exportFilter.season='';
  selectMatching();
 };
 sport.onchange=()=>{
  exportFilter.sport=sport.value;
  season.disabled=!!sport.value&&sport.value!=='Football';
  if(season.disabled)season.value=exportFilter.season='';
  selectMatching();
 };
 season.onchange=()=>{
  exportFilter.season=season.value;
  if(season.value)year.value=exportFilter.year='';
  selectMatching();
 };$('bookTitle').oninput=()=>bookTitle=$('bookTitle').value;$('bookStyle').onchange=()=>bookStyle=$('bookStyle').value;update()}
function exportEvents(){let es=state.events.filter(e=>matches(e,exportFilter)&&exportSelection.has(e.id)).sort((a,b)=>(a.date||'').localeCompare(b.date||''));if(!es.length)throw Error('Select at least one event to export.');return es}
let bookRequest=null,bookFile=null,bookUrl=null,bookGeneration=0;
function previewBook(){
 const es=exportEvents();
 releaseBook();
 const title=bookTitle.trim()||'My Sporting Life',dates=es.map(e=>e.date?.slice(0,4)).filter(Boolean),range=exportFilter.season?seasonLabel(exportFilter.season):dates.length?`${dates[0]}${dates[0]===dates[dates.length-1]?'':' – '+dates[dates.length-1]}`:'';const entries=es.map(e=>({e,heading:memoryHeading(e),competition:competitionDetails(e)}));let pages=entries.map(({e,heading,competition},i)=>`<article class="bookpage" ${bookStyle==='catalogue'?'style="break-after:auto;padding:7mm 0;border-bottom:1px solid #dedbd0"':''}><div class="eyebrow">${String(i+1).padStart(3,'0')} · ${esc(e.sport)} · ${esc(displayDate(e.date))}</div><h2>${esc(heading.title)}</h2>${heading.teams?`<p>${esc(heading.teams)}</p>`:''}${heading.result?`<div class="bigscore">${esc(heading.result)}</div>`:''}<p class="muted">${esc([groundName(e.venue),competition.name,competition.stage,statuses[e.status],matchDivision(e)==='women'?divisions.women:'',squadLabel(e)].filter(Boolean).join(' · '))}</p>${attendedDays(e).length?`<p>Days attended: ${esc(attendedDays(e).join(', '))}</p>`:''}${companionNote(e)?`<p>${esc(companionNote(e))}</p>`:''}${displayEventFields(e).map(([k,v])=>`<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('')}${eventGames(e).length?`<h3>More matches at this event</h3><ul>${eventGames(e).map(game=>`<li><span style="white-space:pre-line">${esc(gameDescription(game,e.sport,e.date))}</span></li>`).join('')}</ul>`:''}${e.notes?`<h3 class="spaced">My memories</h3><p>${esc(e.notes)}</p>`:''}${e.photos?.length?`<div class="bookphotos">${e.photos.map(p=>`<figure>${imageTag(p,'','Photograph')||'<p>Original photograph retained in backup.</p>'}</figure>`).join('')}</div>`:''}</article>`);bookRequest={title,range,style:bookStyle,events:entries.map(({e,heading,competition})=>({...heading,sport:e.sport,date:displayDate(e.date),meta:[groundName(e.venue),competition.name,competition.stage,statuses[e.status],matchDivision(e)==='women'?divisions.women:'',squadLabel(e)].filter(Boolean).join(' · '),days:attendedDays(e).join(', '),companions:e.attendedAlone===true?'':e.companions,fields:Object.fromEntries(displayEventFields(e)),games:eventGames(e).map(game=>gameDescription(game,e.sport,e.date)),notes:e.notes,photos:e.photos||[]}))};$('bookPrint').innerHTML=`<div class="booktoolbar"><div class="row">${button('‹ Back to export','close-book','secondary')}${button('Create PDF','create-pdf','primary','id="createPdf"')}</div><div id="pdfStatus" role="status" class="muted">Create a PDF file, then save it to Files or share it. The final A4 page breaks may differ from this screen preview.</div><div class="row" id="pdfActions" hidden></div></div><div class="bookcover"><div class="eyebrow" style="color:#dfc99c">I WAS THERE</div><h1>${esc(title)}</h1><p>${esc(range)}</p><p>${es.length} sporting memories</p></div>${pages.join('')}`;document.body.classList.add('bookpreview');window.scrollTo(0,0)}
async function createBookFile(){
 if(!bookRequest)return;const run=++bookGeneration,req=bookRequest,btn=$('createPdf');btn.disabled=true;btn.textContent='Creating PDF…';$('pdfActions').hidden=true;if(bookUrl)URL.revokeObjectURL(bookUrl);bookUrl=null;bookFile=null;
 try{const r=await IWTBookPDF.generate(req,n=>{if(run===bookGeneration&&$('pdfStatus'))$('pdfStatus').textContent=`Creating PDF · ${n} page${n===1?'':'s'} prepared…`},()=>run!==bookGeneration);if(run!==bookGeneration)return;
 const filename=(req.title.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').trim().slice(0,100)||'My Sporting Life')+'.pdf';
 bookFile=new File([r.blob],filename,{type:'application/pdf'});bookUrl=URL.createObjectURL(bookFile);const a=$('pdfActions');a.innerHTML='';
 const dl=document.createElement('a');dl.className='primary';dl.href=bookUrl;dl.download=filename;dl.textContent='Download PDF';a.append(dl);
 if(navigator.share&&navigator.canShare){let can=false;try{can=navigator.canShare({files:[bookFile]})}catch{}if(can)a.insertAdjacentHTML('beforeend',button('Share / Save to Files','share-pdf','secondary'))}
 const view=document.createElement('a');view.className='secondary';view.href=bookUrl;view.target='_blank';view.rel='noopener';view.textContent='Open PDF';a.append(view);a.hidden=false;
 $('pdfStatus').textContent=`PDF ready · ${r.pages} pages · ${(bookFile.size/1048576).toFixed(1)} MB. On iPhone, Share / Save to Files or Download PDF.${r.unreadable?' '+r.unreadable+' photograph(s) could not be rendered; the originals are still in your archive.':''}`;
 }catch(e){if(run===bookGeneration){$('pdfStatus').textContent='Could not create PDF: '+(e.message||e)+'. Try selecting fewer events.';fail(e)}}finally{if(run===bookGeneration){btn.disabled=false;btn.textContent=bookFile?'Recreate PDF':'Create PDF'}}
}
async function shareBookFile(){if(!bookFile)return;try{await navigator.share({files:[bookFile],title:bookRequest?.title||'My Sporting Life'})}catch(e){if(e.name!=='AbortError')flash('Sharing was unavailable. Use Download PDF or Open PDF instead.',7500)}}
function releaseBook(){bookGeneration++;if(bookUrl)URL.revokeObjectURL(bookUrl);bookUrl=null;bookFile=null;bookRequest=null;}
function closeBook(){releaseBook();document.body.classList.remove('bookpreview');$('bookPrint').innerHTML='';window.scrollTo(0,0)}
const csvHead=['Event ID','Sport','Date','Attendance status','Title','Home / first team','Away / second team','Competition','Ground','Town','Latitude','Longitude','Result','Attendance dates','Companions','Memories','Sport-specific details','Programme and photo filenames','Video links','Links','Team category','Additional matches','Stage','On my own','Squad'];
function eventRows(es){return es.map(e=>[e.id,e.sport,e.date,statuses[e.status],e.title,teamName(e.home),teamName(e.away),competitionDetails(e).name,groundName(e.venue),ref('grounds',e.venue)?.city,ref('grounds',e.venue)?.lat,ref('grounds',e.venue)?.lon,e.result,attendedDays(e,date=>date).join('; '),e.attendedAlone===true?'':e.companions,e.notes,displayEventFields(e).map(([k,v])=>`${k}: ${v}`).join('\n'),(e.photos||[]).map(p=>`${p.category}: ${p.name}`).join('\n'),(e.videos||[]).map(v=>v.url).join('\n'),(e.sources||[]).map(v=>v.url).join('\n'),divisions[matchDivision(e)],eventGames(e).map(game=>gameDescription(game,e.sport,e.date)).join('\n'),competitionDetails(e).stage,e.attendedAlone===true?'Yes':'',squadLabel(e)])}
function csvCell(v){let s=String(v??'');if(/^[\t\r\n ]*[=+\-@]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function download(blob,filename){let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function csvExport(){download(new Blob(['\ufeff'+[csvHead,...eventRows(exportEvents())].map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'I-Was-There-'+today()+'.csv');flash('Spreadsheet exported.')}
const encoder=new TextEncoder();
const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(data){
 let crc=0xffffffff;
 for(let i=0;i<data.length;i++)crc=crcTable[(crc^data[i])&255]^(crc>>>8);
 return (crc^0xffffffff)>>>0;
}
// Stored ZIP entries retain original image bytes. Each entry becomes a Blob before the next image is read.
function createZip(){
 const parts=[],directory=[];
 let offset=0,directorySize=0;
 function header(size,fields){
  const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);
  for(const [position,width,value] of fields)view[width===2?'setUint16':'setUint32'](position,value,true);
  return bytes;
 }
 function add(filename,value){
  const name=encoder.encode(filename),data=typeof value==='string'?encoder.encode(value):value;
  const entrySize=30+name.length+data.length,centralSize=46+name.length;
  if(name.length>0xffff||parts.length>=0xffff||offset+entrySize+directorySize+centralSize+22>0xffffffff){
   throw Error('This selection is too large for one ZIP. Select fewer events and try again.');
  }
  const crc=crc32(data);
  const local=header(30,[[0,4,0x04034b50],[4,2,20],[6,2,0x800],[12,2,0x21],[14,4,crc],[18,4,data.length],[22,4,data.length],[26,2,name.length]]);
  const central=header(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[8,2,0x800],[14,2,0x21],[16,4,crc],[20,4,data.length],[24,4,data.length],[28,2,name.length],[42,4,offset]]);
  parts.push(new Blob([local,name,data]));
  directory.push(central,name);
  directorySize+=centralSize;
  offset+=entrySize;
 }
 function finish(){
  const count=parts.length;
  const end=header(22,[[0,4,0x06054b50],[8,2,count],[10,2,count],[12,4,directorySize],[16,4,offset]]);
  return new Blob([...parts,...directory,end],{type:'application/zip'});
 }
 return {add,finish};
}
function zipFiles(files){
 const zip=createZip();
 for(const [name,value] of Object.entries(files))zip.add(name,value);
 return zip.finish();
}
let photoZip=null;
function releasePhotoZip(){
 if(photoZip?.url)URL.revokeObjectURL(photoZip.url);
 photoZip=null;
 const actions=$('photoZipActions');
 if(actions){actions.hidden=true;actions.replaceChildren()}
}
function zipName(value,fallback){
 const clean=String(value??'').replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,'-').trim().replace(/^\.+|[. ]+$/g,'');
 return clean||fallback;
}
function photoZipName(photo,index,subtype){
 const name=zipName(photo.name,'Photograph');
 const extension=name.match(/\.[a-z0-9]{1,10}$/i)?.[0];
 const suffix=extension||'.'+(subtype==='jpeg'?'jpg':subtype.replace(/^x-/,'').split(/[.+]/)[0]||'image');
 const base=extension?name.slice(0,-extension.length):name;
 return `${String(index+1).padStart(2,'0')} - ${base.slice(0,100)}${suffix}`;
}
async function createPhotoZip(){
 const control=$('createPhotoZip');
 if(!control||control.disabled)return;
 const events=exportEvents().filter(event=>event.photos?.length);
 const total=events.reduce((count,event)=>count+event.photos.length,0);
 if(!total)return;
 releasePhotoZip();
 const job=photoZip={url:'',file:null};
 const status=$('photoZipStatus'),actions=$('photoZipActions');
 control.disabled=true;
 status.textContent='Creating photo ZIP…';
 try{
  const zip=createZip();
  let added=0;
  for(const [eventIndex,event] of events.entries()){
   const folder=`${String(eventIndex+1).padStart(3,'0')} - ${zipName(event.date,'Undated')} - ${zipName(eventTitle(event),'Memory').slice(0,100)}`;
   for(const [photoIndex,photo] of event.photos.entries()){
    const format=/^data:image\/([a-z0-9.+-]+);base64,/i.exec(photo.data||'');
    if(!format)throw Error('An original photograph could not be read.');
    const response=await fetch(photo.data);
    const data=new Uint8Array(await response.arrayBuffer());
    if(photoZip!==job)return;
    if(!response.ok||!data.length)throw Error('An original photograph could not be read.');
    zip.add(folder+'/'+photoZipName(photo,photoIndex,format[1].toLowerCase()),data);
    added++;
    if(added%10===0)status.textContent=`Creating photo ZIP · ${showNumber(added)} of ${showNumber(total)} photographs…`;
   }
  }
  const blob=zip.finish(),filename='I-Was-There-photos-'+today()+'.zip';
  job.url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.className='primary';link.href=job.url;link.download=filename;link.textContent='Download ZIP';
  actions.append(link);
  if(typeof File==='function'&&navigator.share&&navigator.canShare){
   try{
    const file=new File([blob],filename,{type:blob.type});
    if(navigator.canShare({files:[file]})){
     job.file=file;
     actions.insertAdjacentHTML('beforeend',button('Share / Save to Files','share-photo-zip'));
    }
   }catch{}
  }
  actions.hidden=false;
  status.textContent=`ZIP ready · ${showNumber(total)} original photograph${total===1?'':'s'}.`;
 }catch(error){
  if(photoZip!==job)return;
  releasePhotoZip();
  status.textContent=error instanceof TypeError?'An original photograph could not be read.':error.message;
  control.disabled=false;
 }finally{
  if(photoZip===job)control.disabled=false;
 }
}
async function sharePhotoZip(){
 const file=photoZip?.file;
 if(!file)return;
 try{await navigator.share({files:[file],title:'I Was There photographs'})}catch(error){
  if(error.name!=='AbortError')flash('Sharing was unavailable. Use Download ZIP to save the file.');
 }
}
function xesc(v){return esc(String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')).replace(/&#39;/g,'&apos;')}
function colName(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
function workbook(sheets){const hdr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';let files={},ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pr='http://schemas.openxmlformats.org/package/2006/relationships';files['[Content_Types].xml']=hdr+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;files['_rels/.rels']=hdr+`<Relationships xmlns="${pr}"><Relationship Id="rId1" Type="${rels}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;files['xl/workbook.xml']=hdr+`<workbook xmlns="${ns}" xmlns:r="${rels}"><sheets>${sheets.map((s,i)=>`<sheet name="${xesc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`;files['xl/_rels/workbook.xml.rels']=hdr+`<Relationships xmlns="${pr}">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${rels}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${rels}/styles" Target="styles.xml"/></Relationships>`;files['xl/styles.xml']=hdr+`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173D32"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;for(const [i,s] of sheets.entries()){let rows=s.rows,n=s.rows[0].length;files[`xl/worksheets/sheet${i+1}.xml`]=hdr+`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${rows[0].map((h,c)=>`<col min="${c+1}" max="${c+1}" width="${/Memor|details|links|sources|filenames/i.test(h)?42:Math.max(14,Math.min(30,h.length+6))}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r,j)=>`<row r="${j+1}">${r.map((v,k)=>`<c r="${colName(k)}${j+1}" ${j===0?'s="1"':''} t="inlineStr"><is><t xml:space="preserve">${xesc(String(v??'').slice(0,32767))}</t></is></c>`).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${colName(n-1)}${rows.length}"/></worksheet>`}return zipFiles(files)}
function xlsxExport(){let es=exportEvents(),groundIds=uniq(es.map(e=>e.venue).filter(Boolean)),teamIds=uniq(es.flatMap(e=>[e.home,e.away]).filter(Boolean)),photos=es.flatMap(e=>(e.photos||[]).map(p=>[e.id,eventTitle(e),p.category,p.name,p.caption])),videos=es.flatMap(e=>(e.videos||[]).map(v=>[e.id,eventTitle(e),v.title,v.url]));let sheets=[{name:'Events',rows:[csvHead,...eventRows(es)]},{name:'Grounds',rows:[['Ground ID','Name','Town','Latitude','Longitude'],...groundIds.map(id=>{let g=ref('grounds',id)||{};return [id,g.name,g.city,g.lat,g.lon]})]},{name:'Teams',rows:[['Team ID','Name','Sport','League'],...teamIds.map(id=>{let t=ref('teams',id)||{};return [id,t.name,t.sport,t.league]})]},{name:'Photos',rows:[['Event ID','Event','Category','Original filename','Caption'],...photos]},{name:'Videos',rows:[['Event ID','Event','Title','URL'],...videos]}];download(workbook(sheets),'I-Was-There-'+today()+'.xlsx');flash('Excel workbook exported.')}
function archivePayload(){return {format:'IWasThereArchive',version:1,appVersion:VERSION,exportedAt:new Date().toISOString(),collection:structuredCloneSafe(state)}}
async function exportBackup(){await saveQueue.catch(()=>{});let filename='I-Was-There-backup-'+new Date().toISOString().slice(0,19).replace(/:/g,'-')+'.json',blob=new Blob([JSON.stringify(archivePayload())],{type:'application/json'});let shared=false;if(typeof File!=='undefined'&&navigator.share&&navigator.canShare){let file=new File([blob],filename,{type:'application/json'});if(navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'I Was There backup'});shared=true}catch(e){if(e.name==='AbortError')return;}}}if(!shared)download(blob,filename);config.lastManual=new Date().toISOString();cfg();if(page==='settings')settings();flash('Backup exported. Choose iCloud Drive / I Was There in Files. Confirm that the file exists.');}
function validateArchive(a){if(a?.format!=='IWasThereArchive'||a.version!==1||!a.collection)throw Error('This is not a supported I Was There backup.');let s=a.collection;for(let k of ['sports','teams','competitions','grounds','links','events','favourites'])if(!Array.isArray(s[k]))throw Error('Backup is incomplete: '+k);for(let k of ['sports','teams','competitions','grounds','links','events']){if(s[k].some(x=>!x||typeof x.id!=='string')||new Set(s[k].map(x=>x.id)).size!==s[k].length)throw Error('Backup has invalid or duplicate '+k+' IDs.')}for(const e of s.events){if(typeof e.sport!=='string'||!Array.isArray(e.photos)||!Array.isArray(e.videos)||!Array.isArray(e.sources)||typeof e.fields!=='object'||!e.fields||!dateValid(e.date)||eventDates(e).some(d=>typeof d!=='string'||d.length!==10||!dateValid(d)))throw Error('Invalid event in backup.');if(e.attendanceDayNumbers!==undefined&&(!Array.isArray(e.attendanceDayNumbers)||e.attendanceDayNumbers.some(day=>!Number.isInteger(day)||day<1||day>999)))throw Error('Invalid attendance day numbers in backup.');if(e.games!==undefined&&(!Array.isArray(e.games)||e.games.some(game=>!game||['id','title','home','away','date','result'].some(key=>typeof game[key]!=='string')||!dateValid(game.date)||['sport','competition','stage'].some(key=>game[key]!==undefined&&typeof game[key]!=='string')||(game.fields!==undefined&&(!game.fields||typeof game.fields!=='object'||Array.isArray(game.fields))))))throw Error('Invalid additional match in backup.');if(e.photos.some(p=>typeof p.data!=='string'||!/^data:image\/[a-z0-9.+-]+;base64,/i.test(p.data)))throw Error('Invalid photo in backup.')}return s}
function restoredState(incoming,merge){
 if(!merge){
  const replacement={...structuredCloneSafe(incoming),revision:Math.max(state.revision||0,incoming.revision||0)};
  combineTeamNameVariants(replacement);
  return replacement;
 }
 const out=structuredCloneSafe(state);
 for(const k of ['sports','teams','competitions','grounds','links'])for(const x of incoming[k])if(!out[k].some(y=>y.id===x.id))out[k].push(x);
 out.favourites=uniq([...out.favourites,...incoming.favourites]);
 combineTeamNameVariants(out,incoming.events);
 for(const event of incoming.events){
  const index=out.events.findIndex(current=>current.id===event.id);
  if(index<0)out.events.push(event);
  else out.events[index]=mergeEvents(out.events[index],event);
 }
 out.revision=Math.max(state.revision||0,incoming.revision||0);
 return out;
}
async function offerRestore(a){let incoming=validateArchive(a);modal('Restore a collection',`<div class="notice">Backup contains ${incoming.events.length} events and ${incoming.events.reduce((n,e)=>n+e.photos.length,0)} photographs. Exported ${esc(a.exportedAt||'date unknown')}.</div><p class="muted">Merge preserves your existing records and combines matching IDs. You can review similar matches afterwards. Replace removes your current collection, so make a separate backup first.</p><div class="stack spaced"><button class="primary" id="restoreMerge">Merge with this device</button><button class="danger" id="restoreReplace">Replace this device’s collection</button></div>`);const go=async merge=>{if(!merge&&!confirm('Replace all records on this device? Your existing cloud backup will not be changed until you explicitly back up again.'))return;let before=state;try{state=restoredState(incoming,merge);applyVenueCatalogue(state);applyHistoricFootballDivisions(state);config.auto=false;cfg();await persist();closeModal();nav('home',{force:true});flash('Collection restored. Review duplicates and re-enable auto backup when ready.')}catch(e){state=before;fail(e)}};$('restoreMerge').onclick=()=>go(true);$('restoreReplace').onclick=()=>go(false)}
function cloudURL(){let base=config.endpoint.trim();if(!base&&/^https?:$/.test(location.protocol))base=location.origin+location.pathname.replace(/[^/]*$/,'');if(!base)return '';try{const u=new URL(base,location.href);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))return '';return u.href.replace(/\/$/,'')+'/api/backup'}catch{return ''}}
function cloudReady(){return !!(config.token&&cloudURL())}
function scheduleAuto(){if(!config.auto||!cloudReady())return;clearTimeout(autoTimer);autoTimer=setTimeout(()=>cloudSave(false),2000)}
async function cloudSave(manual=true){if(!cloudReady()){if(manual)flash('Configure the private backup service and access token first.');return}if(autoRunning){autoAgain=true;return}if(!navigator.onLine){if(manual)flash('Offline. Backup will retry when connected.');return}if(!manual&&(config.lastCloudRevision===state.revision||!state.events.length))return;autoRunning=true;let revision=state.revision;try{await saveQueue.catch(()=>{});const payload=JSON.stringify(archivePayload());let resp=await fetch(cloudURL(),{method:'PUT',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:payload});if(!resp.ok)throw Error(`Backup server returned ${resp.status}. Check the service and token.`);let result=await resp.json();if(!result.ok)throw Error('Server did not confirm backup.');config.lastCloud=new Date().toISOString();config.lastCloudRevision=revision;cfg();if(manual)flash('Private cloud backup confirmed.');if(page==='settings'&&$('overlay').hidden)settings();else if(page==='home')home()}catch(e){if(manual||config.auto)flash('Automatic cloud backup not confirmed: '+e.message,6500)}finally{autoRunning=false;if(autoAgain||(config.auto&&state.revision!==revision)){autoAgain=false;scheduleAuto()}}}
async function cloudRestore(){if(!cloudReady())return flash('Configure the private backup service first.');try{const r=await fetch(cloudURL(),{headers:{Authorization:'Bearer '+config.token}});if(!r.ok)throw Error('Cannot retrieve backup ('+r.status+').');await offerRestore(await r.json())}catch(e){fail(e)}}
function settings(){main.innerHTML=`<div class="eyebrow">Your app, your collection</div><h1>Settings</h1><div class="card"><h2>Favourite teams</h2><p class="muted">Favourites appear first in team searches.</p><div id="favList">${state.favourites.map(id=>`<div class="row between spaced"><span>${esc(teamName(id))} <small>· ${esc(ref('teams',id)?.sport)}</small></span>${button('Remove','fav-remove','plain',`data-id="${esc(id)}"`)}</div>`).join('')}</div>${button('＋ Add favourite','fav-add','primary full spaced')}</div><div class="card"><h2>Reference library</h2><p class="muted">Search, add and edit the catalogue. Historical team–ground relationships are kept separately.</p><div class="grid2 spaced">${button(`${state.teams.length} teams`,'manage-refs','secondary','data-kind="teams"')}${button(`${state.competitions.length} competitions`,'manage-refs','secondary','data-kind="competitions"')}${button(`${state.grounds.length} grounds`,'manage-refs','secondary','data-kind="grounds"')}${button(`${activeSports().length} sports`,'manage-sports')}</div>${button('Manage team–ground history','manage-links','secondary full spaced')}</div><div class="card"><h2>Back up your memories</h2>${backupStatus()}<div class="notice warn spaced"><b>iCloud Drive:</b> a web app cannot automatically write into your iCloud Drive folder. Export the archive, choose Save to Files → iCloud Drive, and create a folder called I Was There. Save a new dated copy regularly. The app cannot verify that the file reached iCloud.</div><div class="grid2 spaced">${button('Export full backup','backup-export','primary')}${button('Restore from file','backup-import')}</div><input type="file" id="backupInput" accept=".json,application/json" hidden><p class="muted spaced">The backup includes the original photographs, all records and reference data, but not API credentials.</p><hr class="rule"><h3>Optional automatic private cloud backup</h3><p class="muted spaced">Requires deploying the included Cloudflare Worker and private R2 bucket. This is not iCloud. Automatic backups run after changes while the app is open and online; no background guarantees.</p><label for="cloudEndpoint">Cloudflare service URL (blank = same origin)</label><input id="cloudEndpoint" value="${esc(config.endpoint)}" placeholder="https://your-app.workers.dev"><label for="cloudToken">Private access token</label><input id="cloudToken" type="password" value="${esc(config.token)}" autocomplete="off" placeholder="Set during deployment"><label class="check"><input type="checkbox" id="cloudAuto" ${config.auto?'checked':''}> Automatically back up after changes</label>${button('Save backup settings','save-cloud','secondary full')}<div class="grid2 spaced">${button('Back up now','cloud-save','primary',cloudReady()?'':'disabled')}${button('Restore cloud copy','cloud-restore','secondary',cloudReady()?'':'disabled')}</div><small>Keep independent iCloud exports even with cloud backup enabled.</small></div><div class="card"><h2>Research connections</h2><p class="muted">API keys are optional. Saved keys stay on this device and are excluded from exports and backups. To remove a key, clear its field and save. Model availability and usage charges depend on your account.</p><label class="check"><input id="enableAI" type="checkbox" ${aiEnabled()?'checked':''}> Enable AI features</label><div id="aiResearchSettings" ${aiEnabled()?'':'hidden'}><label for="geminiKey">Gemini API key</label><input id="geminiKey" type="password" autocomplete="off" value="${esc(geminiKey)}" placeholder="Optional API key"><div id="geminiDirectModels"><label for="geminiModel">Gemini model</label><select id="geminiModel"><option value="${esc(config.geminiModel)}">${esc(config.geminiModel)} (saved)</option></select><button type="button" id="loadGeminiModels" class="secondary spaced">Load available models</button><p id="geminiModelsStatus" class="muted spaced" role="status"></p></div><div id="geminiWorkerModelField" hidden><label for="geminiWorkerModel">Gemini model for server-side research</label><input id="geminiWorkerModel" value="${esc(config.geminiModel)}" autocapitalize="none" spellcheck="false"></div><label class="check"><input id="geminiGrounding" type="checkbox" ${config.grounding?'checked':''}> Request Google Search grounding (check plan and charges)</label><label for="openaiKey">OpenAI API key (ChatGPT)</label><input id="openaiKey" type="password" autocomplete="off" value="${esc(openaiKey)}" placeholder="Optional API key"><label class="check"><input id="rememberOpenAIKey" type="checkbox" ${config.rememberOpenAIKey?'checked':''}> Remember the OpenAI key on this device</label><p class="muted">Use a restricted OpenAI project key. Remembering it saves it in this browser.</p><label for="openaiModel">ChatGPT model</label><select id="openaiModel"><option value="${esc(config.openaiModel)}">${esc(config.openaiModel)} (saved)</option></select><button type="button" id="loadOpenAIModels" class="secondary spaced">Load available ChatGPT models</button><p id="openaiModelsStatus" class="muted spaced" role="status"></p><p class="muted spaced">Review suggested match details against the programme or source before saving.</p></div><label for="youtubeKey">YouTube Data API key</label><input id="youtubeKey" type="password" autocomplete="off" value="${esc(youtubeKey)}" placeholder="Optional; search links always work"><label class="check"><input type="checkbox" id="useWorker" ${config.useWorker?'checked':''}> Use server-side research keys (requires Worker and access token)</label>${button('Save research settings','save-research','secondary full spaced')}</div><div class="card"><h2>Import and maintenance</h2><p class="muted">Import an I Was There CSV or any CSV with recognised column headings such as Date, Home, Away, Sport, Result and Ground. Possible duplicates are reported.</p>${button('Import CSV','csv-import','secondary full spaced')}<input id="csvInput" type="file" accept=".csv,text/csv" hidden>${button('Check for duplicates','duplicates','secondary full spaced')}${button('Request persistent device storage','persistent','plain full spaced')}<p class="source spaced">Version ${VERSION}. Installation: open the hosted HTTPS site in Safari, tap Share → Add to Home Screen. Local browser storage can be removed by iOS; backups are essential.</p></div>`;$('backupInput').onchange=async()=>{let f=$('backupInput').files[0];if(f)try{await offerRestore(JSON.parse(await f.text()))}catch(e){fail(e)}};$('csvInput').onchange=async()=>{let f=$('csvInput').files[0];if(f)try{await importCSV(await f.text())}catch(e){fail(e)}};const cancelAIModelLoads=wireResearchModels();$('enableAI').onchange=ev=>{
 config.aiEnabled=ev.target.checked;
 $('aiResearchSettings').hidden=!config.aiEnabled;
 if(!config.aiEnabled)cancelAIModelLoads();
 cfg();
};

}
const geminiModelsURL='https://generativelanguage.googleapis.com/v1beta/models';
async function listGeminiModels(key,signal){
 const models=new Map(),seenTokens=new Set();
 let pageToken='';
 do{
  const url=new URL(geminiModelsURL);
  if(pageToken)url.searchParams.set('pageToken',pageToken);
  const response=await fetch(url,{headers:{'x-goog-api-key':key},signal,cache:'no-store'});
  if(!response.ok){
   if([400,401,403].includes(response.status))throw Error('Google rejected the Gemini API key or its access. Check the key and its restrictions.');
   if(response.status===429)throw Error('Google rate-limited the request. Try again shortly.');
   throw Error(`Google could not list Gemini models (HTTP ${response.status}). Try again.`);
  }
  const data=await response.json();
  for(const model of data.models||[]){
   if(!/^models\/gemini-[a-z0-9._-]+$/i.test(model.name)||!model.supportedGenerationMethods?.includes('generateContent'))continue;
   const id=model.name.slice('models/'.length);
   models.set(id,model.displayName&&model.displayName!==id?`${model.displayName} (${id})`:id);
  }
  pageToken=data.nextPageToken||'';
  if(seenTokens.has(pageToken))throw Error('Google returned a repeated results page. Try again.');
  seenTokens.add(pageToken);
 }while(pageToken);
 return [...models.entries()].sort((a,b)=>a[1].localeCompare(b[1]));
}
async function listOpenAIModels(key,signal){
 const response=await fetch('https://api.openai.com/v1/models',{
  headers:{Authorization:'Bearer '+key},signal,cache:'no-store'
 });
 if(!response.ok){
  if([401,403].includes(response.status))throw Error('OpenAI rejected the API key or its access. Check the key and its permissions.');
  if(response.status===429)throw Error('OpenAI rate-limited the request. Try again shortly.');
  throw Error(`OpenAI could not list models (HTTP ${response.status}). Try again.`);
 }
 const data=await response.json();
 // The OpenAI model list has no tool-capability fields. Match standard model IDs and dated snapshots.
 const webSearchModel=/^(?:gpt-5(?:\.\d+)?(?:-(?:mini|pro))?|gpt-4\.1(?:-mini)?|gpt-4o(?:-mini)?|o3|gpt-6\.2-astra)(?:-\d{4}-\d{2}-\d{2})?$/;
 const ids=uniq((data.data||[]).map(model=>model.id).filter(id=>typeof id==='string'&&webSearchModel.test(id)));
 return ids.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(id=>[id,id]);
}
function wireModelPicker({provider,service,keyInput,select,load,status,listModels}){
 const modelSetting=select.id;
 let pending=null;
 function reset(){
  if(pending){pending.abort();pending=null}
  const saved=config[modelSetting];
  select.replaceChildren(new Option(`${saved} (saved)`,saved));
  load.disabled=!keyInput.value.trim();
  status.textContent=load.disabled?`Enter an API key for ${provider} to load its models.`:'Load models available to this key.';
 }
 keyInput.oninput=reset;
 load.onclick=async()=>{
  const preferred=select.value;
  const request=new AbortController();
  pending=request;
  load.disabled=true;
  status.textContent=`Loading ${provider} models…`;
  const timer=setTimeout(()=>request.abort(),15000);
  try{
   const models=await listModels(keyInput.value.trim(),request.signal);
   if(pending!==request||!select.isConnected)return;
   if(!models.length){
    status.textContent=`No compatible ${provider} models were listed for this key.`;
    return;
   }
   select.replaceChildren(new Option(`Select a ${provider} model`,''),...models.map(([id,label])=>new Option(label,id)));
   select.value=models.some(([id])=>id===preferred)?preferred:'';
   status.textContent=`${models.length} compatible models found. Select a model, then save your research settings.`;
  }catch(error){
   if(pending!==request||!select.isConnected)return;
   status.textContent=request.signal.aborted?'Loading models timed out. Try again.':error instanceof TypeError?`Could not reach ${service}. Check your connection and try again.`:error.message;
  }finally{
   clearTimeout(timer);
   if(pending===request){pending=null;load.disabled=false}
  }
 };
 reset();
 return ()=>{if(pending)reset()};
}
function wireResearchModels(){
 const cancelGeminiLoad=wireModelPicker({
  provider:'Gemini',service:'Google',keyInput:$('geminiKey'),select:$('geminiModel'),
  load:$('loadGeminiModels'),status:$('geminiModelsStatus'),listModels:listGeminiModels
 });
 const cancelOpenAILoad=wireModelPicker({
  provider:'ChatGPT',service:'OpenAI',keyInput:$('openaiKey'),select:$('openaiModel'),
  load:$('loadOpenAIModels'),status:$('openaiModelsStatus'),listModels:listOpenAIModels
 });
 const worker=$('useWorker');
 function updateMode(){
  const viaWorker=worker.checked&&cloudReady();
  $('geminiDirectModels').hidden=viaWorker;
  $('geminiWorkerModelField').hidden=!viaWorker;
  if(viaWorker)cancelGeminiLoad();
 }
 worker.onchange=updateMode;
 updateMode();
 return ()=>{cancelGeminiLoad();cancelOpenAILoad()};
}
function manageRefs(kind){let title=kind==='teams'?'Teams':kind==='grounds'?'Grounds':'Competitions';modal(title,`<input id="manageSearch" placeholder="Search ${title.toLowerCase()}…" type="search"><div id="manageList" class="pickerlist"></div><small id="manageCount"></small><button class="primary full spaced" id="manageAdd">＋ Add new</button>`,{referenceDialog:'list'});const update=()=>{let q=norm($('manageSearch').value),items=list(kind).filter(x=>(kind!=='competitions'||!needsDivisionEra(x))&&(!q||norm([x.name,x.sport,x.city,x.league,x.aliases].join(' ')).includes(q))).sort((a,b)=>a.name.localeCompare(b.name));$('manageList').innerHTML=items.slice(0,120).map(x=>`<button type="button" class="pickitem" data-manage-id="${esc(x.id)}">${esc(kind==='teams'?teamDisplayName(x):x.name)}<small>${esc([x.sport,x.city,x.league,x.season,kind==='teams'?divisions[teamDivision(x)]:''].filter(Boolean).join(' · '))}</small></button>`).join('');$('manageCount').textContent=items.length+' references found'+(items.length>120?' · narrow your search':'')};$('manageSearch').oninput=()=>{update();$('manageList').scrollTop=0};$('manageAdd').onclick=()=>referenceEditor(kind,null,activeSports()[0]?.name,()=>{settings();manageRefs(kind)},$('manageSearch').value);$('manageList').onclick=ev=>{let b=ev.target.closest('[data-manage-id]');if(b)referenceEditor(kind,ref(kind,b.dataset.manageId),'Football',()=>{settings();manageRefs(kind)})};update()}
function manageSports(){
 const sports=activeSports(),removed=sportsInDisplayOrder().filter(sport=>sport.removed);
 modal('Sports',`<div class="stack">${sports.map(sport=>`<div class="row between"><button type="button" class="pickitem grow" data-act="edit-sport" data-id="${esc(sport.id)}">${esc(sport.name)}<small>${esc(sportFields(sport.name).join(' · '))}</small></button>${button('Remove','sport-remove','plain',`data-id="${esc(sport.id)}" aria-label="Remove ${esc(sport.name)}" ${sports.length===1?'disabled':''}`)}</div>`).join('')}</div>${button('＋ Add sport','add-sport','primary full spaced')}${removed.length?`<h3 class="spaced">Removed sports</h3><div class="stack">${removed.map(sport=>`<div class="row between"><span>${esc(sport.name)}</span>${button('Restore','sport-restore','secondary',`data-id="${esc(sport.id)}" aria-label="Restore ${esc(sport.name)}"`)}</div>`).join('')}</div>`:''}`);
}
async function setSportRemoved(id,removed,control){
 const sport=ref('sports',id);
 if(!sport||(removed&&activeSports().length<=1))return;
 const previous=sport.removed;
 sport.removed=removed;
 control.disabled=true;
 try{await persist()}catch(error){
  sport.removed=previous;
  control.disabled=false;
  fail(error);return;
 }
 if(!control.isConnected)return;
 settings();
 manageSports();
 flash(removed?'Sport removed from the picker. Saved memories are kept.':'Sport restored to the picker.');
}
function editSport(id){let s=ref('sports',id);modal('Edit sport fields',`<h3>${esc(s.name)}</h3><p class="muted">Existing values in event records are retained.</p><label for="editSportFields">One field per line</label><textarea id="editSportFields">${esc(s.fields.filter(field=>!isMatchAwardField(field)).join('\n'))}</textarea><button class="primary full spaced" id="saveSportFields">Save fields</button>`,{referenceDialog:'form'});$('saveSportFields').onclick=async()=>{s.fields=parseSportFields($('editSportFields').value);await persist();settings();manageSports()}}
function favouriteAdd(){modal('Choose sport',`<div class="stack">${activeSports().map(s=>`<button class="pickitem" data-act="fav-sport" data-id="${esc(s.name)}">${esc(s.name)}</button>`).join('')}</div>`)}
function manageLinks(){modal('Team–ground history',`<p class="muted">Keep each home-ground relationship with its own historical period. Year ranges are approximate and inclusive.</p><input id="linkSearch" placeholder="Search by club or ground" type="search"><div id="linkList" class="pickerlist"></div><div class="spaced">${button('＋ Add relationship','link-new','primary full')}</div>`,{referenceDialog:'list'});function draw(){let q=norm($('linkSearch').value);$('linkList').innerHTML=state.links.filter(l=>norm(teamName(l.teamId)+' '+groundName(l.groundId)).includes(q)).map(l=>`<button class="pickitem" data-act="link-edit" data-id="${esc(l.id)}">${esc(teamName(l.teamId))} → ${esc(groundName(l.groundId))}<small>${esc(l.from||'Unknown start')} – ${esc(l.to||'Present / unknown')}</small></button>`).join('')}$('linkSearch').oninput=draw;draw()}
function editLink(id){let l=state.links.find(x=>x.id===id)||{id:uid(),teamId:'',groundId:'',from:'',to:''};let x=structuredCloneSafe(l);function draw(){modal('Edit team–ground relationship',`<label>Team</label><button id="chooseLinkTeam" class="refpick">${esc(teamName(x.teamId)||'Select team')}</button><label>Ground</label><button id="chooseLinkGround" class="refpick">${esc(groundName(x.groundId)||'Select ground')}</button><div class="grid2"><div><label for="linkFrom">From year</label><input id="linkFrom" value="${esc(x.from)}" inputmode="numeric"></div><div><label for="linkTo">To year</label><input id="linkTo" value="${esc(x.to)}" inputmode="numeric"></div></div><button id="saveLink" class="primary full spaced">Save relationship</button>`,{referenceDialog:'form'});$('linkFrom').oninput=()=>x.from=$('linkFrom').value;$('linkTo').oninput=()=>x.to=$('linkTo').value;$('chooseLinkTeam').onclick=()=>picker('teams','linkTeam',{sport:'',current:x.teamId,callback:id=>{x.teamId=id;draw()}});$('chooseLinkGround').onclick=()=>picker('grounds','linkGround',{current:x.groundId,callback:id=>{x.groundId=id;draw()}});$('saveLink').onclick=async()=>{if(!x.teamId||!x.groundId||[x.from,x.to].some(v=>v&&!/^\d{4}$/.test(v))||(x.from&&x.to&&+x.from>+x.to))return flash('Choose team and ground and enter valid years.');let i=state.links.findIndex(l=>l.id===x.id);if(i>=0)state.links[i]=x;else state.links.push(x);await persist();settings();manageLinks()}}draw()}
function duplicateReviewKeys(event){
 const keys=[];
 const add=(kind,value)=>keys.push(JSON.stringify([event.sport,matchSquad(event),kind,value]));
 for(const photo of event.photos||[])if(photo.hash)add('photo',photo.hash);
 if(event.home&&event.away)add('teams',pair(event));
 if(event.title)add('title',norm(event.title));
 if(event.date?.length===10)add('date',event.date);
 return uniq(keys);
}
function duplicates(){
 // Without any of these matches, the existing scorer cannot reach its review threshold.
 const index=new Map();
 const records=state.events.map(event=>({event,keys:duplicateReviewKeys(event)}));
 for(const {event,keys} of records){
  for(const key of keys){
   if(!index.has(key))index.set(key,[]);
   index.get(key).push(event);
  }
 }
 const reviewLimit=100,pairs=[];
 for(const {event,keys} of records){
  const candidates=new Set();
  for(const key of keys){
   for(const candidate of index.get(key))if(event.id<candidate.id)candidates.add(candidate);
  }
  for(const match of dupCandidates(event,[...candidates])){
   pairs.push({a:event,b:match.event,reasons:match.reasons});
   if(pairs.length===reviewLimit)break;
  }
  if(pairs.length===reviewLimit)break;
 }
 const limitNote=pairs.length===reviewLimit?' Showing the first 100 possible duplicates.':'';
 modal('Possible duplicate records',pairs.length
  ?`<p class="muted">These records may refer to the same sporting event. Review before merging.${limitNote}</p>${pairs.map(({a,b,reasons})=>`<div class="card"><h3>${esc(eventTitle(a))}</h3><p class="muted">${esc(displayDate(a.date))} ↔ ${esc(displayDate(b.date))}<br>${esc(eventTitle(b))}</p><small>${esc(reasons.join(' · '))}</small>${button('Combine these records','merge-existing','primary full spaced',`data-a="${esc(a.id)}" data-b="${esc(b.id)}"`)}</div>`).join('')}`
  :'<div class="empty"><b>No likely duplicates found</b>Future entries will also be checked automatically.</div>');
}
function parseCSV(text){let rows=[],row=[],v='',quoted=false;for(let i=0;i<text.length;i++){let c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){v+='"';i++}else if(c==='"')quoted=false;else v+=c}else if(c==='"'&&v==='')quoted=true;else if(c===','){row.push(v);v=''}else if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(v);if(row.some(x=>x!==''))rows.push(row);row=[];v=''}else v+=c}if(quoted)throw Error('CSV contains an unclosed quoted field.');row.push(v);if(row.some(x=>x!==''))rows.push(row);return rows}
function ensureReference(kind,sport,n,extra={}){
 n=String(n||'').trim();
 if(!n)return '';
 const record={id:uid(),name:n,...(kind==='grounds'?{city:'',lat:null,lon:null}:{sport}),...extra};
 if(kind==='teams'){
  record.division=teamDivision(record);
  const matching=state.teams.filter(team=>sameTeamReference(team,record));
  const plain=teamDisplayName(record);
  const existing=matching.find(team=>norm(team.name)===norm(n))||
   matching.find(team=>norm(team.name)===norm(plain))|| (matching.length===1?matching[0]:null);
  if(existing)return existing.id;
  if(plain!==n){record.name=plain;record.aliases=n}
 }else{
  const existing=list(kind).find(item=>norm(item.name)===norm(n)&&(kind==='grounds'||item.sport===sport));
  if(existing)return existing.id;
 }
 state[kind].push(record);
 return record.id;
}
async function importCSV(text){let rows=parseCSV(text.replace(/^\ufeff/,''));if(rows.length<2)throw Error('CSV must have column headings and at least one event.');let headers=rows.shift().map(norm),fields=['date','home first team','home','away second team','away','title','sport'];if(!headers.some(h=>fields.includes(h)))throw Error('CSV needs recognised headings such as Date, Home, Away, Title or Sport.');modal('Import spreadsheet',`<div class="notice">${rows.length} rows found. Existing event IDs will be skipped; likely duplicates will be kept for review. No records are automatically removed.</div><button class="primary full" id="confirmCSV">Import these records</button>`);$('confirmCSV').onclick=async()=>{let previous=structuredCloneSafe(state),added=0,skipped=0;try{for(const r of rows){let get=(...names)=>{for(const n of names){let i=headers.indexOf(norm(n));if(i>=0&&r[i])return r[i].replace(/^'(?=[=+\-@])/,'')}return ''};let id=get('Event ID');if(id&&state.events.some(e=>e.id===id)){skipped++;continue}let sport=get('Sport')||'Football';let s=state.sports.find(x=>norm(x.name)===norm(sport));if(!s){s={id:uid(),name:sport,fields:['Details']};state.sports.push(s)}let e=newEvent('attended');if(id)e.id=id;e.sport=s.name;e.date=get('Date');let m=e.date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m)e.date=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;if(!dateValid(e.date)){e.notes='Original date: '+e.date+'\n';e.date=''}e.title=get('Title','Event');const sides=[get('Home / first team','Home','Home team'),get('Away / second team','Away','Away team')];const category=norm(get('Team category'));if(category==='womens'||(!category&&sides.some(name=>teamDivision({name})==='women')))e.division='women';else if(category==='mens')e.division='men';const squad=norm(get('Squad'));if(squad==='youth'||squad==='reserves')e.squad=squad;[e.home,e.away]=sides.map(name=>ensureReference('teams',e.sport,name,{division:e.division}));setEventCompetition(e,get('Competition'),get('Stage','Round'));e.venue=ensureReference('grounds',e.sport,get('Ground','Venue'),{city:get('Town'),lat:get('Latitude')===''?null:Number(get('Latitude')),lon:get('Longitude')===''?null:Number(get('Longitude'))});e.result=get('Result','Score');if(['yes','true','1'].includes(norm(get('On my own'))))e.attendedAlone=true;else e.companions=get('Companions');e.notes+=get('Memories','Notes');e.status=Object.keys(statuses).find(k=>norm(statuses[k])===norm(get('Attendance status','Status')))||'attended';Object.assign(e,parseAttendance(get('Attendance dates'),false));for(let u of get('Video links').split(/\r?\n/))if(safeUrl(u))e.videos.push({id:uid(),url:safeUrl(u),title:u});for(let u of get('Links','Research sources').split(/\r?\n/))if(safeUrl(u))e.sources.push({id:uid(),url:safeUrl(u),title:u});if(get('Sport-specific details'))e.fields['Imported details']=get('Sport-specific details');if(get('Additional matches'))e.fields['Additional matches']=get('Additional matches');if(!e.title&&!e.home&&!e.away&&!e.notes&&!e.date){skipped++;continue}state.events.push(e);added++}await persist();closeModal();nav('archive',{force:true});flash(`${added} imported; ${skipped} skipped. Review possible duplicates.`);duplicates()}catch(err){state=previous;fail(err)}}}
function matchQuery(e=draft){return [teamName(e.home),teamName(e.away),e.title,e.date,groundName(e.venue),competitionDetails(e).name,competitionDetails(e).stage,matchDivision(e)==='women'?divisions.women:'',squadLabel(e),e.sport].filter(Boolean).join(' ')}
function youtubeQuery(e){
 const teams=[teamName(e.home),teamName(e.away)].filter(Boolean);
 const title=e.title?.trim();
 const fixture=teams.length===2?teams.join(' v '):title||teams[0]||compName(e.competition)||e.sport;
 const date=e.date||'';
 let englishDate='';
 if(dateValid(date)){
  if(date.length===4)englishDate=date;
  if(date.length===7||date.length===10){
   const options={month:'long',year:'numeric',...(date.length===10?{day:'numeric'}:{})};
   englishDate=new Date(`${date.length===7?date+'-01':date}T12:00:00`).toLocaleDateString('en-GB',options);
  }
 }
 return [fixture,matchDivision(e)==='women'?'women’s':'',squadLabel(e),englishDate,'highlights'].filter(Boolean).join(' ');
}
function ytSearchURL(e,query=youtubeQuery(e)){
 return 'https://www.youtube.com/results?search_query='+encodeURIComponent(query);
}
function googleSearchURL(e){return 'https://www.google.com/search?q='+encodeURIComponent([matchQuery(e),future(e)?'fixture schedule venue':'match result venue goalscorers'].join(' '))}
const webResearchDraftKey='web-research-draft';
let webResearchToken='',webResearchReturn=null,leavingForWebResearch=false;
const standaloneApp=()=>navigator.standalone||window.matchMedia('(display-mode: standalone)').matches;
// An installed app can relaunch in a fresh window. Ordinary tabs only resume their own draft.
const webResearchRecovery=()=>standaloneApp()?localStorage:sessionStorage;
function webResearchStorage(mode,operation){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('archive',mode);
  const request=operation(tx.objectStore('archive'));
  tx.oncomplete=()=>resolve(request.result);
  tx.onabort=()=>reject(tx.error||Error('Could not keep this draft for web research.'));
 });
}
function webResearchPosition(gameId){
 const openGames=[...main.querySelectorAll('[data-game-card][open]')].map(card=>card.dataset.gameCard);
 return {gameId,scroll:window.scrollY,openGames};
}
function keepWebResearchDraft(position){
 const token=webResearchToken||uid();
 const matches=[draft,...eventGames(draft)];
 const references={
  teams:uniq(eventTeamIds(draft)).map(id=>ref('teams',id)).filter(Boolean),
  competitions:uniq(matches.map(match=>match.competition)).map(id=>ref('competitions',id)).filter(Boolean),
  grounds:[ref('grounds',draft.venue)].filter(Boolean)
 };
 const snapshot={token,draft,dirty,position,references,attendance:attendanceInput.get(draft),ground:pendingGroundLocations.get(draft)};
 webResearchRecovery().setItem(webResearchDraftKey,token);
 webResearchToken=token;
 return webResearchStorage('readwrite',store=>store.put(snapshot,webResearchDraftKey));
}
function clearWebResearchDraft(){
 webResearchReturn=null;
 if(!webResearchToken)return;
 const token=webResearchToken;
 webResearchToken='';
 try{webResearchRecovery().removeItem(webResearchDraftKey)}catch(error){console.warn(error)}
 webResearchStorage('readwrite',store=>{
  const lookup=store.get(webResearchDraftKey);
  lookup.onsuccess=()=>{if(lookup.result?.token===token)store.delete(webResearchDraftKey)};
  return lookup;
 }).catch(console.warn);
}
async function restoreWebResearchDraft(){
 try{
  const token=webResearchRecovery().getItem(webResearchDraftKey);
  if(!token)return null;
  const snapshot=await webResearchStorage('readonly',store=>store.get(webResearchDraftKey));
  if(snapshot?.token!==token)return null;
  webResearchToken=token;
  ({draft,dirty}=snapshot);
  page='add';
  for(const [kind,records] of Object.entries(snapshot.references)){
   for(const record of records)if(!ref(kind,record.id))state[kind].push(record);
  }
  if(snapshot.attendance!==undefined)attendanceInput.set(draft,snapshot.attendance);
  if(snapshot.ground)pendingGroundLocations.set(draft,snapshot.ground);
  for(const game of eventGames(draft))if(snapshot.position.openGames.includes(game.id))openGameCards.add(game);
  return snapshot.position;
 }catch(error){console.warn(error);return null}
}
function reopenWebResearch(position){
 const panel=position.gameId?$(`game-${position.gameId}-research`):$('matchResearch');
 const details=panel?.closest('details');
 if(details)details.open=true;
 requestAnimationFrame(()=>{if(page==='add')window.scrollTo(0,position.scroll)});
}
function returnFromWebResearch(){
 if(document.hidden||!webResearchReturn||page!=='add')return;
 const position=webResearchReturn;
 webResearchReturn=null;
 leavingForWebResearch=false;
 edit();
 reopenWebResearch(position);
}
function webResearchLink(label,match,gameId,cls){
 return `<a class="${cls}" data-web-research data-game-id="${esc(gameId)}" href="${esc(googleSearchURL(match))}" target="${standaloneApp()?'_self':'_blank'}" rel="noopener">${label}</a>`;
}
async function openWebResearch(event,link){
 if(page!=='add')return;
 const gameId=link.dataset.gameId;
 const match=gameId?eventGames(draft).find(game=>game.id===gameId):draft;
 if(!match)return;
 link.href=googleSearchURL(researchMatchInput(match));
 const sameWindow=link.target==='_self'&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey;
 if(sameWindow)event.preventDefault();
 const current=draft,position=webResearchPosition(gameId);
 webResearchReturn=position;
 try{
  await keepWebResearchDraft(position);
  if(!sameWindow||draft!==current||page!=='add')return;
  leavingForWebResearch=true;
  location.assign(link.href);
  setTimeout(()=>{leavingForWebResearch=false},2000);
 }catch(error){
  if(sameWindow){
   webResearchReturn=null;
   fail(Error('Could not keep this draft for web research. Save your memory, then try again.'));
  }else console.warn(error);
 }
}
async function requestWorker(path,body,signal){if(!cloudReady())throw Error('Set the private Worker URL and access token in Settings.');const base=cloudURL().replace(/\/api\/backup$/,'');let r=await fetch(base+'/api/'+path,{method:'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:JSON.stringify(body),signal});let j;try{j=await r.json()}catch{throw Error('The research service is not available ('+r.status+').')}if(!r.ok)throw Error(j.error||'Research request failed ('+r.status+').');return j}
async function googleGemini(parts,signal){let model=config.geminiModel.trim();if(!/^[a-zA-Z0-9._-]+$/.test(model))throw Error('Invalid Gemini model name.');const payload={contents:[{role:'user',parts}],generationConfig:{temperature:0.1,maxOutputTokens:4096,...(!config.grounding?{responseMimeType:'application/json'}:{})},...(config.grounding?{tools:[{google_search:{}}]}:{})};if(workerResearchReady())return requestWorker('gemini',{model,payload},signal);if(!geminiKey)throw Error('Add a Gemini API key or configure server-side research in Settings.');let r=await fetch(geminiModelsURL+'/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':geminiKey.trim()},body:JSON.stringify(payload),signal});let data=await r.json();if(!r.ok)throw Error(data.error?.message||'Gemini returned '+r.status);return data}
const pendingGroundLocations=new WeakMap();
const groundNeedsLocation=ground=>ground&&(ground.lat==null||ground.lat==='')&&(ground.lon==null||ground.lon==='');
function venueLocationPrompt(event){
 const ground=ref('grounds',event.venue);
 const known=ground&&Number.isFinite(ground.lat)&&Number.isFinite(ground.lon)
  ?` The app already has coordinates for ${ground.name}${ground.city?' in '+ground.city:''}; omit coordinates if that is the venue.`:'';
 return ' For an identified venue, use web sources to verify the exact ground location, not the town centre. Include optional latitude and longitude as signed decimal numbers and coordinateSource as the URL of the page that confirms them. Omit all three if the location cannot be confirmed.'+known;
}
function verifiedGroundLocation(match,sources){
 const parse=value=>typeof value==='number'||typeof value==='string'&&/^[-+]?\d+(?:\.\d+)?$/.test(value.trim())?Number(value):NaN;
 const lat=parse(match.latitude),lon=parse(match.longitude);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||(!lat&&!lon))return null;
 const url=safeUrl(match.coordinateSource);
 if(!url)return null;
 const location=new URL(url);
 location.hash='';
 const verified=sources.some(source=>{
  const link=new URL(source.url);
  link.hash='';
  if(link.href===location.href)return true;
  // Gemini sometimes identifies a publisher by hostname on a Google grounding redirect.
  if(link.hostname!=='vertexaisearch.cloud.google.com'||!link.pathname.startsWith('/grounding-api-redirect/'))return false;
  const publisher=String(source.title||'').trim().toLowerCase().replace(/^www\./,'');
  const host=location.hostname.replace(/^www\./,'');
  return publisher===host;
 });
 return verified?{lat,lon,approx:true}:null;
}
function applySuggestedGround(event,match,name,town,sources){
 const named=state.grounds.filter(ground=>norm(ground.name)===norm(name));
 const exactTown=town?named.filter(ground=>norm(ground.city)===norm(town)):[];
 const sameGround=exactTown.length===1?exactTown[0]:named.length===1?named[0]:null;
 event.venue=sameGround?.id||ensureReference('grounds',event.sport,name,{city:town,lat:null,lon:null});
 const ground=ref('grounds',event.venue);
 if(!groundNeedsLocation(ground)||named.length>1&&!sameGround||town&&ground.city&&norm(town)!==norm(ground.city))return false;
 const location=verifiedGroundLocation(match,sources);
 if(!location)return false;
 pendingGroundLocations.set(event,{...location,id:ground.id});
 return true;
}
const sourcePreference='When searching the web, look first for relevant match reports or results from BBC Sport and Sky Sports. If they do not cover the fixture, use official clubs, leagues, governing bodies or other reputable outlets. Only cite pages that support the suggested match details.';
function preferredResearchSource({url,title}){
 const preferredDomain=host=>['bbc.co.uk','bbc.com','skysports.com'].some(domain=>host===domain||host.endsWith('.'+domain));
 const link=new URL(url);
 if(preferredDomain(link.hostname))return true;
 // Gemini grounding may return a Google redirect instead of the publisher URL.
 if(link.hostname==='vertexaisearch.cloud.google.com'&&link.pathname.startsWith('/grounding-api-redirect/')){
  const publisher=String(title||'').trim().toLowerCase();
  return preferredDomain(publisher)||/^(?:bbc sport|sky sports)(?:$|\s+[|–-]|:)/.test(publisher);
 }
 return false;
}
const researchSourceLimit=5;
function rankedResearchSources(sources){
 const unique=new Map();
 for(const source of sources){
  const url=safeUrl(source.url);
  if(url&&!unique.has(url))unique.set(url,{title:source.title||url,url});
 }
 return [...unique.values()].sort((a,b)=>Number(preferredResearchSource(b))-Number(preferredResearchSource(a)));
}
function availableResearchSources(event,match,sources){
 const gameId=match===event?'':match.id;
 const saved=new Set(event.sources.filter(source=>(source.gameId||'')===gameId).map(source=>safeUrl(source.url)).filter(Boolean));
 const attached=new Set(event.sources.map(source=>safeUrl(source.url)));
 const remaining=Math.max(0,researchSourceLimit-saved.size);
 return sources.filter(source=>!attached.has(source.url)).slice(0,remaining);
}
function parseGemini(data){let c=data.candidates?.[0],raw=(c?.content?.parts||[]).filter(p=>p.text&&!p.thought).map(p=>p.text).join('\n').trim();if(!raw)throw Error('Gemini did not return a suggestion.');raw=raw.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');let i=raw.indexOf('{'),j=raw.lastIndexOf('}');if(i<0||j<i)throw Error('Gemini did not return structured match details. Try entering the information manually.');let out=JSON.parse(raw.slice(i,j+1));const chunks=c.groundingMetadata?.groundingChunks||[];let sources=chunks.map(x=>x.web).filter(x=>x&&safeUrl(x.uri)).map(x=>({title:x.title||x.uri,url:safeUrl(x.uri)}));return {matches:Array.isArray(out.matches)?out.matches.slice(0,12):[],sources,grounded:sources.length>0}}
function matchPrompt(event){
 const format=scoreFormat(event.sport),planning=future(event);
 const scoring=planning?'Use the published schedule and confirmed fixture details.'
  :format==='innings'
  ?'Put the first and second sides’ innings in homeScore and awayScore. Use runs/wickets, preserve overs and declarations if known, and separate innings for the same side with &. For example, "245/8 & 190". Use result for a draw, abandonment or other outcome when innings scores are unavailable.'
  :format==='numeric'
   ?`Put the final ${scoreUnit(event.sport)} for each side in homeScore and awayScore as separate numbers without team names. Use result for outcomes that cannot be expressed with those scores.`
   :'Put the winner, time, finishing result or other relevant outcome in result.';
 const fieldNames=sportFields(event.sport,planning);
 const fields=Object.fromEntries(fieldNames.map(field=>[field,'']));
 const outcome=planning?{}:{homeScore:'',awayScore:'',result:''};
 return 'Return only JSON in this format: '+JSON.stringify({matches:[{
  sport:event.sport,date:'YYYY-MM-DD or YYYY or empty',home:'',away:'',title:'',competition:'',stage:'',ground:'',town:'',
  ...outcome,fields,notes:''
 }]})+' '+scoring+
  (planning?'':' Match scores to the order of home and away. Use match reports or scorecards to look for the sport-specific fields as well as the final score.')+
  ' Fill those fields as concise text using the exact keys shown.'+
  (fieldNames.includes('Tries / scorers')?' Under "Tries / scorers", list the try scorers for each team with counts or minutes if reported. Include only tries in that field.':'')+
  ' Only fill facts you can establish and leave unknown values empty.'+
  ' Give the competition name alone and put the round, stage or matchday in stage. Leave title blank if it would only repeat the teams or score.'+
  ' Do not infer attendance by the user. Return up to five plausible matches, most likely first, or {"matches":[]} if none fit.'+
  ' For a programme photo, extract printed facts only. A fixture printed in a programme is not proof the match was played.';
}
function fixtureSearchPrompt(event){
 const ground=ref('grounds',event.venue);
 if(!event.home&&!event.away&&!event.title?.trim()&&!(event.date&&dateValid(event.date)&&ground?.name)){
  throw Error('Choose at least a team, enter an event title, or enter a date and choose a ground.');
 }
 return 'Find matches using these details: '+matchQuery(event)+(ground?.city?` (ground town or city: ${ground.city})`:'')+'.'+
  (future(event)?' Look for fixtures scheduled for that date and ground, including multi-day events that cover that date.':
   ' If only the date and ground are given, search for fixtures in the selected sport played there on that date. Consider a multi-day event that was in progress on that date and return its start date if known.')+
  ' For an approximate date, look within that month or year. If several events fit, offer a shortlist.';
}
function leagueArchiveApplies(match){
 return matchDivision(match)==='men'&&matchSquad(match)==='first';
}
function updateLeagueArchiveVisibility(match,control){
 control.closest('.card')?.querySelector('[data-men-league-search]')?.toggleAttribute('hidden',!leagueArchiveApplies(match));
}
function matchResearchControls(match,gameId=''){
 const scope=gameId?`data-game-id="${esc(gameId)}"`:'';
 const football=match.sport==='Football',gemini=canUseGemini(),chatGPT=canUseChatGPT();
 const input=researchMatchInput(match);
 const providers=[gemini?'Gemini sends match details to Google.':'',chatGPT?'ChatGPT sends match details to OpenAI and uses web search.':''].filter(Boolean);
 return `<details class="spaced"><summary>Find match details</summary>
 ${gemini||chatGPT?'<small>Search by team, event title, or date and ground.</small>':''}
 <div class="row spaced">${gemini?button('Search Gemini','gemini-match','primary',scope):''}${chatGPT?button('Search ChatGPT','openai-match',gemini?'secondary':'primary',scope):''}
 ${football&&!future(input)?`<span data-men-league-search ${leagueArchiveApplies(match)?'':'hidden'}>${button('Search league archive','football-archive','secondary',scope)}</span>`:''}
 ${webResearchLink('Research on web',input,gameId,'secondary')}</div>
 ${providers.length?`<p class="muted spaced">${providers.join(' ')} API usage may incur charges.</p>`:''}
 ${football?'<a class="source" href="https://www.11v11.com/" target="_blank" rel="noopener">Football archive (11v11)</a>':''}
 <div id="${gameId?`game-${esc(gameId)}-research`:'matchResearch'}" class="spaced" data-match-research></div></details>`;
}
function researchMatchInput(match){
 return {...match,sport:match.sport||draft.sport,date:match.date||draft.date,venue:draft.venue,status:draft.status};
}
let researchJob=null;
function renderResearch(){
 const match=$('matchResearch'),programme=$('programmeResearch');
 if(!match)return;
 for(const panel of main.querySelectorAll('[data-match-research]'))panel.replaceChildren();
 programme?.replaceChildren();
 const job=researchJob?.event===draft?researchJob:null;
 const jobGameId=job?.match===draft?'':job?.match.id;
 for(const action of ['gemini-match','openai-match','scan-programme','openai-scan-programme','football-archive']){
  for(const control of main.querySelectorAll(`[data-act="${action}"]`)){
   control.disabled=Boolean(job?.busy&&job.action===action&&(control.dataset.gameId||'')===jobGameId);
  }
 }
 if(!job)return;
 const panel=job.target==='programmeResearch'?programme:job.match===draft?match:$(`game-${job.match.id}-research`);
 if(!panel)return;
 if(panel!==programme)panel.closest('details').open=true;
 panel.innerHTML=job.html;
 for(const input of panel.querySelectorAll('[data-research-source]')){
  const index=Number(input.dataset.researchSource);
  input.checked=job.selectedSources.has(index);
  input.onchange=()=>{if(input.checked)job.selectedSources.add(index);else job.selectedSources.delete(index)};
 }
 panel.onclick=ev=>{
  const choice=ev.target.closest('[data-candidate]');
  if(!choice||researchJob!==job)return;
  applyCandidate(job.items[Number(choice.dataset.candidate)],job.sources.filter((_,index)=>job.selectedSources.has(index)),job.locationSources,job.match);
 };
}
function researchError(job,err){
 const fallback=job.photo?'':webResearchLink('Search the web instead',job.input,job.match===draft?'':job.match.id,'secondary spaced');
 job.html=`<div class="notice warn" role="status">${esc(err.message||err)}</div>${fallback}`;
}
async function runResearch(action,lookup,match=draft,photo=null){
 if(researchJob?.busy&&researchJob.event===draft&&researchJob.match===match&&researchJob.action===action)return;
 researchJob?.controller.abort();
 const controller=new AbortController();
 const target=photo?'programmeResearch':'matchResearch';
 const message=photo?'Reading the programme photo…':'Searching for match details…';
 const job=researchJob={event:draft,match,input:researchMatchInput(match),action,target,photo,controller,busy:true,html:`<p class="muted" role="status">${message}</p>`};
 renderResearch();
 const timeout=setTimeout(()=>controller.abort(),45000);
 try{
  const result=await lookup(job.input,controller.signal);
  if(researchJob!==job||draft!==job.event||page!=='add')return;
  showCandidates(job,result);
 }catch(err){
  if(researchJob===job&&draft===job.event&&page==='add')researchError(job,controller.signal.aborted?Error('The search timed out. Try again or choose a different search.'):err);
 }finally{
  clearTimeout(timeout);
  job.busy=false;
  if(researchJob===job&&draft===job.event&&page==='add')renderResearch();
 }
}
function geminiLookup(scan=false,match=draft){
 if(!canUseGemini())return;
 const image=scan?programmePhoto(match,'gemini'):null;
 if(scan&&!image)return;
 return runResearch(scan?'scan-programme':'gemini-match',async (e,signal)=>{
  const parts=[{text:matchPrompt(e)+'\n'+(scan?'Identify the sporting event printed on this programme.':fixtureSearchPrompt(e)+' If search grounding is unavailable, be explicit about uncertainty in notes. '+sourcePreference+(config.grounding?venueLocationPrompt(e):''))}];
  if(image){
   parts.push({inlineData:{mimeType:image.type,data:image.photo.data.slice(image.offset)}});
  }
  const parsed=parseGemini(await googleGemini(parts,signal));
  return {items:parsed.matches,sources:parsed.sources,locationSources:!scan&&config.grounding?parsed.sources:[],label:scan?'Gemini · programme suggestions':parsed.grounded?'Gemini · grounded search references supplied':'Gemini · unverified suggestions'};
 },match,image?.photo);
}
function openaiLookup(match=draft,scan=false){
 if(!canUseChatGPT())return;
 const image=scan?programmePhoto(match,'openai'):null;
 if(scan&&!image)return;
 return runResearch(scan?'openai-scan-programme':'openai-match',async (e,signal)=>{
  const key=openaiKey.trim(),model=config.openaiModel;
  const instructions=matchPrompt(e)+(scan?'':' '+sourcePreference+venueLocationPrompt(e));
  const input=image?[{role:'user',content:[
   {type:'input_text',text:'Identify the sporting event from the printed details in this programme photo.'},
   {type:'input_image',image_url:`data:${image.type};base64,${image.photo.data.slice(image.offset)}`,detail:'auto'}
  ]}]:fixtureSearchPrompt(e);
  const response=await fetch('https://api.openai.com/v1/responses',{
   method:'POST',cache:'no-store',signal,
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
   body:JSON.stringify({
    model,
    instructions,input,
    ...(!scan?{tools:[{type:'web_search'}],tool_choice:'required',include:['web_search_call.action.sources']}:{}),
    max_output_tokens:4096,store:false
   })
  });
  if(!response.ok){
   if(response.status===401)throw Error('OpenAI rejected the API key. Check it in Settings.');
   if(response.status===429)throw Error('OpenAI has limited this request. Check your API quota or try again later.');
   const error=await response.json().catch(()=>null);
   const message=typeof error?.error?.message==='string'?error.error.message:'';
   const detail=message.split(key).join('[redacted]').replace(/\bsk-[A-Za-z0-9_.*-]+/g,'[redacted]').slice(0,300);
   const access=scan?'Check whether this model accepts images.':'Check your model and its web search access.';
   throw Error(`OpenAI could not ${scan?'read the programme photo':'search'} with ${model} (HTTP ${response.status}). ${detail||access}`);
  }
  const data=await response.json();
  const output=data.output||[];
  if(!scan&&!output.some(item=>item.type==='web_search_call'&&item.status==='completed')){
   throw Error('OpenAI did not complete a web search. Try again or choose another ChatGPT model in Settings.');
  }
  const content=output.filter(item=>item.type==='message').flatMap(item=>item.content||[]);
  const text=content.filter(part=>part.type==='output_text');
  if(data.status==='incomplete'||!text.length)throw Error('ChatGPT did not return complete match suggestions. Try a more specific search.');
  let result;
  const raw=text.map(part=>part.text).join('\n');
  const fenced=raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const objectStart=raw.indexOf('{'),objectEnd=raw.lastIndexOf('}');
  const json=fenced?.[1]||(objectStart>=0&&objectEnd>objectStart?raw.slice(objectStart,objectEnd+1):'');
  try{result=JSON.parse(json)}catch{throw Error('ChatGPT could not return readable match details. Try a more specific search.')}
  if(!Array.isArray(result?.matches))throw Error('ChatGPT did not return a match list.');
  const sources=new Map();
  for(const part of text)for(const annotation of part.annotations||[]){
   if(annotation.type!=='url_citation')continue;
   const url=safeUrl(annotation.url);
   if(url)sources.set(url,{title:annotation.title||url,url});
  }
  const consultedSources=new Map();
  for(const item of output){
   if(item.type!=='web_search_call')continue;
   for(const source of item.action?.sources||[]){
    const url=safeUrl(source.url);
    if(url)consultedSources.set(url,{title:source.title||url,url});
   }
  }
  const locationSources=[...sources.values(),...consultedSources.values()];
  const shownSources=sources.size?sources:consultedSources;
  return {
   locationSources,
   items:result.matches.filter(match=>match&&typeof match==='object'&&!Array.isArray(match)).slice(0,5),
   sources:[...shownSources.values()],
   label:scan?'ChatGPT · programme suggestions':shownSources.size?'ChatGPT · web search suggestions':'ChatGPT · suggestions without source links'
  };
 },match,image?.photo);
}
function researchedText(value){
 return typeof value==='string'?value.trim():Number.isFinite(value)?String(value):'';
}
function researchedScorePair(candidate,format){
 if(format==='text')return '';
 const pair=[candidate.homeScore,candidate.awayScore].map(researchedText);
 const validScore=format==='innings'?/^\d/:/^\d+$/;
 return pair.some(Boolean)&&pair.every(score=>!score||validScore.test(score))?pair.join(format==='innings'?' – ':'–'):'';
}
function researchedResult(candidate,sport,home,away,division){
 const result=researchedText(candidate.result),format=scoreFormat(sport);
 const pair=researchedScorePair(candidate,format);
 if(pair)return pair;
 const scores=format==='numeric'?numericScores(result,home,away,division):null;
 return scores?.every(Boolean)?scores.join('–'):result;
}
const researchFieldAliases=new Map([
 ['Tries / scorers',['Try scorers','Tries','Tries scored']],
 ['Attendance figure',['Attendance','Crowd']],
 ['Format',['Match format']],
 ['Innings / overs',['Innings and overs','Overs']],
 ['Days of play',['Days played']],
 ['Winner / strokes',['Winner and strokes']],
 ['Times / distances',['Times and distances']],
 ['Times / placings',['Times and placings']]
]);
const researchFieldKey=key=>norm(key).replace(/ /g,'');
const unknownResearchFields=new Set(['unknown','not available','not reported','not found','not provided','unavailable','n a','na']);
function researchFieldText(value,candidate,depth=0){
 const text=researchedText(value);
 if(text)return unknownResearchFields.has(norm(text))?'':text;
 if(!value||typeof value!=='object'||depth>=3)return '';
 const format=item=>researchFieldText(item,candidate,depth+1);
 if(Array.isArray(value))return value.map(format).filter(Boolean).join(', ');
 const sides=new Map([['home',researchedText(candidate.home)],['away',researchedText(candidate.away)]]);
 return Object.entries(value).map(([key,item])=>{
  const detail=format(item);
  return detail?`${sides.get(key)||key}: ${detail}`:'';
 }).filter(Boolean).join('; ');
}
function researchedFields(candidate,sport,planning){
 const index=record=>new Map(Object.entries(record).map(([key,value])=>[researchFieldKey(key),value]));
 const nested=index(candidate.fields||{}),topLevel=index(candidate);
 // Recognise the form labels and common scorecard names, including flat responses from older lookups.
 const fields=planning?sportFields(sport,true):uniq([...sportFields(sport),'Goalscorers','Attendance figure']);
 return Object.fromEntries(fields.map(field=>{
  const keys=[field,...(researchFieldAliases.get(field)||[])].map(researchFieldKey);
  const supplied=[nested,topLevel].flatMap(values=>keys.map(key=>values.get(key)));
  const value=supplied.map(item=>researchFieldText(item,candidate)).find(Boolean);
  return [field,value];
 }).filter(([,value])=>value));
}
function showCandidates(job,{items,sources,label,locationSources=[]}){
 const ranked=rankedResearchSources(sources);
 const choices=items.length?availableResearchSources(job.event,job.match,ranked):[];
 const links=choices.length?choices:ranked.slice(0,researchSourceLimit);
 job.locationSources=locationSources;
 job.items=items;
 job.sources=choices;
 job.selectedSources=new Set(choices.map((_,index)=>index));
 const references=links.length?`<h3>Search references</h3>${choices.length?'<p class="muted">Choose which links to keep with this memory.</p>':''}<ul class="links">${links.map((source,index)=>`<li class="row">${choices.length?`<input type="checkbox" data-research-source="${index}" aria-label="Keep ${esc(source.title)}">`:''}<a class="grow" href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.title)}</a></li>`).join('')}</ul>`:'';
 job.html=`<h3 role="status">${esc(label)}</h3>${references}${items.length?`<p class="muted">Check the ${job.photo?'programme photo':'source'} before updating. The suggested match details will replace the corresponding details in your draft, including the date.</p>${items.map((m,i)=>{
  const sport=m.sport||job.input.sport;
  const result=future(job.input)?'':researchedScorePair(m,scoreFormat(sport))||m.result;
  return `<div class="card"><h3>${esc(m.title||[m.home,m.away].filter(Boolean).join(' v ')||'Possible event')}</h3><p>${esc([m.date,result,m.competition,m.stage,m.ground].filter(Boolean).join(' · '))}</p>${m.notes?`<p class="muted">${esc(m.notes)}</p>`:''}<button type="button" class="primary full spaced" data-candidate="${i}">Update match details</button></div>`;
 }).join('')}`:'<p class="muted">No candidate matches found. You can enter the details yourself.</p>'}`;
}
function isTeamOnlyTitle(title,home,away,division){
 const words=norm(title),first=norm(division==='women'?unqualifiedTeamName(home):home),second=norm(division==='women'?unqualifiedTeamName(away):away);
 if(!words||!first||!second)return false;
 if(division==='women'){
  const suffix='(?: women(?:s)?(?: team)?| ladies| w)?';
  const separator=' (?:(?:v|vs|versus|against|at|and) )?';
  return new RegExp(`^(?:${first}${suffix}${separator}${second}${suffix}|${second}${suffix}${separator}${first}${suffix})$`).test(words);
 }
 return ['','v','vs','versus','against','at','and'].some(separator=>{
  const between=separator?` ${separator} `:' ';
  return words===first+between+second||words===second+between+first;
 });
}
function applyCandidate(match,sources,locationSources=[],e=draft){
 const additional=e!==draft,planning=future(draft);
 if(additional&&!e.sport)e.sport=draft.sport;
 const text=key=>typeof match[key]==='string'?match[key].trim():'';
 const oldHome=teamName(e.home),oldAway=teamName(e.away),oldDivision=matchDivision(e);
 const oldTitleRepeatsTeams=isTeamOnlyTitle(e.title,oldHome,oldAway,oldDivision)||namedNumericScore(e.title,oldHome,oldAway,oldDivision);
 const sport=text('sport');
 if(sport!==e.sport&&activeSports().some(s=>s.name===sport)){
  e.sport=sport;e.home='';e.away='';e.competition='';e.stage='';e.participants=[];
 }
 if([text('home'),text('away')].some(name=>teamDivision({name})==='women'))e.division='women';
 const division=matchDivision(e);
 const date=parseDateEntry(text('date'));
 if(date&&dateValid(date))e.date=date;
 for(const field of ['home','away']){
  const value=text(field);
  if(value)e[field]=ensureReference('teams',e.sport,value,{division});
 }
 setEventCompetition(e,text('competition'),text('stage'));
 const home=teamName(e.home),away=teamName(e.away),title=text('title');
 const result=planning?'':researchedResult(match,e.sport,home,away,division);
 if(result)e.result=result;
 if(title&&!isTeamOnlyTitle(title,home,away,division)&&!namedNumericScore(title,home,away,division))e.title=title;
 else if(oldTitleRepeatsTeams||isTeamOnlyTitle(e.title,home,away,division)||namedNumericScore(e.title,home,away,division))e.title='';
 const ground=text('ground');
 const addsLocation=!additional&&ground&&applySuggestedGround(e,match,ground,text('town'),locationSources);
 Object.assign(e.fields??={},researchedFields(match,e.sport,planning));
 for(const source of availableResearchSources(draft,e,sources)){
  draft.sources.push({id:uid(),title:source.title,url:source.url,...(additional?{gameId:e.id}:{})});
 }
 dirty=true;
 researchJob.items=null;
 researchJob.sources=null;
 researchJob.html=`<p class="muted" role="status">Match details updated. ${addsLocation?'The ground’s map location will be added when you save. ':''}Review them before saving.</p>`;
 if(additional){renderEventGames();videoList()}else edit();
}
const englishArchiveSource='https://github.com/seanelvidge/England-football-results';
const archiveTeamAliases={
 bournemouth:'afc bournemouth',brighton:'brighton hove albion','brighton and hove albion':'brighton hove albion',wolves:'wolverhampton wanderers',
 tottenham:'tottenham hotspur',newcastle:'newcastle united',leeds:'leeds united',
 'west ham':'west ham united','west brom':'west bromwich albion',qpr:'queens park rangers'
};
function leagueTeamKey(value){
 const key=norm(value).replace(/\butd\b/g,'united').replace(/ (?:fc|afc)$/,'');
 return archiveTeamAliases[key]||key;
}
async function footballArchiveLookup(match=draft){
 return runResearch('football-archive',async (e,signal)=>{
  const {date}=e;
  const home=ref('teams',e.home),away=ref('teams',e.away);
  if(!leagueArchiveApplies(e))throw Error('The league archive covers senior men’s football. Try web research for this match.');
  if((!home&&!away)||!date||!dateValid(date))throw Error('Choose a team and enter a valid match date, month or year.');
  const indexFile=await fetch('./data/english-league-index.json',{signal});
  if(!indexFile.ok)throw Error('The league archive index could not be loaded.');
  const index=await indexFile.json(),year=date.slice(0,4);
  const range=index.years[year];
  const sources=[{title:'English Football League Data · Sean Elvidge (CC BY 4.0)',url:englishArchiveSource+'#licence-and-attribution'}];
  if(!range)throw Error('The English league archive has no results for '+year+'. It covers the top four men’s divisions from 1888 through '+displayDate(index.through)+'.');
  const url=`https://raw.githubusercontent.com/seanelvidge/England-football-results/${index.commit}/League_Results.csv?year=${year}`;
  const response=await fetch(url,{headers:{Range:`bytes=${range[0]}-${range[1]}`},signal});
  if(response.status!==206){
   await response.body?.cancel();
   throw Error('The league archive could not provide this year. Try again online, or use web research.');
  }
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength!==range[1]-range[0]+1)throw Error('The league archive returned an incomplete year. Try again.');
  const rows=parseCSV(new TextDecoder().decode(bytes));
  const keys=team=>new Set(team?[team.name,...String(team.aliases||'').split(/[|;,]/)].map(leagueTeamKey).filter(Boolean):[]);
  const homeKeys=keys(home),awayKeys=keys(away);
  const fits=(names,key)=>!names.size||names.has(key);
  const items=[];
  for(const [matchDate,,homeName,awayName,score,,,competition,tier,,expunged] of rows.reverse()){
   if(!matchDate.startsWith(date))continue;
   const h=leagueTeamKey(homeName),a=leagueTeamKey(awayName);
   const forward=fits(homeKeys,h)&&fits(awayKeys,a),reverse=fits(homeKeys,a)&&fits(awayKeys,h);
   if(!forward&&!reverse)continue;
   const preferredHome=homeKeys.has(h)?home.name:awayKeys.has(h)?away.name:homeName;
   const preferredAway=awayKeys.has(a)?away.name:homeKeys.has(a)?home.name:awayName;
   items.push({sport:'Football',date:matchDate,home:preferredHome,away:preferredAway,
    result:score,competition:footballDivision(competition,matchDate,Number(tier))?.name||competition,notes:expunged==='1'?'This result was later expunged.':''});
   if(items.length===40)break;
  }
  return {items,sources,label:'English league archive · candidate fixtures'};
 },match);
}
function youtubeSearch(){let e=draft;const useWorker=workerResearchReady(),canSearch=useWorker||Boolean(youtubeKey.trim());modal('Find footage',`<p class="muted">Search for footage of this specific match, then save the correct link.</p><input id="ytQuery" value="${esc(youtubeQuery(e))}"><div class="stack spaced">${canSearch?'<button type="button" class="primary" id="ytInApp">Search videos in app</button>':''}<button type="button" class="${canSearch?'secondary':'primary'}" id="ytExternal">Open YouTube search</button><button class="secondary" data-act="video-add">Paste a video link</button></div><div id="ytResults"></div>`);$('ytExternal').onclick=()=>window.open(ytSearchURL(e,$('ytQuery').value.trim()),'_blank','noopener');if(!canSearch)return;const inApp=$('ytInApp');inApp.onclick=async()=>{let q=$('ytQuery').value.trim(),out=$('ytResults');out.innerHTML='<p class="muted spaced">Searching…</p>';try{let data;if(useWorker)data=await requestWorker('youtube',{query:q});else{let r=await fetch('https://www.googleapis.com/youtube/v3/search?'+new URLSearchParams({part:'snippet',type:'video',maxResults:'15',q,key:youtubeKey.trim()}));data=await r.json();if(!r.ok)throw Error(data.error?.message||'YouTube search failed.')}if(!$('ytResults')||draft!==e)return;const hits=(data.items||[]).filter(x=>x.id?.videoId).map(x=>({id:x.id.videoId,title:x.snippet?.title||'Video',channel:x.snippet?.channelTitle||'',url:'https://www.youtube.com/watch?v='+encodeURIComponent(x.id.videoId)}));$('ytResults').innerHTML=hits.length?hits.map((v,i)=>`<div class="card"><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a><p class="muted">${esc(v.channel)}</p><button class="primary full spaced" data-video-hit="${i}">Save this link</button></div>`).join(''):'<p class="muted spaced">No footage found. Try a different search.</p>';$('ytResults').onclick=ev=>{let b=ev.target.closest('[data-video-hit]');if(!b)return;let v=hits[+b.dataset.videoHit];if(!e.videos.some(x=>x.url===v.url))e.videos.push({id:uid(),title:v.title,url:v.url});dirty=true;videoList();b.textContent='Saved ✓';b.disabled=true;flash('Video link attached.')};}catch(err){if($('ytResults'))$('ytResults').innerHTML=`<div class="notice warn">${esc(err.message)}</div>`}}}
function addEventLink(video,event){
 if(!event||(video&&future(event)))return;
 const collection=state,isDraft=page==='add'&&event===draft,key=video?'videos':'sources';
 modal(video?'Add a video':'Add a link',`<label for="eventLinkUrl">${video?'YouTube or other video link':'Web address'}</label><input id="eventLinkUrl" type="url" placeholder="https://…"><label for="eventLinkTitle">Label (optional)</label><input id="eventLinkTitle" placeholder="${video?'Match highlights':'Match report'}"><button type="button" id="saveEventLink" class="primary full spaced">${video?'Save video link':'Save link'}</button>`);
 const save=$('saveEventLink');
 save.onclick=async()=>{
  if(save.disabled)return;
  if(isDraft?event!==draft:state!==collection||!state.events.includes(event))return;
  const url=safeUrl($('eventLinkUrl').value.trim());
  if(!url)return flash('Enter a valid HTTP or HTTPS link.');
  const links=event[key]??=[];
  if(links.some(link=>safeUrl(link.url)===url))return flash('That link is already attached.');
  links.push({id:uid(),title:$('eventLinkTitle').value.trim()||url,url});
  if(isDraft){dirty=true;closeModal();videoList();return}
  save.disabled=true;
  event.updatedAt=new Date().toISOString();
  let saved=false;
  try{await persist();saved=true}catch(error){console.error(error);}
  if(save.isConnected)closeModal();
  if(page==='detail'&&detailId===event.id)render();
  if(saved)flash(video?'Video link added.':'Link added.');
 };
}
function photoEdit(id){let p=draft.photos.find(x=>x.id===id);modal('Edit photograph',`<label for="photoEditCat">Category</label><select id="photoEditCat">${cats.map(c=>`<option ${p.category===c?'selected':''}>${c}</option>`).join('')}</select><label for="photoCaption">Caption</label><input id="photoCaption" value="${esc(p.caption||'')}"><button class="primary full spaced" id="savePhotoLabel">Save label</button>`);$('savePhotoLabel').onclick=()=>{p.category=$('photoEditCat').value;p.caption=$('photoCaption').value;dirty=true;closeModal();photoGallery()}}
async function action(act,b){const id=b.dataset.id,kind=b.dataset.kind,e=state.events.find(x=>x.id===id);switch(act){
 case 'new-event':nav('add');break;
 case 'scan-new':
 case 'photo-new':
  nav('add');
  if(page==='add'){
   const input=$('photosInput'),category=$('photoCategory');
   if(act==='scan-new'){
    category.value='Programme';
    input.click();
   }else{
    chooseQuickPhotographs(input,type=>{
     category.value=type;
     category.scrollIntoView({block:'center'});
    });
   }
  }
  break;
 case 'plan-new':nav('add',{status:'planned'});break;
 case 'settings':nav('settings');break;
 case 'archive':nav('archive');break;
 case 'open-event':closeModal();if(page==='add'&&dirty&&!confirm('Leave this unsaved memory?'))break;if(page==='add')clearWebResearchDraft();detailId=id;page='detail';dirty=false;render();window.scrollTo(0,0);break;
 case 'cancel-edit':nav('archive');break;
 case 'pick':picker(kind,b.dataset.field,{division:kind==='teams'?matchDivision(draft):undefined});break;
 case 'game-add':{
  const game={id:uid(),sport:draft.sport,title:'',home:'',away:'',date:'',result:'',division:'men',competition:'',stage:'',fields:{}};
  openGameCards.add(game);
  draft.games=[...eventGames(draft),game];dirty=true;renderEventGames();
  $(`game-${game.id}-home`).focus();
  break;
 }
 case 'game-remove':{
  const game=eventGames(draft).find(g=>g.id===id);
  if(hasGameDetails(game)&&!confirm('Remove this match from the event?'))break;
  if(researchJob?.match===game){researchJob.controller.abort();researchJob=null}
  draft.games=eventGames(draft).filter(g=>g.id!==id);dirty=true;renderEventGames();
  main.querySelector('[data-act="game-add"]').focus();
  break;
 }
 case 'game-pick':{
  const game=eventGames(draft).find(g=>g.id===id),field=b.dataset.field;
  picker(kind,field,{sport:game.sport||draft.sport,current:game[field],date:game.date||draft.date,division:kind==='teams'?matchDivision(game):undefined,callback:reference=>{
   game[field]=reference;dirty=true;closeModal();renderEventGames();
   $(`game-${id}-${field}`).focus();
  }});
  break;
 }
 case 'match-division':{
  const match=id?eventGames(draft).find(g=>g.id===id):draft;
  match.division=b.dataset.division;dirty=true;
  updateLeagueArchiveVisibility(match,b);
  for(const control of b.parentElement.querySelectorAll('[data-division]')){
   const active=control.dataset.division===match.division;
   control.classList.toggle('active',active);control.setAttribute('aria-pressed',active);
  }
  break;
 }
 case 'suggest-ground':draft.venue=id;dirty=true;edit();break;
 case 'set-today':draft.date=today();dirty=true;edit();break;
 case 'save-event':if(b.disabled)break;b.disabled=true;try{await saveEvent()}finally{b.disabled=false}break;
 case 'save-separate':closeModal();await saveEvent(true);break;
 case 'merge-draft':{if(!e||!draft)break;if(!confirm('Combine these records? Existing conflicting values will be kept; alternative details will be preserved in the notes.'))break;let merged=mergeEvents(e,validatedEvent(draft));if(state.events.some(x=>x.id===draft.id&&x.id!==e.id))state.events=state.events.filter(x=>x.id!==draft.id);await commitEvent(merged);break}
 case 'edit-event':nav('add',{draft:structuredCloneSafe(e),force:true});break;
 case 'mark-attended':await markAttended(e,b);break;
 case 'calendar-event':calendar(e);break;
 case 'delete-event':if(confirm('Delete this memory and its attached photographs from this device? Older backup copies may still contain it.')){state.events=state.events.filter(x=>x.id!==id);await persist();nav('archive',{force:true});flash('Memory deleted.')}break;
 case 'download-photo':{let p=state.events.find(x=>x.id===detailId)?.photos.find(p=>p.id===id);if(p){let r=await fetch(p.data);download(await r.blob(),p.name||'photograph.jpg')}break}
 case 'choose-companions':chooseCompanions();break;
 case 'edit-photo':photoEdit(id);break;
 case 'remove-photo':if(confirm('Remove this photograph from the draft?')){draft.photos=draft.photos.filter(x=>x.id!==id);dirty=true;photoGallery();dupHint()}break;
 case 'gemini-match':
 case 'openai-match':
 case 'football-archive':{
  const match=b.dataset.gameId?eventGames(draft).find(game=>game.id===b.dataset.gameId):draft;
  if(!match)break;
  if(act==='gemini-match')await geminiLookup(false,match);
  if(act==='openai-match')await openaiLookup(match);
  if(act==='football-archive')await footballArchiveLookup(match);
  break;
 }
 case 'scan-programme':await geminiLookup(true);break;
 case 'openai-scan-programme':await openaiLookup(draft,true);break;
 case 'youtube-search':if(!future(draft))youtubeSearch();break;
 case 'video-add':addEventLink(true,id?e:draft);break;
 case 'source-add':addEventLink(false,id?e:draft);break;
 case 'source-remove':draft.sources=draft.sources.filter((_,index)=>index!==Number(id));dirty=true;videoList();break;
 case 'video-remove':draft.videos=draft.videos.filter(v=>v.id!==id);dirty=true;videoList();break;
 case 'map-mode':mapMode=id;grounds();break;
 case 'ground-memories':groundMemories(id);break;
 case 'edit-ground':referenceEditor('grounds',ref('grounds',id),'Football',()=>{closeModal();render()});break;
 case 'map-ground-search':window.open('https://www.openstreetmap.org/search?query='+encodeURIComponent(($('refName')?.value||'')+' '+($('refCity')?.value||'')),'_blank','noopener');break;
 case 'export-all':exportSelection=new Set(state.events.filter(x=>matches(x,exportFilter)).map(x=>x.id));exportPage();break;
 case 'export-none':exportSelection.clear();exportPage();break;
 case 'create-photo-zip':await createPhotoZip();break;
 case 'share-photo-zip':await sharePhotoZip();break;
 case 'preview-book':previewBook();break;
 case 'close-book':closeBook();break;
 case 'create-pdf':await createBookFile();break;
 case 'share-pdf':await shareBookFile();break;
 case 'csv':csvExport();break;
 case 'xlsx':xlsxExport();break;
 case 'backup-export':await exportBackup();break;
 case 'backup-import':$('backupInput').click();break;
 case 'csv-import':$('csvInput').click();break;
 case 'save-cloud':{let oldEndpoint=config.endpoint,oldToken=config.token;config.endpoint=$('cloudEndpoint').value.trim();config.token=$('cloudToken').value.trim();config.auto=$('cloudAuto').checked;if(config.auto&&!cloudReady()){config.auto=false;flash('Set the HTTPS endpoint and access token before enabling automatic backup.')}if(oldEndpoint!==config.endpoint||oldToken!==config.token){config.lastCloudRevision=-1;config.lastCloud=''}cfg();scheduleAuto();settings();flash('Backup settings saved.');break}
 case 'cloud-save':await cloudSave(true);break;
 case 'cloud-restore':await cloudRestore();break;
 case 'save-research':{
  const useWorker=$('useWorker').checked,enabled=aiEnabled();
  const viaWorker=useWorker&&cloudReady();
  const nextGeminiKey=enabled?$('geminiKey').value.trim():geminiKey;
  const model=enabled?$(viaWorker?'geminiWorkerModel':'geminiModel').value.trim():config.geminiModel;
  if(enabled&&(nextGeminiKey||viaWorker)&&!/^[a-zA-Z0-9._-]+$/.test(model))return flash('Choose a valid Gemini model before saving research settings.');
  const nextOpenAIKey=enabled?$('openaiKey').value.trim():openaiKey;
  const rememberOpenAIKey=enabled?$('rememberOpenAIKey').checked:config.rememberOpenAIKey;
  const openaiModel=enabled?$('openaiModel').value||(!nextOpenAIKey?config.openaiModel:''):config.openaiModel;
  if(enabled&&!openaiModel)return flash('Choose a ChatGPT model before saving research settings.');
  const keys={geminiKey:nextGeminiKey,youtubeKey:$('youtubeKey').value.trim(),...(rememberOpenAIKey&&nextOpenAIKey?{openaiKey:nextOpenAIKey}:{})};
  try{
   if(Object.values(keys).some(Boolean))localStorage.setItem(researchKeysStorage,JSON.stringify(keys));
   else localStorage.removeItem(researchKeysStorage);
  }catch{return flash('Could not save the API keys on this device.')}
  ({geminiKey,youtubeKey}=keys);
  openaiKey=nextOpenAIKey;config.openaiModel=openaiModel;config.rememberOpenAIKey=rememberOpenAIKey;
  config.aiEnabled=enabled;config.geminiModel=model||config.geminiModel;if(enabled)config.grounding=$('geminiGrounding').checked;config.useWorker=useWorker;
  cfg();settings();flash('Research settings saved on this device.');break;
 }
 case 'manage-refs':manageRefs(kind);break;
 case 'manage-sports':manageSports();break;
 case 'add-sport':await addSport(false);break;
 case 'edit-sport':editSport(id);break;
 case 'sport-remove':await setSportRemoved(id,true,b);break;
 case 'sport-restore':await setSportRemoved(id,false,b);break;
 case 'manage-links':manageLinks();break;
 case 'link-new':editLink('');break;
 case 'link-edit':editLink(id);break;
 case 'fav-add':favouriteAdd();break;
 case 'fav-sport':picker('teams','favourite',{sport:id,callback:async tid=>{if(tid&&!state.favourites.includes(tid)){state.favourites.push(tid);await persist()}closeModal();settings()}});break;
 case 'fav-remove':state.favourites=state.favourites.filter(x=>x!==id);await persist();settings();break;
 case 'duplicates':duplicates();break;
 case 'merge-existing':{let a=state.events.find(x=>x.id===b.dataset.a),c=state.events.find(x=>x.id===b.dataset.b);if(a&&c&&confirm('Combine these two memories? The first record’s conflicting values are retained; other details are preserved in notes.')){let m=mergeEvents(a,c);m.updatedAt=new Date().toISOString();state.events=state.events.filter(x=>x.id!==a.id&&x.id!==c.id);state.events.push(m);await persist();render();duplicates();flash('Records combined.')}break}
 case 'persistent':if(navigator.storage?.persist){let ok=await navigator.storage.persist();flash(ok?'Browser granted persistent storage. Keep backups too.':'Browser did not grant persistent storage. Keep backups.')}else flash('Persistent storage request not supported by this browser.');break;
 }}
$('closeModal').onclick=closeModal;$('overlay').onclick=ev=>{if(ev.target===$('overlay'))closeModal()};document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!$('overlay').hidden)closeModal()});$('settingsBtn').onclick=()=>nav('settings');$('nav').onclick=ev=>{let b=ev.target.closest('[data-page]');if(b)nav(b.dataset.page)};
document.addEventListener('click',async ev=>{const link=ev.target.closest('[data-web-research]');if(link){await openWebResearch(ev,link);return}let b=ev.target.closest('[data-act]');if(!b)return;if(b.dataset.act.startsWith('picker-'))return;try{await action(b.dataset.act,b)}catch(err){fail(err)}});
window.addEventListener('online',()=>{if(state){scheduleAuto()}if(page==='map'&&!mapObj)grounds()});window.addEventListener('beforeunload',ev=>{if(dirty&&!leavingForWebResearch){ev.preventDefault();ev.returnValue=''}});
window.addEventListener('pageshow',returnFromWebResearch);
document.addEventListener('visibilitychange',returnFromWebResearch);
async function start(){
 const launch=$('launch');
 if(launch)launch.setAttribute('data-opening','');
 try{
  db=await openDB();
  state=await loadCollection();
  const returnPosition=await restoreWebResearchDraft();
  render();
  if(returnPosition)reopenWebResearch(returnPosition);
  scheduleAuto();
  if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('./sw.js').catch(console.warn);
 }catch(err){
  console.error(err);
  main.innerHTML=`<div class="card"><h1>Storage is unavailable</h1><p class="notice warn">${esc(err.message||'The browser could not open the archive.')}</p><p>Open the app in Safari or a normal browser tab, rather than a file preview or private browsing mode. No collection has been overwritten.</p></div>`;
 }finally{
  launch?.remove();
  document.documentElement.removeAttribute('data-launching');
 }
}
start();
