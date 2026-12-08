import http from 'node:http';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {roster,credentials} from './party-credentials.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { missions, prompts } from './content.js';
const rooms = new Map();
const PARTY='PARTY9';
const stateFile=process.env.PARTY_STATE_FILE||'.party-state.json';
const attempts=new Map();
const hashes=process.env.PARTY_CREDENTIAL_HASHES?JSON.parse(process.env.PARTY_CREDENTIAL_HASHES):credentials;
function save(){if(stateFile===':memory:')return;const r=rooms.get(PARTY);if(!r)return;const json=JSON.stringify(r,(_,v)=>v instanceof Map?{__partyMap:[...v]}:v);writeFileSync(stateFile+'.tmp',json,{mode:0o600});renameSync(stateFile+'.tmp',stateFile);}
try{if(stateFile!==':memory:'){const saved=JSON.parse(readFileSync(stateFile,'utf8'),(_,v)=>v&&Array.isArray(v.__partyMap)?new Map(v.__partyMap):v);if(saved.code===PARTY&&saved.players instanceof Map)rooms.set(PARTY,saved);}}catch(e){if(e.code!=='ENOENT')throw e;}
function verifyPlayer(b,req){const name=String(b.name||''),password=b.password;
 const now=Date.now(),key=(req.socket.remoteAddress||'unknown')+':'+(roster.includes(name)?name:'unknown'),old=attempts.get(key);
 if(old&&old.until>now&&old.count>=8)fail('Too many attempts. Try again in one minute.',429);
 const record=roster.includes(name)?hashes[name]:null;
 if(!record||typeof password!=='string'||password.length>128||!timingSafeEqual(scryptSync(password,record[0],32),Buffer.from(record[1],'hex'))){attempts.set(key,{count:old&&old.until>now?old.count+1:1,until:now+60000});fail('Incorrect name or password.',401);}
 attempts.delete(key);return name;}
