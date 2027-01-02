// Values/durations from resolved-data/original-mall.json plus Special Combat Elixirs (Lò Luyện Đan 912504..912506).
const ELIXIR_IDS = Object.freeze({
  KIM_DAN: 912504,    // Cửu Chuyển Kim Đan: +50% EXP, +100% Chân Khí đánh quái & +25.000 Chân Khí tức thì (60 phút)
  CHIEN_PHU: 912505,  // Cuồng Bạo Chiến Phù: +18% Công, +22% Bạo Kích (45 phút)
  HO_TAM_DAN: 912506, // Bích Ngọc Hộ Tâm Đan: +22% Máu, +18% Thủ, +12% Né, +15% Kháng sát thương (45 phút)
});
const MAX_EXTEND_MS = 6 * 3600 * 1000; // Cộng dồn tối đa 6 giờ liên tục, lưu mốc tuyệt đối `until` qua đăng nhập.

const rules = Object.freeze({
  2014: { duration:10000, resource:'hp', amount:30000 },
  2015: { duration:10000, resource:'mp', amount:30000 },
  2016: { duration:10000, resource:'pp', amount:1000 },
  2018: { duration: 180000 },
  2019: { duration: 180000 },
  2020: { duration: 180000 },
  2021: { duration: 180000 },
  1101: { duration: 3600000 },
  [ELIXIR_IDS.KIM_DAN]: { duration: 3600000, extendable: true, maxDuration: MAX_EXTEND_MS, instantZhenqi: 25000 },
  [ELIXIR_IDS.CHIEN_PHU]: { duration: 2700000, extendable: true, maxDuration: MAX_EXTEND_MS },
  [ELIXIR_IDS.HO_TAM_DAN]: { duration: 2700000, extendable: true, maxDuration: MAX_EXTEND_MS },
});
function active(role,id,now=Date.now()) {return (role?.combat?.effects?.[id]?.until || 0)>now;}
function remainingMs(role,id,now=Date.now()) {return Math.max(0, (role?.combat?.effects?.[id]?.until || 0) - now);}
function modify(role,s,now=Date.now()) {
  if(active(role,2018,now))s.atk=Math.floor(s.atk*1.1);
  if(active(role,2019,now)){s.hp=Math.floor(s.hp*1.1);s.mp=Math.floor(s.mp*1.1);s.pp+=50;}
  if(active(role,2020,now))s.def=Math.floor(s.def*1.1);
  if(active(role,2021,now)){s.crit=Math.floor(s.crit*1.1);s.dodge=Math.floor(s.dodge*1.05);}
  if(active(role,ELIXIR_IDS.CHIEN_PHU,now)){
    s.atk=Math.floor(s.atk*1.18);
    s.crit=Math.floor(s.crit*1.22);
  }
  if(active(role,ELIXIR_IDS.HO_TAM_DAN,now)){
    s.hp=Math.floor(s.hp*1.22);
    s.def=Math.floor(s.def*1.18);
    s.dodge=Math.floor(s.dodge*1.12);
  }
  return s;
}
function expMultiplier(role,now=Date.now()) {
  let mult = active(role,1101,now) ? 2 : 1;
  if(active(role,ELIXIR_IDS.KIM_DAN,now)) mult *= 1.5;
  return mult;
}
function zhenqiKillBonus(role,monster,now=Date.now()) {
  if(!active(role,ELIXIR_IDS.KIM_DAN,now)) return 0;
  const base = Math.max(0, Number(monster?.zhenqiBonus) || 0);
  const levelExtra = Math.max(15, Math.floor((Number(monster?.level) || 1) * 1.5));
  return base + levelExtra;
}
function damageTakenMultiplier(role,now=Date.now()) {
  return active(role,ELIXIR_IDS.HO_TAM_DAN,now) ? 0.85 : 1;
}
function create({effects,stats,mana,save,onZhenqi=null,noticeFn=null,now=Date.now}) {
  function use(ws,item,def,desc,count,notice) {
    const rule=rules[item.id];if(!rule)return false;
    const notify=notice||noticeFn||(()=>{});
    if(!ws.ready||!ws.entity){notify('Hãy đợi nhân vật vào bản đồ.');return true;}
    if(count!==1){notify('Mỗi lần chỉ dùng một thuốc buff.');return true;}
    const curNow=now();
    const rem=remainingMs(ws.role,item.id,curNow);
    if(rem>0){
      if(!rule.extendable){notify('Hiệu quả này vẫn còn, chưa cần dùng thêm.');return true;}
      if(rem + rule.duration > (rule.maxDuration || MAX_EXTEND_MS)){
        notify('Thời hạn Linh Dược đã gần mức tích lũy tối đa (6 giờ), hãy dùng sau.');
        return true;
      }
    }
    const r=ws.role,max=stats(r);
    if((r.combat.hp??max.hp)<=0){notify('Không thể dùng thuốc khi đã tử vong.');return true;}
    if(effects.blocked(ws.entity)){notify('Không thể dùng thuốc khi đang bị khống chế.');return true;}
    if(rule.resource){
      if((r.combat.pvpUntil||0)>curNow){notify('Thuốc hồi phục này vô hiệu khi PK.');return true;}
      const current=rule.resource==='mp'?mana(ws):Math.min(max[rule.resource],r.combat[rule.resource]??max[rule.resource]);
      if(current>=max[rule.resource]){notify('Chỉ số này đã đầy.');return true;}
    }
    // Increasing a resource cap does not refill the resource.
    r.combat.hp=Math.min(max.hp,r.combat.hp??max.hp);
    r.combat.mp=mana(ws);
    r.combat.pp=Math.min(max.pp,r.combat.pp??max.pp);
    item.count--;
    const appliedDuration = rule.extendable ? Math.min(rule.maxDuration || MAX_EXTEND_MS, rem + rule.duration) : rule.duration;
    effects.apply(ws.entity,{id:item.id,icon:def.icon,name:def.name,desc,duration:appliedDuration,until:curNow+appliedDuration,status:0,flags:5,itemBuff:true,...(rule.resource?{tickMs:1000,resource:rule.resource,recovery:rule.amount/rule.duration}: {})});
    if(rule.instantZhenqi > 0){
      r.zhenqi ||= { now: 0, max: 1_000_000 };
      r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + rule.instantZhenqi);
      onZhenqi?.(ws, rule.instantZhenqi);
    }
    save();return true;
  }
  return {use};
}
function recover(ws,e,elapsed,{stats,mana,now=Date.now}) {
  if(!e.resource || !ws?.role)return false;
  if(!ws.ready || (ws.readyState!==undefined&&ws.readyState!==1))return true;
  const r=ws.role,max=stats(r),key=e.resource;
  if((r.combat.hp??max.hp)<=0 || (r.combat.pvpUntil||0)>now())return true;
  const exact=(e.remainder||0)+elapsed*e.recovery,n=Math.floor(exact);e.remainder=exact-n;
  const current=key==='mp'?mana(ws):Math.min(max[key],r.combat[key]??max[key]);
  r.combat[key]=Math.min(max[key],current+n);return true;
}
module.exports={ELIXIR_IDS,MAX_EXTEND_MS,rules,active,remainingMs,modify,expMultiplier,zhenqiKillBonus,damageTakenMultiplier,create,recover};
