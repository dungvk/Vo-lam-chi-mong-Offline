// Guild state is stored on its founder's persisted role; membership is keyed by role id.
module.exports=function({send,clients,roles,save,changed=()=>{}}){
 let cacheDirty=true,cachedRosterRef=null,cachedRosterLen=-1,cachedRoleById=new Map(),cachedGuilds=[],cachedById=new Map(),cachedMemberGuild=new Map();
 let lastSweepAt=0;
 function markDirty(){cacheDirty=true;}
 function ensureCache(){
  const list=roles();
  // Auto-detect external roster replacement/length change or direct guildData edits on tests
  let directGuildCount=0;
  for(let i=0;i<list.length;i++)if(list[i]?.guildData)directGuildCount++;
  if(!cacheDirty&&cachedRosterRef===list&&cachedRosterLen===list.length&&directGuildCount===cachedGuilds.length)return;
  cachedRosterRef=list;cachedRosterLen=list.length;
  cachedRoleById=new Map();
  for(let i=0;i<list.length;i++){const r=list[i];if(r)cachedRoleById.set(r.id,r);}
  cachedGuilds=[];cachedById=new Map();cachedMemberGuild=new Map();
  for(let i=0;i<list.length;i++){
   const r=list[i];if(!r?.guildData)continue;
   const g=cleanGuild(r.guildData);
   if(!g)continue;
   cachedGuilds.push(g);cachedById.set(g.id,g);
   for(let j=0;j<g.members.length;j++)cachedMemberGuild.set(g.members[j].id,g);
  }
  cacheDirty=false;
 }
 const role=id=>{ensureCache();return cachedRoleById.get(id);};
 function cleanGuild(g){if(!g)return null;g.members=(g.members||[]).filter(m=>cachedRoleById.has(m.id));g.applies=(g.applies||[]).filter(a=>cachedRoleById.has(a.id));if(!g.members.length)return null;if(!g.members.some(m=>m.rank===1))g.members[0].rank=1;return g;}
 const all=()=>{ensureCache();return cachedGuilds;},get=id=>{ensureCache();return cachedById.get(id);},own=r=>{if(!r)return undefined;ensureCache();return cachedMemberGuild.get(r.id);},online=id=>[...clients].find(p=>p.ready&&p.role?.id===id);let rev=0;const invites=new Map();
 function sweepInvites(t=Date.now()){if(t-lastSweepAt<15000)return;lastSweepAt=t;for(const [k,u]of invites)if(u<t)invites.delete(k);}
 function reader(b){let p=0;function take(n){if(p+n>b.length)throw Error('guild length');const at=p;p+=n;return at;}return {u8:()=>b.readUInt8(take(1)),u16:()=>b.readUInt16BE(take(2)),u32:()=>b.readUInt32BE(take(4)),i32:()=>b.readInt32BE(take(4)),f64:()=>b.readDoubleBE(take(8)),str:()=>{const n=b.readUInt16BE(take(2)),at=take(n);return b.toString('utf8',at,at+n).normalize('NFC');},end:()=>{if(p!==b.length)throw Error('guild length');}};}
 const member=(g,id)=>g?.members.find(m=>m.id===id),manage=(g,id)=>[1,2].includes(member(g,id)?.rank);
 const result=(ws,op,ok,text)=>{send(ws,481,w=>w.u8(op).u8(ok?1:0));if(text)send(ws,112,w=>w.u8(1).str(text));};
 function memberGuildMap(){ensureCache();return cachedMemberGuild;}
 function guildNameOf(roleId){ensureCache();return cachedMemberGuild.get(roleId)?.name||'';}
 function self(ws){if(ws.isBot)return;const g=own(ws.role),m=member(g,ws.role.id);send(ws,475,w=>w.i32(g?.id||0).str(g?.name||'').u8(m?.rank||0).u8(g?1:0).f64(m?.gong||0).u8(ws.role.guildAutoInvite?1:0).u16(manage(g,ws.role.id)?g.applies.length:0).u16(30).f64(1000000).i32(1209));}
 function tags(ws){if(ws.isBot)return;const gMap=memberGuildMap();send(ws,476,w=>{const rows=roles().filter(r=>gMap.has(r.id));w.u16(rows.length);for(const r of rows)w.u32(r.id).str(gMap.get(r.id).name);});}
 function sync(g){markDirty();save();for(const p of clients)if(!p.isBot&&p.ready&&p.role){self(p);tags(p);if(own(p.role)===g)send(p,484,w=>w.u8(15));}}
 function add(g,r){if(!r||own(r)||g.members.length>=60)return false;g.members.push({id:r.id,rank:0,title:'',gong:0,copper:0,at:Date.now()});g.applies=g.applies.filter(a=>a.id!==r.id);markDirty();return true;}
 function info(ws,id){const g=get(id)||(!id&&own(ws.role));send(ws,478,w=>{w.i32(g?.id||id).u8(g?1:0);if(!g)return;const leader=g.members.find(m=>m.rank===1)||g.members[0],mine=own(ws.role)===g,validMembers=g.members.map(m=>({m,r:role(m.id)})).filter(x=>x.r);w.str(g.name).u8(1).f64(g.at).str(role(leader?.id)?.name||'').u16(validMembers.length).u16(60).u32(validMembers.reduce((n,x)=>n+(x.r.level||1),0)).str(g.notice).u8(g.autoJoin?1:0).u8(validMembers.length);for(const {m,r} of validMembers){w.i32(r.id).str(r.name).u16(r.level||1).u8(m.rank).str(m.title||'').i32(m.gong||0).u8(online(r.id)?1:0);}w.u8(mine?1:0);if(mine){w.u8(6).i32(0).str('Đồng').f64(g.copper);for(const [id,name]of [[1209,'Bang Chủ Lệnh'],[2031,'Thanh Long Lệnh'],[2032,'Bạch Hổ Lệnh'],[2033,'Chu Tước Lệnh'],[2034,'Huyền Vũ Lệnh']])w.i32(id).str(name).f64(g.tokens?.[id]||0);w.u8(0).u8(0).i32(member(g,ws.role.id)?.gong||0).f64(ws.role.copper||0);}});if(g)send(ws,1820,w=>w.i32(g.id).str(g.flagName).u8(10+g.flagImg).i32(0).i32(0).u8(0).i32(0).str('').str(''));}
 function members(ws,g){const validMembers=(g?.members||[]).map(m=>({m,r:role(m.id)})).filter(x=>x.r);send(ws,479,w=>{w.u32(++rev).u8(1).f64(Date.now()).u8(g?.autoJoin?1:0).u16(60).u8(0).u16(validMembers.length);for(const {m,r} of validMembers){w.i32(r.id).str(r.name).u8(r.sex||0).u16(r.level||1).u8(m.rank).str(m.title||'').u8(online(r.id)?1:0).f64(0).i32(m.gong||0).f64(m.copper||0).f64(m.at||0);}});}
 function applications(ws,g){const rows=(manage(g,ws.role.id)?g.applies:[]).map(a=>({a,r:role(a.id)})).filter(x=>x.r);send(ws,480,w=>{w.f64(Date.now()).u16(rows.length);for(const {a,r} of rows){w.i32(r.id).str(r.name).u8(r.sex||0).u16(r.level||1).u8(online(r.id)?1:0).f64(a.at||0);}});}
 function handle(ws,id,b){if(!ws.ready)return false;const supported=[450,451,452,453,455,456,457,458,459,460,461,462,463,464,465,466,467,471,472,473,474,1800,1801,1803,1804,1805,1806];if(!supported.includes(id))return false;
 sweepInvites();markDirty();
 const q=reader(b),r=ws.role,g=own(r),m=member(g,r.id),fail=(op,text)=>result(ws,op,false,text);
 if(id===1800||id===450){let filter=0,per=10,page=1;if(id===1800){filter=q.u8();per=Math.max(1,Math.min(60,q.u16()));page=Math.max(1,q.u16());}q.end();const rows=all().filter(x=>filter===0||(filter===1?x.autoJoin:!x.autoJoin)),slice=rows.slice((page-1)*per,page*per);send(ws,477,w=>{w.u8(filter).u16(page).u16(Math.max(1,Math.ceil(rows.length/per))).u16(rows.length).str('').u8(slice.length);for(const x of slice){const leader=x.members.find(a=>a.rank===1)||x.members[0],lr=role(leader?.id)||{id:0,name:'',level:1};w.i32(x.id).str(x.name).i32(lr.id).str(lr.name).u8(online(lr.id)?1:0).u16(x.members.length).u16(60).u32(x.members.reduce((n,a)=>n+(role(a.id)?.level||0),0)).u8(1).u8(x.autoJoin?1:0).u8(x.applies.some(a=>a.id===r.id)?1:0);}});}
 else if(id===451){const target=q.i32();q.end();info(ws,target);}
 else if(id===452){q.u32();q.end();members(ws,g);}
 else if(id===453){q.end();applications(ws,g);}
 else if(id===473){const name=q.str();q.end();send(ws,485,w=>w.str(name).u8(/^[\p{L}\p{N} ]{2,6}$/u.test(name)&&!all().some(x=>x.name===name)?1:0));}
 else if(id===1801){const name=q.str(),notice=q.str(),flagName=q.str(),flagImg=q.u8();q.end();if(flagImg<1||flagImg>4||g||!(/^[\p{L}\p{N} ]{2,6}$/u.test(name))||all().some(x=>x.name===name)||[...flagName].length<2||[...flagName].length>6)return fail(1,'Tên bang hoặc tên cờ không hợp lệ / đã tồn tại.');const token=r.inventory?.slots.find(a=>a.slot>=100&&a.id===1209&&a.count>0);if(r.level<30||r.copper<1000000||!token)return fail(1,'Cần cấp 30, 1.000.000 đồng và 1 Bang Chủ Lệnh.');r.copper-=1000000;token.count--;r.inventory.slots=r.inventory.slots.filter(a=>a.count>0);r.guildData={id:r.id,name,notice:notice.slice(0,200),flagName,flagImg,at:Date.now(),autoJoin:false,copper:0,applies:[],members:[{id:r.id,rank:1,title:'',gong:0,copper:0,at:Date.now()}]};markDirty();changed(ws);sync(r.guildData);result(ws,1,true);}
 else if(id===455||id===1806){const target=q.i32(),name=id===1806?q.str():null;q.end();const to=id===455?get(target):own(role(target)||roles().find(a=>a.name===name)||{});if(!to||g)return fail(2,'Không thể xin vào bang.');if(to.autoJoin)add(to,r);else if(!to.applies.some(a=>a.id===r.id))to.applies.push({id:r.id,at:Date.now()});sync(to);result(ws,2,true);}
 else if(id===456){const target=q.i32();q.end();const to=get(target);if(to){to.applies=to.applies.filter(a=>a.id!==r.id);sync(to);}result(ws,3,true);}
 else if(id===457){const target=q.i32(),accept=q.u8();q.end();if(!manage(g,r.id)||!g.applies.some(a=>a.id===target))return fail(4,'Không đủ quyền.');if(accept)add(g,role(target));g.applies=g.applies.filter(a=>a.id!==target);sync(g);result(ws,4,true);}
 else if(id===458){const name=q.str();q.end();const p=[...clients].find(p=>p.ready&&p.role?.name===name);if(!manage(g,r.id)||!p||own(p.role))return fail(5,'Không thể mời người chơi này.');invites.set(p.role.id+':'+g.id,Date.now()+60000);send(p,482,w=>w.i32(g.id).str(g.name).u8(1).i32(r.id).str(r.name).u16(r.level));result(ws,5,true);}
 else if(id===459){const target=q.i32(),accept=q.u8();q.end();const key=r.id+':'+target,until=invites.get(key);invites.delete(key);const to=get(target);if(accept&&to&&until>Date.now()&&add(to,r)){sync(to);result(ws,6,true);}}
 else if(id===460||id===461){const target=id===461?q.i32():r.id;q.end();const tm=member(g,target);if(!tm||tm.rank===1||(id===461&&(!manage(g,r.id)||tm.rank===2&&m.rank!==1)))return fail(id===460?7:8,'Không thể rời bang hoặc khai trừ người chơi này.');g.members=g.members.filter(a=>a.id!==target);sync(g);result(ws,id===460?7:8,true);}
 else if(id===462||id===463){const target=q.i32(),value=id===462?q.u8():q.str();q.end();const tm=member(g,target);if(m?.rank!==1||!tm||target===r.id)return fail(id===462?9:10,'Chỉ bang chủ có quyền.');if(id===462){if(value>5)return fail(9,'Chức vụ không hợp lệ.');if(value===1)m.rank=0;tm.rank=value;}else tm.title=value.slice(0,6);sync(g);result(ws,id===462?9:10,true);}
 else if(id===464){const notice=q.str();q.end();if(m?.rank!==1)return fail(11,'Chỉ bang chủ có quyền.');g.notice=notice.slice(0,200);sync(g);result(ws,11,true);}
 else if(id===465||id===466||id===1805){const value=q.u8();q.end();if(id===466){r.guildAutoInvite=!!value;save();self(ws);}else if(id===465&&manage(g,r.id)){g.autoJoin=!!value;sync(g);result(ws,12,true);}}
 else if(id===467){const amount=q.f64();q.end();if(!g||!Number.isSafeInteger(amount)||amount<10000||amount>r.copper||!Number.isSafeInteger(g.copper+amount))return fail(13,'Số tiền cống hiến không hợp lệ.');r.copper-=amount;g.copper+=amount;m.copper+=amount;m.gong=Math.floor(m.copper/300000)+(m.tokenGong||0);changed(ws);sync(g);result(ws,13,true);}
 else if(id===1804){const count=q.u8(),rows=[];for(let i=0;i<count;i++)rows.push({id:q.i32(),count:q.i32()});q.end();const totals=new Map();for(const a of rows){if(![1209,2031,2032,2033,2034].includes(a.id)||a.count<1)return fail(19,'Lệnh bài không hợp lệ.');totals.set(a.id,(totals.get(a.id)||0)+a.count);}if(!g||count<1||count>6)return fail(19,'Không thể cống hiến.');for(const [id,n]of totals)if((r.inventory?.slots.filter(a=>a.slot>=100&&a.id===id).reduce((sum,a)=>sum+a.count,0)||0)<n)return fail(19,'Không đủ lệnh bài.');g.tokens||={};for(const [id,n]of totals){let left=n;for(const a of r.inventory.slots)if(a.slot>=100&&a.id===id){const used=Math.min(left,a.count);a.count-=used;left-=used;}g.tokens[id]=(g.tokens[id]||0)+n;m.tokenGong=(m.tokenGong||0)+n;}m.gong=Math.floor(m.copper/300000)+(m.tokenGong||0);r.inventory.slots=r.inventory.slots.filter(a=>a.count>0);changed(ws);sync(g);result(ws,19,true);}
 else if(id===471){q.end();if(m?.rank!==1)return fail(17,'Chỉ bang chủ có quyền.');for(const a of roles())if(a.guildData?.id===g.id)delete a.guildData;sync(g);result(ws,17,true);}
 else if(id===472){const text=q.str().slice(0,300);q.end();if(g)for(const a of g.members){const p=online(a.id);if(p)send(p,483,w=>w.u32(r.id).str(r.name).u8(m.rank).str(text));}}
 else if(id===474){q.end();send(ws,486,w=>w.f64(Date.now()).u16(0));}
 else if(id===1803){const name=q.str(),page=q.u16();q.end();const rows=roles().filter(a=>a.name.includes(name)).slice(Math.max(0,page-1)*20,page*20);send(ws,1822,w=>{w.str(name).u16(page).u8(rows.length);for(const a of rows)w.i32(a.id).str(a.name).u16(a.level).u8(a.party||0);});}
 return true;
 }
 function removeRole(roleId){for(const k of [...invites.keys()])if(k.startsWith(roleId+':'))invites.delete(k);for(const a of roles())if(a.guildData){if(a.id===roleId)delete a.guildData;else{a.guildData.members=(a.guildData.members||[]).filter(m=>m.id!==roleId);a.guildData.applies=(a.guildData.applies||[]).filter(x=>x.id!==roleId);}}markDirty();}
 return {handle,removeRole,guildNameOf,invalidate:markDirty,sweep:sweepInvites,invites,login:ws=>{markDirty();self(ws);tags(ws);}};
};
