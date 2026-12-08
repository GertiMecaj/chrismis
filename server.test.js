import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {roster} from './party-credentials.js';
process.env.PARTY_STATE_FILE=':memory:';
const pwd='test-only-password';
process.env.PARTY_CREDENTIAL_HASHES=JSON.stringify(Object.fromEntries(roster.map(n=>[n,['test-salt-'+n,scryptSync(pwd,'test-salt-'+n,32).toString('hex')]])));
const {server,wheelChance,wheelRoll,bonusPower}=await import('./server.js');
let base;
before(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;});
after(()=>new Promise(r=>server.close(r)));
async function req(path,body,token){const r=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
const login=(name,password=pwd)=>req('login',{name,password});
const act=(p,action,extra={})=>req('action',{code:p.code,action,...extra},p.token);
const view=p=>req('state?code='+p.code,null,p.token).then(r=>r.data);
test('private nine-player party: authentication, game privacy, re-entry, history and wheel',async()=>{
 assert.equal((await login('Uninvited')).status,401);assert.equal((await login('Darla','wrong')).status,401);assert.equal((await req('create',{name:'Uninvited',game:'wink'})).status,403);
 const ps={};for(const name of roster){const r=await login(name);assert.equal(r.status,200);ps[name]=r.data;}
 const h=ps.Gerti,d=ps.Darla,m=ps.Mela;
 assert.equal((await view(h)).players.length,9);assert.equal((await view(h)).host,(await view(h)).me);
 assert.equal((await act(d,'start')).status,403);assert.equal((await act(h,'start')).status,200);
 const first=await view(d),other=await view(m);assert.equal(first.mine.length,3);assert.ok(!JSON.stringify(first).includes(other.mine[0].id));
 assert.equal((await act(d,'complete',{mission:first.mine[0].id,done:true})).data.score,1);
 const again=(await login('Darla')).data;assert.equal(again.state.me,first.me);assert.equal(again.state.score,1);assert.equal(again.state.players.length,9);
 const wheel=await req('wheel',{code:d.code,requestId:'first-spin-001'},d.token);assert.equal(wheel.status,200);assert.equal(wheel.data.count,1);assert.equal((await req('wheel',{code:d.code,requestId:'first-spin-001'},d.token)).data.count,1);assert.equal((await req('wheel?code='+d.code,null,m.token)).data.count,0);
 const t=wheel.data.pending.find(x=>x.owner===wheel.data.playerId);assert.equal((await req('wheel',{code:d.code,powerAction:'resolve',token:t.id},m.token)).status,400);
 await act(h,'end');await act(h,'lobby');await act(h,'configure',{game:'wink'});assert.equal((await view(d)).history.sabotage[0].score,1);
 await act(h,'start');const views=await Promise.all(Object.values(ps).map(view));assert.ok(views.every(v=>!v.roles));await act(h,'end');await act(h,'lobby');
 await act(h,'configure',{game:'charades',settings:{rounds:1}});await act(h,'start');let v=await view(h);const actor=Object.values(ps).find(p=>p.state.me===v.actor);const spectator=Object.values(ps).find(p=>p!==actor);assert.equal((await act(actor,'begin')).status,200);assert.equal((await view(spectator)).prompt,undefined);await act(actor,'correct');await act(h,'end');
 const last=await view(d);assert.equal(last.history.sabotage.length,1);assert.equal(last.history.wink.length,1);assert.equal(last.history.charades.length,1);assert.equal((await req('wheel?code='+d.code,null,d.token)).data.count,1);
});
test('wheel distributions remain unchanged',()=>{assert.equal(wheelChance(0),.05);assert.ok(Math.abs(wheelChance(1)-.053)<1e-12);assert.equal(wheelRoll(0,0,.5).name,'Raki');assert.equal(wheelRoll(0,.99,.7).name,'Vodka');assert.equal(bonusPower(.01),'blessing');assert.equal(bonusPower(.06),'glove');});