function party(){let r=rooms.get(PARTY);if(!r){r={code:PARTY,game:'sabotage',phase:'lobby',settings:{...defaults},players:new Map(),host:null,last:Date.now()};rooms.set(PARTY,r);}return r;}
function login(b,req){const name=verifyPlayer(b,req),r=party();let p=playerList(r).find(p=>p.name===name);if(!p){if(r.phase!=='lobby')fail('A game is already underway. Join when Gerti returns to the lobby.',409);p=addPlayer(r,name);}if(name==='Gerti')r.host=p.id;r.last=Date.now();save();return {code:r.code,token:p.token,state:view(r,p)};}
const games = {sabotage:3,wink:4,charades:4};
const defaults = {missions:3,duration:30,difficulty:'mixed',style:'mixed',accusations:false,killers:1,detective:false,wrong:'eliminate',teams:2,seconds:60,rounds:3};
const random = n=>randomInt(n);
const shuffle = arr=>{let a=[...arr]; for(let i=a.length-1;i>0;i--){let j=random(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const id=()=>randomBytes(16).toString('hex');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const playerList=r=>[...r.players.values()];
const cleanName=name=>{let n=String(name||'').trim();if(!n||n.length>24)fail('Enter a nickname between 1 and 24 characters.');return n;};
const int=(v,min,max,fallback)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):fallback;
function addPlayer(r,name){name=cleanName(name);if(playerList(r).some(p=>p.name.toLowerCase()===name.toLowerCase()))fail('That nickname is already taken.');if(!roster.includes(name))fail('Not on the guest list.',403);if(r.players.size>=9)fail('All nine places are filled.');let p={id:id(),token:id(),name,history:{sabotage:[],wink:[],charades:[]}};r.players.set(p.id,p);return p;}
function settings(s={}){return {missions:int(s.missions,1,5,3),duration:[0,15,30,60].includes(Number(s.duration))?Number(s.duration):30,difficulty:['easy','medium','hard','mixed'].includes(s.difficulty)?s.difficulty:'mixed',style:['innocent','chaotic','mixed'].includes(s.style)?s.style:'mixed',accusations:s.accusations===true,killers:int(s.killers,1,3,1),detective:s.detective===true,wrong:s.wrong==='mute'?'mute':'eliminate',teams:int(s.teams,2,4,2),seconds:[30,60,90].includes(Number(s.seconds))?Number(s.seconds):60,rounds:int(s.rounds,1,10,3)};}
function finish(r,reason){if(r.phase==='results')return;r.phase='results';r.result=reason;const s=r.state;for(const p of playerList(r)){const h=p.history||(p.history={sabotage:[],wink:[],charades:[]});const entry={at:Date.now(),result:reason};if(r.game==='sabotage')Object.assign(entry,{score:sabotageScore(r,p.id),missions:s.missions[p.id].map(m=>({...m}))});else if(r.game==='wink')Object.assign(entry,{role:s.roles[p.id],alive:s.alive[p.id]});else{const team=s.teams.findIndex(t=>t.includes(p.id));Object.assign(entry,{team:team+1,teamScore:s.scores[team],correct:s.correctBy?.[p.id]||0});}h[r.game].push(entry);}save();}
function winkCheck(r){let living=playerList(r).filter(p=>r.state.alive[p.id]);let k=living.filter(p=>r.state.roles[p.id]==='Grinch').length;if(!k)finish(r,'The elves win! All Grinches have been caught.');else if(k>=living.length-k)finish(r,'The Grinch team wins!');}
function nextPrompt(r){let s=r.state;if(!s.deck.length)s.deck=shuffle(prompts.filter(p=>r.settings.style==='mixed'||p.style===r.settings.style));s.prompt=s.deck.pop().text;}
function nextTurn(r){let s=r.state;if(s.turn+1>=r.settings.rounds*r.settings.teams){let best=Math.max(...s.scores);let winners=s.scores.map((v,i)=>v===best?i+1:null).filter(Boolean);finish(r,winners.length>1?`Tie: teams ${winners.join(', ')}!`:`Team ${winners[0]} wins!`);return;}s.turn++;s.team=s.turn%r.settings.teams;let members=s.teams[s.team];s.actor=members[Math.floor(s.turn/r.settings.teams)%members.length];s.deadline=null;s.prompt=null;s.waiting=true;}
function tick(r){if(r.phase!=='playing')return;let s=r.state;if(r.game==='sabotage'&&s.deadline&&Date.now()>=s.deadline)endSabotage(r);if(r.game==='charades'&&s.deadline&&Date.now()>=s.deadline){nextTurn(r);save();}}
function endSabotage(r){let scores=playerList(r).map(p=>({name:p.name,score:sabotageScore(r,p.id)}));let best=Math.max(...scores.map(p=>p.score));finish(r,`${scores.filter(p=>p.score===best).map(p=>p.name).join(', ')} ${scores.filter(p=>p.score===best).length===1?'wins':'tie'} with ${best} points!`);}
function sabotageScore(r,pid){return r.state.missions[pid].filter(m=>m.done&&!m.caught).length-(r.state.penalties[pid]||0);}
function start(r){if(r.players.size<games[r.game])fail(`At least ${games[r.game]} players required.`);let ps=playerList(r),cfg=r.settings;r.phase='playing';r.result=null;
 if(r.game==='sabotage'){let pool=shuffle(missions.filter(m=>(cfg.difficulty==='mixed'||m.difficulty===cfg.difficulty)&&(cfg.style==='mixed'||m.style===cfg.style)));if(pool.length<cfg.missions){r.phase='lobby';fail('Not enough missions with these filters. Try mixed difficulty or humour.');}let assigned={};for(let p of ps){let used=new Set();assigned[p.id]=[];for(let i=0;i<cfg.missions;i++){if(!pool.length)pool=shuffle(missions.filter(m=>(cfg.difficulty==='mixed'||m.difficulty===cfg.difficulty)&&(cfg.style==='mixed'||m.style===cfg.style)));let ix=pool.findIndex(m=>!used.has(m.text));if(ix<0){pool=shuffle(missions.filter(m=>(cfg.difficulty==='mixed'||m.difficulty===cfg.difficulty)&&(cfg.style==='mixed'||m.style===cfg.style)));ix=pool.findIndex(m=>!used.has(m.text));}let m=pool.splice(ix,1)[0];used.add(m.text);let target=shuffle(ps.filter(x=>x.id!==p.id))[0];assigned[p.id].push({id:id(),text:m.text.replaceAll('{target}',target.name),done:false,caught:false});}}r.state={missions:assigned,penalties:{},accusations:[],deadline:cfg.duration?Date.now()+cfg.duration*60000:null};}
 if(r.game==='wink'){let max=Math.floor((ps.length-1)/2);if(cfg.killers>max){r.phase='lobby';fail(`With ${ps.length} players, choose at most ${max} killers.`);}let order=shuffle(ps);let roles={},alive={},muted={},investigations={};order.forEach((p,i)=>{roles[p.id]=i<cfg.killers?'Grinch':cfg.detective&&i===cfg.killers?'Santa':'Elf';alive[p.id]=true;});r.state={roles,alive,muted,investigations,events:[]};}
 if(r.game==='charades'){if(ps.length<cfg.teams*2){r.phase='lobby';fail('Each team needs at least two players.');}let teams=Array.from({length:cfg.teams},()=>[]);shuffle(ps).forEach((p,i)=>teams[i%cfg.teams].push(p.id));r.state={teams,scores:teams.map(()=>0),correctBy:{},turn:-1,team:0,actor:null,deadline:null,prompt:null,waiting:true,deck:shuffle(prompts.filter(p=>cfg.style==='mixed'||p.style===cfg.style))};nextTurn(r);}
}
function view(r,p){tick(r);let data={code:r.code,game:r.game,phase:r.phase,settings:r.settings,host:r.host,me:p.id,players:playerList(r).map(x=>({id:x.id,name:x.name})),result:r.result,history:p.history||{sabotage:[],wink:[],charades:[]},serverNow:Date.now()};if(r.phase==='lobby')return data;let s=r.state;
 if(r.game==='sabotage'){data.deadline=s.deadline;data.mine=s.missions[p.id];data.score=sabotageScore(r,p.id);data.accusationUsed=s.accusations.some(a=>a.by===p.id);if(r.phase==='results')data.results=playerList(r).map(x=>({name:x.name,score:sabotageScore(r,x.id),missions:s.missions[x.id]}));}
 if(r.game==='wink'){data.role=s.roles[p.id];data.alive=s.alive;data.muted=!!s.muted[p.id];data.events=s.events.slice(-8);data.investigation=s.investigations[p.id]||null;if(r.phase==='results')data.roles=s.roles;}
 if(r.game==='charades'){Object.assign(data,{teams:s.teams,scores:s.scores,turn:s.turn,team:s.team,actor:s.actor,deadline:s.deadline,waiting:s.waiting});if(p.id===s.actor&&r.phase==='playing')data.prompt=s.prompt;}
 return data;}
function host(r,p){if(r.host!==p.id)fail('Only the host can do that.',403);}
function action(r,p,a,b){tick(r);let s=r.state,c=r.settings;
 if(a==='configure'){host(r,p);if(r.phase!=='lobby')fail('Return to the lobby first.');if(b.game&&games[b.game])r.game=b.game;r.settings=settings({...c,...b.settings});return;}
 if(a==='start'){host(r,p);if(r.phase!=='lobby')fail('Game is already running.');start(r);return;}
 if(a==='lobby'){host(r,p);if(r.phase==='playing')fail('End the game before returning to the lobby.');r.phase='lobby';r.state=null;r.result=null;return;}
 if(a==='kick')fail('The guest list is fixed for this party.',403);
 if(a==='end'){host(r,p);if(r.phase!=='playing')fail('No active game.');if(r.game==='sabotage')endSabotage(r);else if(r.game==='charades'){let best=Math.max(...s.scores);let w=s.scores.map((v,i)=>v===best?i+1:null).filter(Boolean);finish(r,w.length>1?`Tie: teams ${w.join(', ')}!`:`Team ${w[0]} wins!`);}else finish(r,'Game ended by the host.');return;}
 if(r.phase!=='playing')fail('The game is not active.');
 if(r.game==='sabotage'){
  if(a==='complete'){let m=s.missions[p.id].find(x=>x.id===b.mission);if(!m||m.caught)fail('Mission unavailable.');m.done=!!b.done;return;}
  if(a==='accuse'){if(!c.accusations)fail('Accusations disabled.');if(s.accusations.some(x=>x.by===p.id))fail('You already accused someone.');let target=r.players.get(b.target);if(!target||target.id===p.id)fail('Choose another player.');let guess=String(b.guess||'').trim().toLowerCase();if(guess.length<5)fail('Describe the mission you suspect.');let normalize=t=>t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,'').trim();let m=s.missions[target.id].find(x=>!x.caught&&normalize(x.text)===normalize(guess));s.accusations.push({by:p.id,target:target.id});if(m)m.caught=true;else s.penalties[p.id]=(s.penalties[p.id]||0)+1;return;}
 }
 if(r.game==='wink'){
  if(!s.alive[p.id])fail('You are eliminated.');
  if(a==='eliminated'){if(s.roles[p.id]==='Grinch')fail('Grinches cannot self-eliminate.');s.alive[p.id]=false;s.events.push(`${p.name} was eliminated.`);winkCheck(r);return;}
  if(a==='accuse'){if(s.muted[p.id])fail('You have lost your accusation rights.');let t=r.players.get(b.target);if(!t||t.id===p.id||!s.alive[t.id])fail('Choose a living player.');if(s.roles[t.id]==='Grinch'){s.alive[t.id]=false;s.events.push(`${p.name} caught ${t.name}!`);}else{if(c.wrong==='mute')s.muted[p.id]=true;else s.alive[p.id]=false;s.events.push(`${p.name} made an incorrect accusation.`);}winkCheck(r);return;}
  if(a==='investigate'){if(s.roles[p.id]!=='Santa'||s.investigations[p.id])fail('Investigation unavailable.');let t=r.players.get(b.target);if(!t||t.id===p.id||!s.alive[t.id])fail('Choose another living player.');s.investigations[p.id]=`${t.name} ${s.roles[t.id]==='Grinch'?'is a Grinch':'is not a Grinch'}.`;return;}
 }
 if(r.game==='charades'){
  if(p.id!==s.actor)fail('Only the current actor can do that.',403);
  if(a==='begin'){if(!s.waiting)fail('Round already started.');s.waiting=false;s.deadline=Date.now()+c.seconds*1000;nextPrompt(r);return;}
  if(a==='correct'||a==='skip'){if(s.waiting||!s.deadline)fail('Start the round first.');if(a==='correct'){s.scores[s.team]++;s.correctBy[p.id]=(s.correctBy[p.id]||0)+1;}nextPrompt(r);return;}
  if(a==='endturn'){if(s.waiting)fail('Start the round first.');nextTurn(r);return;}
 }
 fail('Action not available.');}
const reply=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
async function body(req){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16000)fail('Request too large.',413);}try{return JSON.parse(raw||'{}');}catch{fail('Invalid JSON.');}}
export const wheelChance=count=>Math.min(1,.05*Math.pow(1.06,count));
export function wheelRoll(count,modeDraw,outcomeDraw){
 const chance=wheelChance(count),sudden=modeDraw<chance;
 const weights=sudden?[5,5,5,85]:[25,25,40,10];
 const names=['Malibu','Baileys','Vodka','Raki'];
 let cumulative=0,index=0;
 for(;index<3;index++){cumulative+=weights[index]/100;if(outcomeDraw<cumulative)break;}
 return {name:names[index],sudden,chanceUsed:chance,count:count+1,nextChance:wheelChance(count+1)};
}
function wheelData(p){return p.wheel||(p.wheel={count:0,last:null,requests:new Map(),powers:{blessing:0,glove:0}});}
function tokens(r){return r.wheelTokens||(r.wheelTokens=new Map());}
function addToken(r,owner,name,from){const t={id:id(),owner:owner.id,name,from,at:Date.now()};tokens(r).set(t.id,t);return t;}
export function bonusPower(draw){return draw<.05?'blessing':draw<.10?'glove':null;}
function wheelStatus(r,p){const w=wheelData(p);return {player:p.name,playerId:p.id,count:w.count,nextChance:wheelChance(w.count),last:w.last,powers:w.powers,players:playerList(r).map(x=>({id:x.id,name:x.name,count:x.wheel?.count||0})),pending:[...tokens(r).values()].filter(t=>r.players.has(t.owner)).map(t=>({...t,ownerName:r.players.get(t.owner).name}))};}
function usePower(r,p,b){
 const w=wheelData(p),kind=b.powerAction;
 if(kind==='blessing'){
  if(w.powers.blessing<1)fail('You do not have Choppolos Blessing.');
  if(!Array.isArray(b.targets)||b.targets.length!==2||new Set(b.targets).size!==2)fail('Choose two different players.');
  const targets=b.targets.map(i=>r.players.get(i));if(targets.some(t=>!t||t.id===p.id))fail('Choose two other players.');
  w.powers.blessing--;for(const t of targets)addToken(r,t,'Choice',p.name+" — Choppolos Blessing");
 }else if(kind==='glove'){
  if(w.powers.glove<1)fail('You do not have Mimidgets Glove.');
  const t=tokens(r).get(b.token);if(!t||t.owner===p.id||!r.players.has(t.owner))fail('That result is unavailable.');
  t.owner=p.id;t.from=p.name+" — Mimidgets Glove";w.powers.glove--;
 }else if(kind==='resolve'){
  const t=tokens(r).get(b.token);if(!t||t.owner!==p.id)fail('That result is not yours.');tokens(r).delete(t.id);
 }else fail('Unknown power action.');
 return wheelStatus(r,p);
}
function spinWheel(r,p,requestId){
 if(typeof requestId!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(requestId))fail('Invalid spin request.');
 const w=wheelData(p);
 if(w.requests.has(requestId))return {outcome:w.requests.get(requestId),...wheelStatus(r,p)};
 if(w.last&&Date.now()-w.last.at<3500)fail('Let the current spin finish before spinning again.',429);
 const draw=()=>randomInt(4294967296)/4294967296;
 const power=bonusPower(draw());const outcome={...wheelRoll(w.count,draw(),draw()),power,at:Date.now()};
 if(power)w.powers[power]++;addToken(r,p,outcome.name,'Wheel spin');
 w.count=outcome.count;w.last=outcome;w.requests.set(requestId,outcome);
 if(w.requests.size>128)w.requests.delete(w.requests.keys().next().value);
 return {outcome,...wheelStatus(r,p)};
}
const root=fileURLToPath(new URL('./public/',import.meta.url));
export const server=http.createServer(async(req,res)=>{try{let u=new URL(req.url,'http://localhost');if(u.pathname.startsWith('/api/')){
 let b=req.method==='POST'?await body(req):{};
 if(u.pathname==='/api/login'&&req.method==='POST')return reply(res,200,login(b,req));
 if(u.pathname==='/api/create'||u.pathname==='/api/join')fail('Select your name and sign in to the private party.',403);
 let code=String(b.code||u.searchParams.get('code')||PARTY).trim().toUpperCase();let r=rooms.get(code);if(!r)fail('Party session not found.',404);r.last=Date.now();
 let token=(req.headers.authorization||'').replace(/^Bearer /,'');let p=playerList(r).find(x=>x.token===token);if(!p)fail('Your player session is no longer valid.',401);
 if(u.pathname==='/api/wheel'&&req.method==='GET')return reply(res,200,wheelStatus(r,p));
 if(u.pathname==='/api/wheel'&&req.method==='POST'){const result=b.powerAction?usePower(r,p,b):spinWheel(r,p,b.requestId);save();return reply(res,200,result);}
 if(u.pathname==='/api/state'&&req.method==='GET')return reply(res,200,view(r,p));
 if(u.pathname==='/api/action'&&req.method==='POST'){action(r,p,b.action,b);save();return reply(res,200,view(r,p));}
 fail('Not found.',404);
 }let files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css'};let file=files[u.pathname];if(!file){res.writeHead(404);return res.end('Not found');}let data=await readFile(root+file);res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'});res.end(data);
 }catch(e){reply(res,e.status||500,{error:e.status?e.message:'Server error.'});if(!e.status)console.error(e);}});
const cleanup=setInterval(()=>{for(const [k,v] of attempts)if(v.until<=Date.now())attempts.delete(k);for(const r of rooms.values()){const before=r.phase+':'+r.state?.turn;tick(r);if(before!==r.phase+':'+r.state?.turn)save();}},1000);cleanup.unref();
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])server.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log(`Christmas Party Games running on http://localhost:${process.env.PORT||3000}`));
