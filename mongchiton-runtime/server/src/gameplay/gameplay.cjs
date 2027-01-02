const fs = require('fs');
const path = require('path');
const {selectTargets}=require('../combat/targets.cjs');
const timing=require('../combat/timing.cjs');
const { support, attackSkill, learned } = require("./skill-rules.cjs");
const definitions = require("../../data/skills.json");
const { requiredExp, reward } = require("./progression.cjs");
const itemBuffRules = require("./item-buffs.cjs");
const DUMMY_MAX_HP = 2_000_000_000;
const { passiveStats, drainAmount, level: skillLevel } = require("../combat/skill-stats.cjs");
const combatPower = require("./combat-power.cjs");
// S109 Attack in the client's field order (attacker, target, skill, dmg, flags, hp).
const { writeAttack, FLAG: HIT } = require("../combat/attack-packet.cjs");
const { createCombo } = require("./pve-combo.cjs");
const appearanceModule = require("./appearance.cjs");
const { Effects, acupoint } = require("../combat/effects.cjs");
const { SkillRuntime } = require("../combat/skill-runtime.cjs");
const sectBalance = require("../combat/sect-balance.cjs");
const { Jump } = require("../movement/jump.cjs");
const jumpAppearanceModule = require("../movement/jump-appearance.cjs");
const createMonsterAI = require("./monster-ai.cjs");
const mountRules = require("../../data/mount-rules.json");
const autoModule = require("./auto.cjs");
const createDeath = require("./death.cjs");
const createGuild = require("./guild.cjs");
const createSolo = require("./solo.cjs");
const createSocial = require("./social.cjs");
const createDuel = require("./duel.cjs");
const createPvp = require("./pvp.cjs");
const createMeditation = require("./meditation.cjs");
const vipMallCatalog = require("../../data/vip-mall.json");
const publisherShopsData = require("../data/shops.cjs").shops;
const publisherQuestDrops = require("../data/publisher.cjs").questDrops;
const createInventory = require("./inventory.cjs");
const createMeridian = require("./meridian.cjs");
const createMounts = require("./mounts.cjs");
const createMountCombat = require("./mount-combat.cjs");
const monstersCatalog = require("./monsters.cjs");
const extraMapsCatalog = require("./extra-maps.cjs");
const npcMenusCatalog = require("../data/npc-menus.cjs");
const wildHorsesCatalog = require("./wild-horses.cjs");
const createTasks = require("./tasks.cjs");
const createDrops = require("./drops.cjs");
const createWeapon = require("./weapon.cjs");
const createDugu = require("./dugu.cjs");
const createDck = require("./dck.cjs");
const createGl18 = require("./gl18.cjs");
const createDantian = require("./dantian.cjs");
const createJingjie = require("./jingjie.cjs");
const createLianti = require("./lianti.cjs");
const createCurios = require("./curios.cjs");
const wardrobeModule = require("./wardrobe.cjs");
const createTuteng = require("./tuteng.cjs");
const createPrestige = require("./prestige.cjs");
const createMentor = require("./mentor.cjs");
const createWedding = require("./wedding.cjs");
const createSystemEvents = require("./system-events.cjs");
const createArena = require("./arena.cjs");
const createHuashan = require("./huashan.cjs");
const createEconomy = require("./economy.cjs");
const createInstances = require("./instances.cjs");
const createActivity = require("./activity.cjs");
const createFlyingEffects = require("./flying-effects.cjs");
const createAmulet = require("./amulet.cjs");
const createFeast = require("./feast.cjs");
const createDepot = require("./depot.cjs");
const createLuckycard = require("./luckycard.cjs");
const createEquipUpgrade = require("./equip-upgrade.cjs");
const createEquipSets = require("./equip-sets.cjs");
const createDoiPhai = require("./doi-phai.cjs");
const createHonHoan = require("./hon-hoan.cjs");
const createLucLong = require("./luc-long.cjs");
const createThienPhu = require("./thien-phu.cjs");
const createYuanpan = require("./yuanpan.cjs");
const createVanBao = require("./van-bao.cjs");
const createBiguan = require("./biguan.cjs");
const createVoice = require("./voice.cjs");
const createWelfare = require("./welfare.cjs");
const createVngEvents = require("./vng-events.cjs");
const createFlashshop = require("./flashshop.cjs");
const createTwitchgift = require("./twitchgift.cjs");
const createTuinhuy = require("./tuinhuy.cjs");
const createCisha = require("./cisha.cjs");
const createTetEvents = require("./tet-events.cjs");
const createJianghuTreasure = require("./jianghu-treasure.cjs");
const createTreasureHunt = require("./treasure-hunt.cjs");
const createTerrainEncounters = require("./terrain-encounters.cjs");
const createLegendaryForge = require("./legendary-forge.cjs");
const createAlchemyFurnace = require("./alchemy-furnace.cjs");
const createDomainBosses = require("./domain-bosses.cjs");
const createMobSpeech = require("./mob-speech.cjs");
const createTenmau = require("./tenmau.cjs");
const createWorldEvents = require("./world-events.cjs");
const createAchievements = require("./achievements.cjs");
const createQuestSpawns = require("./quest-spawns.cjs");
const createUnlocks = require("./unlocks.cjs");
const createReincarnation = require("./reincarnation.cjs");
const createAscension = require("./ascension.cjs");
const createBounty = require("./bounty.cjs");
const createWaveTrial = require("./wave-trial.cjs");
const createBagpass = require("./bagpass.cjs");
const wildMountsPath = path.join(__dirname, "../../data/wild-mounts.json");
const localWildMounts = fs.existsSync(wildMountsPath) ? JSON.parse(fs.readFileSync(wildMountsPath)) : [];
const itemDefById = new Map(createInventory.itemDefinitions.map(d => [d.id, d]));

const byId = new Map(definitions.map((d) => [d.id, d]));
const starterByParty = new Map(
  [1, 2, 3, 4, 5, 6].map((p) => [p, definitions.find((d) => d.party === p && d.needLevel === 1 && d.mode === 1)]),
);
function hasActiveTimedKey(obj, nowMs, pruneExpired = false) {
  if (!obj) return false;
  let active = false;
  for (const k in obj) {
    if ((obj[k]?.until || 0) > nowMs) {
      active = true;
      if (!pruneExpired) return true;
    } else if (pruneExpired) {
      delete obj[k];
    }
  }
  return active;
}
function setHiddenCache(obj, key, value) {
  Object.defineProperty(obj, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: false,
  });
  return value;
}
function invalidateRoleCache(r) {
  if (!r || typeof r !== "object") return;
  delete r._cloneInited;
  delete r._cloneStats;
  delete r._clonePower;
  delete r._cloneRealm;
  delete r._liveStats;
  delete r._livePower;
}
// O(1) numeric stamp (~0.2µs) over every role input that affects stats(r).
// Synchronous mutations in gameplay or unit tests change this stamp immediately without requiring explicit invalidation!
function statsStamp(r, nowMs) {
  let h = ((r.level || 1) * 2654435761) ^ ((r.reincarnation || 0) * 97531) ^ ((r.ascension || 0) * 193939);
  const pts = r.points;
  if (pts) {
    h = (h * 31 + (pts[0] | 0)) | 0;
    h = (h * 31 + (pts[1] | 0)) | 0;
    h = (h * 31 + (pts[2] | 0)) | 0;
    h = (h * 31 + (pts[3] | 0)) | 0;
  }
  const slots = r.inventory?.slots;
  if (slots) {
    let wornCount = 0;
    for (let i = 0; i < slots.length; i++) {
      const it = slots[i];
      if (!it || it.slot >= 100) continue;
      wornCount++;
      let sSum = 0;
      if (Array.isArray(it.stars)) for (let j = 0; j < it.stars.length; j++) sSum += it.stars[j] | 0;
      let gSum = 0;
      if (Array.isArray(it.gems)) for (let j = 0; j < it.gems.length; j++) gSum += (it.gems[j]?.id | 0) + (it.gems[j]?.val | 0);
      let oSum = 0;
      if (Array.isArray(it.opts)) for (let j = 0; j < it.opts.length; j++) oSum += ((it.opts[j]?.type | 0) * 97) + (it.opts[j]?.val | 0);
      let hSum = 0;
      if (Array.isArray(it.hidden)) for (let j = 0; j < it.hidden.length; j++) if (it.hidden[j]?.on !== false) hSum += ((it.hidden[j]?.type | 0) * 131) + (it.hidden[j]?.val | 0);
      h = (h * 33 + (it.id | 0) + ((it.slot | 0) << 8) + ((it.quality | 0) << 2) + ((it.forgeSoul | 0) << 19) + (sSum << 4) + ((it.innate | 0) << 12) + ((it.ascend | 0) << 16) + gSum + oSum + hSum) | 0;
    }
    h = (h ^ (wornCount * 4099)) | 0;
  }
  const m = r.mounts;
  if (m) {
    h = (h * 31 + (m.rideId | 0) * 17 + (m.fightId | 0) * 29 + (m.list?.length | 0)) | 0;
    if (Array.isArray(m.list)) {
      for (let i = 0; i < m.list.length; i++) {
        const mt = m.list[i];
        if (mt && (mt.id === m.rideId || mt.id === m.fightId)) {
          h = (h * 31 + (mt.horseId | 0) + ((mt.grade | 0) << 6) + ((mt.quality | 0) << 14) + ((mt.savvy | 0) << 17) + ((mt.dream | 0) << 20) + (mt.gear?.length | 0)) | 0;
          if (Array.isArray(mt.pots)) h = (h + (mt.pots[0] | 0) + (mt.pots[1] | 0) + (mt.pots[2] | 0) + (mt.pots[3] | 0)) | 0;
          if (Array.isArray(mt.extra)) h = (h + (mt.extra[0] | 0) + (mt.extra[1] | 0) + (mt.extra[2] | 0) + (mt.extra[3] | 0)) | 0;
          if (Array.isArray(mt.gear)) for (let g = 0; g < mt.gear.length; g++) h = (h * 17 + (mt.gear[g]?.id | 0)) | 0;
        }
      }
    }
  }
  const mer = r.meridian;
  if (mer) {
    h = (h * 31 + (mer.tier | 0) * 131 + (mer.longChauUsed | 0) * 7 + (mer.hoThe ? 53 : 0)) | 0;
    if (Array.isArray(mer.process)) for (let i = 0; i < mer.process.length; i++) h = (h * 17 + (mer.process[i] | 0)) | 0;
    if (Array.isArray(mer.qihai)) for (let i = 0; i < mer.qihai.length; i++) if (mer.qihai[i]?.done) h = (h + (1 << i)) | 0;
  }
  h = (h * 31 + (r.dantian?.level | 0) * 19 + (r.jingjie?.level | 0) * 23 + (r.jingjie?.weilie ? 71 : 0) + (r.lianti?.realm | 0) * 103 + (r.lianti?.used | 0) * 107) | 0;
  const am = r.amulet;
  if (am) {
    h = (h * 31 + (am.grade | 0) * 37 + (am.legend ? 89 : 0) + (am.relics?.length | 0) * 13) | 0;
    if (Array.isArray(am.relics)) for (let i = 0; i < am.relics.length; i++) h = (h * 17 + (am.relics[i]?.id | 0) + (am.relics[i]?.level | 0)) | 0;
  }
  const wp = r.weapon;
  if (wp) {
    const aw = wp.awakening;
    h = (h * 31 + (wp.hidden?.id | 0) + (wp.hidden?.attr ? 101 : 0) + (wp.hidden?.unsealed ? 137 : 0) + (wp.bow?.id | 0) * 7 + (wp.bow?.use ? 3 : 0) + ((wp.flute?.id || wp.xiao?.id) | 0) * 13 + ((wp.flute?.use || wp.xiao?.use) ? 5 : 0) + ((aw?.hidden | 0) * 17 + (aw?.bow | 0) * 19 + (aw?.xiao | 0) * 23) * 41) | 0;
  }
  h = (h * 31 + (r.dugu?.grade | 0) * 41 + (r.dck?.grade | 0) * 43 + (r.training?.dichCanKinhStance | 0) * 47 + (r.gl18?.grade | 0) * 53 + (r.tuteng?.slots?.length | 0) * 59) | 0;
  if (r.dugu?.hiddenPoints) {
    const hp = r.dugu.hiddenPoints;
    h = (h + (hp[0] | 0) * 3 + (hp[1] | 0) * 5 + (hp[2] | 0) * 7 + (hp[3] | 0) * 11) | 0;
  }
  const kn = r.known;
  if (kn) {
    for (const k in kn) {
      const lv = kn[k]?.level | 0;
      if (lv > 0) h = (h + (((+k | 0) * 13) ^ (lv * 97))) | 0;
    }
  }
  let activeBuffs = 0;
  const buffs = r.combat?.buffs;
  if (buffs) {
    for (const k in buffs) {
      const b = buffs[k];
      if ((b?.until || 0) > nowMs) {
        activeBuffs = (activeBuffs * 31 + (+k | 0) + ((b.tier | 0) << 5) + (b.sectMatch ? 17 : 1)) | 0;
      }
    }
  }
  let activeEffects = 0;
  const effs = r.combat?.effects;
  if (effs) {
    for (const k in effs) if ((effs[k]?.until || 0) > nowMs) activeEffects = (activeEffects * 31 + (+k | 0) + ((effs[k]?.stacks | 0) << 8) + 1) | 0;
  }
  const bucket = (activeBuffs || activeEffects) ? Math.floor(nowMs / 100) : 0;
  return `${h}:${activeBuffs}:${activeEffects}:${bucket}`;
}
const plainJunkForAutoRecycle = (it, def) => {
  if (!it || !def || it.slot < 100 || def.kind !== 2) return false;
  if (def.position < 1 || def.position > 11) return false;
  if ((createInventory.qualityOf(it) || def.quality || 0) > 1) return false;
  if (Array.isArray(it.stars) && it.stars.some(s => s > 0)) return false;
  if (Array.isArray(it.opts) && it.opts.length > 0) return false;
  if (Array.isArray(it.gems) && it.gems.length > 0) return false;
  if (it.innate || it.ascend || it.cvType || it.cvVal || it.legendaryForged || it.forgeSoul || (Array.isArray(it.hidden) && it.hidden.length > 0)) return false;
  return true;
};
// MP cost of the Giáng Long chưởng tiers (88001-88003, gl18.cjs)
const CHUONG = new Set(createGl18.rows.map((v) => v.skill).filter(Boolean));
const chuongMp = (id, level) =>
  CHUONG.has(id) ? Math.round(10 + ((byId.get(id)?.depValue || 0) * (level || 0)) / 10) : null;
module.exports = function gameplay({ send, clients, save, world, collision, roles = () => [...clients].map(p=>p.role).filter(Boolean), scenes = new Map(), transfer, landing = () => null, trainingDummy = !scenes.size, createRole = null, enableSystemEvents = false, mobtalkTable = null, now = () => Date.now() }) {
  const dummies = new Map();
  // Monsters are kept per world place: the scene ID, or a private dungeon copy (instances.cjs).
  const where = ws => ws.place?.scene === ws.role.scene ? ws.place.key : ws.role.scene;
  let vngEvents, flashshop, twitchgift, tuinhuy, cisha, tetEvents, jianghuTreasure, treasureHunt, terrainEncounter, legendaryForge, alchemyFurnace, domainBosses, tenmau, worldEvents, reincarnation, bounty, waveTrial;
  const combo = createCombo({
    send,
    changed: ws => {
      if (ws.entity) for (const peer of world.observers(ws.entity))
        send(peer, 116, w => { w.u32(ws.role.id); appearanceModule.write(w, ws.role); });
    },
    onMilestone: (ws, count, spec) => {
      if (!ws?.role || ws.isBot) return;
      const r = ws.role;
      const lv = Math.max(1, r.level || 1);
      const expGain = lv * spec.expMult;
      const levels = reward(r, expGain, spec.copper);
      r.zhenqi ||= { now: 0, max: 1_000_000 };
      r.zhenqi.now = Math.min(r.zhenqi.max || 1_000_000, (r.zhenqi.now || 0) + spec.zhenqi);
      r.wallet ||= { gold: 0, locked: 0 };
      r.wallet.locked = (r.wallet.locked || 0) + spec.lockedGold;
      if (levels) {
        const st = stats(r);
        r.combat.hp = st.hp;
        r.combat.mp = st.mp;
        state(ws);
      }
      sheet(ws);
      self(ws);
      inventory.wallet(ws);
      meridian.qi(ws);
      save();
      notice(ws, `🔥 【Liên Trảm ${count}】Thưởng nóng: +${expGain.toLocaleString('vi-VN')} EXP, +${spec.copper.toLocaleString('vi-VN')} Đồng, +${spec.zhenqi.toLocaleString('vi-VN')} Chân Khí, +${spec.lockedGold} TP Khóa!`);
      if (spec.broadcast && systemEvents) {
        systemEvents.broadcast(`【Liên Trảm Vô Song】Đại hiệp [${r.name}] khí thế như chẻ tre, đạt mốc ${count} LIÊN TRẢM liên hoàn, nhận đại thưởng kinh nghiệm & TPoint Khóa!`);
      }
    },
  });
  const effects = new Effects({ send, world, onPulse: (entity,e,elapsed) => {
    if(itemBuffRules.recover(entity.peer,e,elapsed,{stats,mana})){sheet(entity.peer);self(entity.peer);jump.state(entity.peer);send(entity.peer,212,w=>w.i32(entity.peer.role.combat.mp??stats(entity.peer.role).mp).i32(stats(entity.peer.role).mp));save();return;}
    // Damage-over-time on a PLAYER victim (poison 53012, ám khí 5003-5006, etc.): the monster branch
    // below has no actor for a player, so route it through pvp.dot, which respects PK rules. (Bug fix.)
    if(entity.peer){if((e.perSecond||e.dps)&&pvp.dot(entity,e,elapsed)&&e.anqi){const by=online(e.sourceId);if(by)weapon.counted(by,'pvp');}return;}
    const actor=entity.actor;
    if(!actor || actor.hp<=0)return;
    // Ám khí damage-over-time (weapon.cjs buffSpec): HP per second from the shot, sent as S109 with the
    // DOT flag (the client's landDot) so the tick shows like the original's.
    if(e.dps){
      const exact=(e.fractionalDamage||0)+e.dps*elapsed/1000,damage=Math.min(actor.hp,Math.floor(exact));
      e.fractionalDamage=exact-Math.floor(exact);if(damage<=0)return;actor.hp-=damage;
      for(const peer of world.observers(entity)){if(peer.isBot)continue;send(peer,109,w=>writeAttack(w,{attacker:e.sourceId||0,target:entity.id,skill:e.id,dmg:damage,flags:HIT.DOT,hp:actor.hp}));send(peer,110,w=>w.u32(entity.id).i32(actor.hp).i32(actor.maxHp||DUMMY_MAX_HP));}
      if(actor.hp===0){const by=online(e.sourceId);if(by&&e.anqi&&actor.cfgId)weapon.counted(by,'kill');killed(actor,e.sourceId||0);}
      save();return;
    }
    const exact=(e.fractionalDamage||0)+(actor.maxHp||DUMMY_MAX_HP)*e.perSecond*elapsed/1000;
    const damage=Math.min(actor.hp,Math.floor(exact));e.fractionalDamage=exact-Math.floor(exact);
    actor.hp-=damage;
    for(const peer of world.observers(entity)){if(!peer.isBot)send(peer,110,w=>w.u32(entity.id).i32(actor.hp).i32(actor.maxHp||DUMMY_MAX_HP));}
    if(actor.hp===0) killed(actor,e.sourceId||0);
    save();
  }, onChange: entity => {
    if(entity.peer){const ws=entity.peer;ws.role.combat.hp=Math.min(currentHp(ws.role),stats(ws.role).hp);mana(ws);jump.pp(ws);sheet(ws);self(ws);send(ws,614,w=>w.u16(movementSpeed(ws)));jump.state(ws);save();}
  } });
  const runtime = new SkillRuntime({ effects, definitions: byId, knock: (caster,target,distance) => {
    const dx=Math.sign(target.x-caster.x),dy=Math.sign(target.y-caster.y);
    const x=target.x+dx*distance,y=target.y+dy*distance;
    if((!dx&&!dy)||!collision?.canStep(target.scene,target.x,target.y,x,y))return false;
    world.move(target,x,y);
    if(target.actor){target.actor.x=x;target.actor.y=y;}
    if(target.peer){target.peer.role.x=x;target.peer.role.y=y;save();}
    for(const peer of world.observers(target))send(peer,217,w=>w.u32(target.id).i16(x).i16(y).u8(0));
    return true;
  } });
  const jump = new Jump({send,world,collision,stats,effects,save,speed:movementSpeed});
  const status = (r,id) => (r.combat?.effects?.[id]?.until||0)>Date.now();
  // 53021 and the ám khí status 5001 "Ám Khí Trì" (its 0.7 is a LOCAL value, weapon.cjs) slow walking.
  function movementSpeed(ws) {return Math.floor((150+createMounts.bonuses(ws.role)[8]+createLianti.moveBonus(ws.role))*(status(ws.role,53021)||status(ws.role,5001)?.7:1));}
  const online = id => {
    if (!id) return undefined;
    for (const p of clients) {
      if (p.ready && p.role?.id === id) return p;
    }
    return undefined;
  };
  const monsterAI=createMonsterAI({world,collision,effects,send,
    alive:ws=>currentHp(ws.role)>0,
    hurt:(ws,d)=>{
      if(jump.flying(ws))return;
      const rageMult=d.rageAtkMult>1?d.rageAtkMult:1;
      let damage=Math.max(1,Math.floor((12+(d.level||1)*3*rageMult-stats(ws.role).def*.2)*itemBuffRules.damageTakenMultiplier(ws.role,now())));
      let thornsReflect=0;
      if(d.waveTrial&&waveTrial?.inTrial(ws)){
        const th=waveTrial.onMonsterAttack(ws,d,damage);
        damage=th.damage;thornsReflect=th.reflect;
      }
      const before=currentHp(ws.role),hp=Math.max(0,before-damage);
      ws.role.combat.hp=hp;ws.role.combat.inCombatUntil=Date.now()+10000;
      for(const peer of world.observers(ws.entity)){
        send(peer,109,w=>writeAttack(w,{attacker:d.id,target:ws.role.id,skill:50000,dmg:before-hp,hp}));
        send(peer,110,w=>w.u32(ws.role.id).i32(hp).i32(stats(ws.role).hp));
        if(hp===0&&!waveTrial?.inTrial(ws))send(peer,111,w=>w.u32(ws.role.id).u32(d.id));
      }
      if(thornsReflect>0&&d.hp>0&&!d.respawning&&hp>0){
        const refl=Math.min(d.hp,thornsReflect);
        d.hp-=refl;
        broadcast(d,109,w=>writeAttack(w,{attacker:ws.role.id,target:d.id,skill:50000,dmg:refl,hp:d.hp}));
        broadcast(d,110,w=>w.u32(d.id).i32(d.hp).i32(d.maxHp||DUMMY_MAX_HP));
        if(d.hp===0)killed(d,ws.role.id);
      }
      if(hp===0){
        auto.stop(ws);meditation.stop(ws);
        if(waveTrial?.onPlayerDeath(ws))return;
        death.died(ws,{id:d.id,name:d.name});
      }
      self(ws);resources(ws);save();
    },
  });
  function resolveKillBeneficiary(killerWs, dPlace, actor = null) {
    if (!killerWs || !killerWs.isBot) return killerWs;
    const team = social?.team?.(killerWs);
    if (team) {
      let firstMatch = null;
      for (const p of clients) {
        if (!p.isBot && p.ready && p.role && team.members?.includes(p.role.id) && (p.entity?.place ?? where(p)) === dPlace) {
          if (p.role.id === team.leader) return p;
          if (!firstMatch) firstMatch = p;
        }
      }
      if (firstMatch) return firstMatch;
    }
    if (actor?.bountyWarlord && actor.bountyOwnerId) {
      for (const p of clients) {
        if (!p.isBot && p.ready && p.role?.id === actor.bountyOwnerId && (p.entity?.place ?? where(p)) === dPlace) {
          return p;
        }
      }
    }
    return null;
  }
  function killed(d,killer) {
    if(d.respawning)return;d.respawning=true;effects.clear(d.entity);
    broadcast(d,111,w=>w.u32(d.id).u32(killer));
    const dPlace = d.entity.place ?? d.entity.scene;
    let rawKillerWs = undefined;
    for (const peer of clients) {
      if (peer.ready && peer.role?.id === killer && (peer.entity?.place ?? where(peer)) === dPlace) {
        rawKillerWs = peer;
        break;
      }
    }
    const beneficiaryWs = resolveKillBeneficiary(rawKillerWs, dPlace, d);
    const creditKillerId = beneficiaryWs ? beneficiaryWs.role.id : killer;
    if (d.exp) {
      if (rawKillerWs && rawKillerWs.isBot) {
        combo.kill(rawKillerWs, d.id);
      }
      const ws = beneficiaryWs;
      if (ws && !ws.isBot) {
        if (ws === rawKillerWs) combo.kill(ws,d.id);
        tasks.event(ws,1,d.cfgId||d.id,d.entity.scene);
        mounts.gain(ws,mountRules.killExp);
        const x2Mult = enableSystemEvents ? systemEvents.expMultiplier() : 1;
        const mapMult = enableSystemEvents && worldEvents ? worldEvents.expMultiplierForScene(d.entity.scene) : 1;
        const overLevelMult = d.extraMap && d.level > (ws.role.level || 1)
          ? (1 + Math.min(1.5, (d.level - (ws.role.level || 1)) * 0.015))
          : 1;
        const ascExpMult = createAscension.expMultiplier(ws.role);
        const gainedExp = Math.floor(d.exp * itemBuffRules.expMultiplier(ws.role, now()) * x2Mult * mapMult * overLevelMult * ascExpMult);
        const levels = reward(ws.role, gainedExp, d.copper);
        const totalZhenqiBonus = (d.zhenqiBonus || 0) + itemBuffRules.zhenqiKillBonus(ws.role, d, now());
        if (totalZhenqiBonus > 0) {
          ws.role.zhenqi ||= { now: 0, max: 1_000_000 };
          ws.role.zhenqi.now = Math.min(ws.role.zhenqi.max || 1_000_000, (ws.role.zhenqi.now || 0) + totalZhenqiBonus);
          meridian.qi(ws);
        }
        if (d.lockedBonus > 0) {
          ws.role.wallet ||= { gold: 0, locked: 0 };
          ws.role.wallet.locked = (ws.role.wallet.locked || 0) + d.lockedBonus;
          inventory.wallet(ws);
        }
        welfare.record(ws, { monsters: 1, exp: gainedExp });
        cisha?.onKill(ws, { isBoss: false });
        bounty?.onKill(ws, d);
        if (levels) { ws.role.combat.hp = stats(ws.role).hp; ws.role.combat.mp = stats(ws.role).mp; state(ws); }
        sheet(ws); self(ws);
        const assistTag = rawKillerWs && rawKillerWs !== ws ? ` (Đồng đội ${rawKillerWs.role.name} trợ chiến)` : '';
        const bonusExtras =
          (totalZhenqiBonus > 0 ? `, +${totalZhenqiBonus} Chân Khí` : '') +
          (d.lockedBonus > 0 ? `, +${d.lockedBonus} TP Khóa` : '');
        notice(ws, `Hạ ${d.name}${assistTag}: +${gainedExp} EXP${x2Mult > 1 ? ` (X${x2Mult} sự kiện)` : ''}${overLevelMult > 1.05 ? ` (+${Math.round((overLevelMult - 1) * 100)}% vượt cấp)` : ''}, +${d.copper} đồng${bonusExtras}.${levels ? ` Đạt cấp ${ws.role.level}, +${levels * 5} điểm tiềm năng!` : ""}`);
        if (!d.waveTrial) drops.killed(ws, d);
        save();
      }
    }
    if(d.waveTrial&&waveTrial?.killed(d,beneficiaryWs||rawKillerWs))return;
    const bountyKill=bounty?.onEntityKilled?.(d);
    if(bountyKill?.handledAsWarlord)return;
    const domKill=domainBosses?.onEntityKilled(d,beneficiaryWs||rawKillerWs);
    if(domKill?.handledAsGuard)return;
    activity.killed(d,creditKillerId);
    if(d.worldEvent&&worldEvents?.killed(d,creditKillerId))return;
    if(d.arenaBot){arena.botDown(d,killer);return;}
    if(d.dungeon!==undefined){instances.killed(d);return;}
    const timer=setTimeout(()=>{
      d.respawnTimer=null;
      // The client removes monster corpses after 3 seconds. S115 only revives
      // an entity still in its cache, so respawn needs a full AOI leave/enter.
      world.remove(d.entity);
      domainBosses?.resetBossState(d);
      d.hp=d.maxHp||DUMMY_MAX_HP;d.respawning=false;d.ai=null;
      d.x=d.spawnX;d.y=d.spawnY;d.entity.x=d.x;d.entity.y=d.y;
      world.add(d.entity);
    }, d.respawnMs || 5000);timer.unref();
    d.respawnTimer=timer;
  }
  function recycleJunkGear(ws, { notify = true } = {}) {
    const r = ws?.role;
    if (!r?.inventory?.slots) return { sold: 0, copper: 0 };
    let sold = 0, copper = 0;
    const kept = [];
    for (const it of r.inventory.slots) {
      const def = itemDefById.get(it.id);
      if (plainJunkForAutoRecycle(it, def)) {
        sold += it.count || 1;
        const unit = Math.max(50, Math.floor((def.salePrice || ((def.limitGrade || 1) * 20)) * 0.5));
        copper += unit * (it.count || 1);
      } else {
        kept.push(it);
      }
    }
    if (sold > 0) {
      r.inventory.slots = kept;
      if (Number.isSafeInteger((r.copper || 0) + copper)) r.copper = (r.copper || 0) + copper;
      inventory.snapshot(ws);
      self(ws);
      sheet(ws);
      save();
      if (notify && !ws.isBot) {
        const t = now();
        if (t - (ws._lastAutoRecycleNoticeAt || 0) >= 15000) {
          ws._lastAutoRecycleNoticeAt = t;
          notice(ws, `【Tự Thu Hồi】Đã bán nhanh ${sold} trang bị trắng rác thu về +${copper.toLocaleString('vi-VN')} Đồng, giải phóng ô túi!`);
        }
      }
    }
    return { sold, copper };
  }
  const auto = autoModule.createAuto({
    send,
    save,
    definitions,
    targets: (ws) => {
      return [...(dummies.get(where(ws))?.values() || [])].filter(d =>
        !d.respawning && (!ws.entity?.visible || ws.entity.visible.has(d.entity)));
    },
    cast: (ws, id, b) => {const ok=handle(ws,id,b);const skill=ws.role.autoConfig?.mountSkill;if(id===200&&skill>0){const packet=Buffer.alloc(4);packet.writeInt32BE(skill);mounts.handle(ws,2080,packet);}return ok;},
    mana,
    needsHealing: (ws) => currentHp(ws.role) < stats(ws.role).hp,
    supply,
    loot: (ws, c, a, t) => {
      const picked = drops.autoPick(ws, c, a, t);
      if (ws.role?.autoRecycleJunk === true && (ws.role.inventory?.slots?.length || 0) > 0) {
        const bagItems = ws.role.inventory.slots.filter(it => it.slot >= 100);
        if (bagItems.some(it => plainJunkForAutoRecycle(it, itemDefById.get(it.id)))) {
          recycleJunkGear(ws, { notify: true });
        }
      }
      return picked;
    },
  });
  const death = createDeath({send,world,stats,save,landing,notice,
    transfer:(ws,scene)=>transfer?.(ws,scene),stay:ws=>arena.inArena(ws)||duel.inDuel(ws),
    refresh:(ws,bag)=>{self(ws);sheet(ws);resources(ws);if(bag)inventory.snapshot(ws);}});
  const guild = createGuild({send,clients,roles,save,changed:ws=>{self(ws);inventory.snapshot(ws);}});
  // Solo play: offline consent, stand-ins and arena bots. Every rule is in data/solo-rules.json (LOCAL).
  const solo = createSolo({clients,roles,save,createRole,init:r=>init(r)});
  let equipUpgrade = null, bagpass = null;
  const social = createSocial({
    send,clients,roles,save,scenes,stats,solo,
    inventory:{ snapshot: ws => inventory?.snapshot?.(ws) },
    broadcast: text => systemEvents?.broadcast?.(text),
  });
  // Tỷ võ (1v1 consent duel): server-driven, no real death (death-notice mode 3 then revive in place).
  const duel = createDuel({send,clients,world,save,notice,now,hp:r=>currentHp(r),maxHp:r=>stats(r).hp,
    placeKey:ws=>where(ws),revive:ws=>death.revive(ws,0,true),
    restore:ws=>{const r=ws.role;r.combat.hp=stats(r).hp;r.combat.mp=stats(r).mp;delete r.combat.inCombatUntil;
      if(ws.entity)for(const peer of world.observers(ws.entity))send(peer,110,w=>w.u32(r.id).i32(r.combat.hp).i32(stats(r).hp));self(ws);resources(ws);}});
  const pvp = createPvp({send,clients,world,scenes,roles,save,notice,members:id=>social.members(id),
    hp:r=>currentHp(r),maxHp:r=>stats(r).hp,locked:ws=>arena.pkLocked(ws),def:r=>stats(r).def,dmgTakenMult:r=>itemBuffRules.damageTakenMultiplier(r,now()),flying:ws=>jump.flying(ws),
    duelOpp:(ws,id)=>duel.isOpp(ws,id),duelMatch:(ws,peer)=>duel.inMatch(ws,peer),onDuelDeath:peer=>duel.onDeath(peer),
    arenaMatch:(ws,peer)=>arena.inArena(ws)&&arena.inArena(peer),
    died:(ws,killer,mode=0)=>{auto.stop(ws);meditation.stop(ws);death.died(ws,killer,mode);
      const by=[...clients].find(p=>p.ready&&p.role?.id===killer.id);if(by){cisha?.onKill(by,{victimRole:ws.role});if(!arena.kill(by,ws))huashan.kill(by,ws);}},refresh:ws=>{self(ws);resources(ws);sheet(ws);}});
  const meditation = createMeditation({send,world,auto,notice,
    allowed: ws => currentHp(ws.role)>0 && !jump.flying(ws) && !effects.blocked(ws.entity)
      && !createMounts.ridden(ws.role)
      && !((collision?.maps?.get(ws.role.scene)?.cells[ws.role.y*collision.maps.get(ws.role.scene).w+ws.role.x]||0)&8),
  });
  const itemBuffs = itemBuffRules.create({
    effects,
    stats,
    mana,
    save,
    now,
    onZhenqi: (ws) => { meridian?.qi?.(ws); info(ws); },
  });
  const inventory = createInventory({
    send,
    save,
    stats,
    mana,
    self,
    sheet,
    onSpend: (ws, cost) => vngEvents?.recordSpend(ws, cost),
    vipMall: enableSystemEvents ? vipMallCatalog : null,
    // Items that open a panel or grant a weapon, tried before the generic buff rules.
    useMount:(ws,item)=>mounts.use(ws,item)||tuteng.use(ws,item)||weapon.use(ws,item)||dck.use(ws,item)||lianti?.use(ws,item)||luckycard.use(ws,item)||twitchgift?.use(ws,item)||tuinhuy?.use(ws,item)||tenmau?.use(ws,item)||jianghuTreasure?.use(ws,item)||treasureHunt?.use(ws,item)||waveTrial?.use(ws,item)||legendaryForge?.use(ws,item)||alchemyFurnace?.use(ws,item)||domainBosses?.use(ws,item)||bounty?.use(ws,item),
    // A bow / Động Tiêu (kind 2, position 19) activated from the bag arrives as C261 equip.
    useWeapon:(ws,item)=>weapon.use(ws,item),
    useBuff: (ws,item,def,desc,count,notice) => equipUpgrade?.use(ws,item,count) || jumpAppearanceModule.use(ws,item,count,{notify:notice,save,changed:syncJumpAppearance}) || itemBuffs.use(ws,item,def,desc,count,notice),
    transfer,
    resources,
    // Gear with a known model changes the S116 look (appearance.cjs gearLooks).
    look: ws => { const look = w => { w.u32(ws.role.id); appearanceModule.write(w, ws.role); }; if (ws.entity) for (const peer of world.observers(ws.entity)) send(peer, 116, look); else send(ws, 116, look); },
    // Publisher-authoritative per-scene shop lists when the optional layer is present, plus the LOCAL
    // level 80-120 rows (server/data/local-shop-items.json; docs/PUBLISHER-DATA.md).
    publisherShops: publisherShopsData,
    useSkillBook: (ws, item, itemDef, noticeFn) => {
      const r = ws.role;
      const sk = definitions.find((d) => d.book === item.id || (itemDef?.kind === 5 && d.id === item.id));
      if (!sk) return false;
      if (sk.party > 0 && (r.party || 0) !== sk.party) {
        noticeFn("Bí kíp này không thuộc môn phái của đại hiệp.");
        return true;
      }
      if ((r.level || 1) < (sk.needLevel || 1) && !(r.reincarnation > 0)) {
        noticeFn(`Cần đạt cấp ${sk.needLevel} mới có thể lĩnh ngộ [${sk.name}].`);
        return true;
      }
      r.known ||= {};
      if (r.known[sk.id]) {
        noticeFn(`Đại hiệp đã lĩnh ngộ [${sk.name}] rồi.`);
        return true;
      }
      const usedSlots = new Set(Object.values(r.known).map((v) => v.slot).filter(Boolean));
      let hotSlot = 0;
      if (sk.mode !== 2) {
        for (let s = 1; s <= 10; s++) if (!usedSlots.has(s)) { hotSlot = s; break; }
      }
      r.known[sk.id] = { level: 1, slot: hotSlot };
      item.count--;
      save();
      state(ws);
      sheet(ws);
      self(ws);
      noticeFn(`Chúc mừng! Đã lĩnh ngộ tuyệt kỹ [${sk.name}]!`);
      return true;
    },
  });
  const meridian = createMeridian({
    send,
    save,
    onChange: (ws) => {
      sheet(ws);
      self(ws);
      inventory.snapshot(ws);
      if(ws.entity)for(const peer of world.observers(ws.entity))send(peer,116,w=>{w.u32(ws.role.id);appearanceModule.write(w,ws.role)});
    },
  });
  const mounts = createMounts({send,save,world,speed:movementSpeed,
    inventory,combat:createMountCombat({send,world,stats,
      targets:ws=>dummies.get(where(ws))?.values()||[],
      canAct:ws=>ws.ready&&!jump.flying(ws)&&!effects.blocked(ws.entity)&&currentHp(ws.role)>0,
      heal:(ws,id,n)=>{if(id===55001){if(!inventory.grant(ws.role,900025,1)){notice(ws,'Túi đầy, không thể nhận sữa ngựa.');return;}inventory.snapshot(ws);}else if(id===55006)ws.role.combat.mp=Math.min(stats(ws.role).mp,mana(ws)+n);else if(id===55007)ws.role.combat.pp=Math.min(stats(ws.role).pp,jump.pp(ws)+n);else ws.role.combat.hp=Math.min(stats(ws.role).hp,currentHp(ws.role)+n);resources(ws);self(ws);save();},
      hurt:(ws,d,id,n)=>{monsterAI.engage(d,ws);n=Math.min(combo.damage(ws,d,n),d.hp);d.hp-=n;broadcast(d,109,w=>writeAttack(w,{attacker:ws.role.id,target:d.id,skill:id,dmg:n,hp:d.hp}));broadcast(d,110,w=>w.u32(d.id).i32(d.hp).i32(d.maxHp));if(d.hp===0)killed(d,ws.role.id);else if(d.domainBoss)domainBosses?.onBossDamaged(ws,d);save();}
    }),
    wildDefinitions:(()=>{const grid=collision?.maps?.get(20030);const horses=monstersCatalog.allSpawns(20030,grid).filter(row=>wildHorsesCatalog.horseId(20030,row.cfgId)).map(row=>({entityId:row.id,scene:20030,cfgId:row.cfgId,horseId:wildHorsesCatalog.horseId(20030,row.cfgId),model:row.model,x:row.x,y:row.y}));return [...localWildMounts,...horses];})(),
    canRide:ws=>!jump.flying(ws)&&!effects.blocked(ws.entity)&&currentHp(ws.role)>0,
    onChange:ws=>{sheet(ws);self(ws);resources(ws);jump.state(ws);send(ws,614,w=>w.u16(movementSpeed(ws)));if(ws.entity)for(const peer of world.observers(ws.entity)){send(peer,116,w=>{w.u32(ws.role.id);appearanceModule.write(w,ws.role)});}}
  });
  // Side quests whose reward is a system: 508 Ám khí, 509 Cung (weapon.cjs), 510 Đan điền (dantian.cjs).
  const tasks = createTasks({send,save,scenes,reward,inventory,onChange:ws=>{sheet(ws);self(ws);},
    extraFuncs: (npcId, npc) => [
      ...((enableSystemEvents && npcId === 1727)
        ? [
            { id: 1137, name: 'Hợp Thành Bảo Vật Giang Hồ', kind: 0 },
            { id: 1067, name: 'Nhận Túi Lộc Bảo Vật Ngày', kind: 0 },
            { id: 1042, name: 'Nồi Bánh Chưng Tết', kind: 0 },
            { id: 1174, name: 'Chúc Phúc Năm Mới', kind: 0 },
          ]
        : []),
      ...createLegendaryForge.npcMenuRows(npcId),
      ...createBounty.npcMenuRows(npcId),
      ...npcMenusCatalog.alchemyMenuRows(npcId),
      ...npcMenusCatalog.terrainEncounterRows(npc, npc?.sceneId),
    ],
    onComplete:(ws,d)=>{weapon.questDone(ws,d.id);dantian.questDone(ws,d.id);welfare.record(ws,{tasks:1,exp:d.reward?.exp||0});}});
  const drops = createDrops({
    send,world,save,collision,notice,
    members:ws=>social.members(ws),
    grant:(r,id,n)=>inventory.grant(r,id,n),
    onBagFull: ws => (ws.role?.autoRecycleJunk === true ? recycleJunkGear(ws, { notify: true }).sold > 0 : false),
    changed:ws=>{self(ws);inventory.snapshot(ws);},
    questDrops:publisherQuestDrops,
    extraDrops:(ws,d,sceneId,rand)=>[
      ...createLianti.rollMonsterDrops(ws.role,d,rand),
      ...createCurios.rollMonsterDrops(ws.role,d,sceneId,rand),
      ...sectBalance.rollHighTierGearDrops(ws.role,d,sceneId,rand),
      ...createJianghuTreasure.rollMonsterDrops(ws.role,d,sceneId,rand),
      ...extraMapsCatalog.rollSecretRealmDrops(ws.role,d,sceneId,rand),
      ...createInstances.rollMonsterDrops(ws.role,d,sceneId,rand),
      ...createWeapon.rollWeaponMasterDrops(ws.role,d,sceneId,rand),
      ...createTreasureHunt.rollMonsterDrops(ws.role,d,sceneId,rand),
      ...createLegendaryForge.rollMonsterDrops(ws.role,d,sceneId,rand),
      ...createAlchemyFurnace.rollMonsterDrops(ws.role,d,sceneId,rand),
    ],
  });
  // Systems read out of the original client; each one's protocol and provenance is in docs/PROTOCOL-*.md.
  const refreshAll = ws => { sheet(ws); self(ws); inventory.snapshot(ws); };
  const roleById = id => roles().find(r => r.id === id);
  // Showing or hiding a cung/ống tiêu changes the S116 look (appearance.weaponLooks), so its change
  // also re-broadcasts the look, the way equipping gear does.
  const refreshWeaponLook = ws => { refreshAll(ws); if(ws.entity)for(const peer of world.observers(ws.entity))send(peer,116,w=>{w.u32(ws.role.id);appearanceModule.write(w,ws.role)}); };
  const weapon = createWeapon({send,save,inventory,world,roleById,statsOf:r=>stats(r),onChange:refreshWeaponLook,
    broadcast: text => systemEvents?.broadcast?.(text),
    random:()=>runtime.random()}); // the same roll source as every other combat proc
  // Ám khí rides every attack its owner lands (weapon.fire): S792, then one S109 + S110 per target
  // with the row's skill id (2001-2028), its status effects, and the kill counters of achievements
  // 61/62. Guards and training dummies are never picked as extra targets.
  function anqiProc(ws, primary) {
    const r=ws.role,visible=e=>!!e?.entity&&(!ws.entity?.visible||ws.entity.visible.has(e.entity));
    const monsters=[...(dummies.get(where(ws))?.values()||[])].filter(a=>a.cfgId&&![2456,2457].includes(a.cfgId)&&!a.respawning&&visible(a));
    const main=primary?.player?pvp.victim(ws,primary.id):primary;
    const shot=weapon.fire(ws,{atk:stats(r).atk,primary:main&&visible(main)?main:null,others:[...monsters,...pvp.candidates(ws)]});
    if(shot){
      for(const t of shot.targets){
        if(t.player){
          if(!pvp.hit(ws,t.player,shot.damage,shot.skill,{pure:true}))continue;
          if(currentHp(t.player.role)===0)weapon.counted(ws,'pvp');
          else for(const b of shot.buffs)effects.apply(t.entity,b);
          continue;
        }
        if(t.hp<=0||t.respawning)continue;
        monsterAI.engage(t,ws);
        const n=Math.min(t.hp,shot.damage);t.hp-=n;
        broadcast(t,109,w=>writeAttack(w,{attacker:r.id,target:t.id,skill:shot.skill,dmg:n,hp:t.hp}));
        broadcast(t,110,w=>w.u32(t.id).i32(t.hp).i32(t.maxHp||DUMMY_MAX_HP));
        if(t.hp===0){if(t.cfgId)weapon.counted(ws,'kill');killed(t,r.id);}
        else{if(t.domainBoss)domainBosses?.onBossDamaged(ws,t);for(const b of shot.buffs)effects.apply(t.entity,b);}
      }
    }
    const bowShot=weapon.fireBow(ws,{atk:stats(r).atk,primary:main&&visible(main)?main:null,others:[...monsters,...pvp.candidates(ws)]});
    if(!bowShot)return;
    for(const t of bowShot.targets){
      if(t.player){
        const res=weapon.counterArrowRate(t.player.role);
        if(res>0&&runtime.random()<res)continue;
        const dmg=Math.max(1,Math.round(bowShot.damage*(1-res*0.5)));
        if(!pvp.hit(ws,t.player,dmg,bowShot.skill))continue;
        if(currentHp(t.player.role)>0){
          for(const b of bowShot.buffs)effects.apply(t.entity,b);
          if(bowShot.element==='doc')runtime.poison(r,t.entity);
        }
        continue;
      }
      if(t.hp<=0||t.respawning)continue;
      monsterAI.engage(t,ws);
      const n=Math.min(t.hp,bowShot.damage);t.hp-=n;
      broadcast(t,109,w=>writeAttack(w,{attacker:r.id,target:t.id,skill:bowShot.skill,dmg:n,hp:t.hp}));
      broadcast(t,110,w=>w.u32(t.id).i32(t.hp).i32(t.maxHp||DUMMY_MAX_HP));
      if(t.hp===0)killed(t,r.id);
      else{
        if(t.domainBoss)domainBosses?.onBossDamaged(ws,t);
        for(const b of bowShot.buffs)effects.apply(t.entity,b);
        if(bowShot.element==='doc')runtime.poison(r,t.entity);
      }
    }
  }
  const dugu = createDugu({send,save,onChange:refreshAll,onZhenqi:ws=>meridian.qi(ws)});
  // The other two tabs of the Công pháp panel; both grant skills, so 211/1212 follow a change.
  const dck = createDck({send,save,onChange:refreshAll,onSkills:ws=>state(ws)});
  const gl18 = createGl18({send,save,onChange:refreshAll,onSkills:ws=>state(ws)});
  const dantian = createDantian({send,save,onChange:refreshAll,
    learnSkill:(ws,id)=>{const r=ws.role;r.known[id] ||= {level:1,slot:0};state(ws);}});
  const jingjie = createJingjie({send,save,onChange:refreshAll});
  const lianti = createLianti({send,save,onChange:ws=>{refreshAll(ws);send(ws,614,w=>w.u16(movementSpeed(ws)));}});
  const curios = createCurios({send,save,inventory,transfer:(ws,sc)=>transfer?.(ws,sc),onChange:refreshAll});
  const tuteng = createTuteng({send,save,inventory});
  const prestige = createPrestige({send,save,inventory,onChange:ws=>sheet(ws),
    arenaPool:{get:r=>arena.state(r).prestige,set:(r,v)=>{arena.state(r).prestige=v;}}});
  const mentor = createMentor({send,clients,roles,save,stats,solo,
    writeItem:inventory.writeItem,grant:(r,id,n)=>inventory.grant(r,id,n),changed:ws=>{self(ws);state(ws);}});
  const wedding = createWedding({send,clients,roles,save,scenes,stats,solo,
    grant:(r,id,n)=>inventory.grant(r,id,n),changed:ws=>{self(ws);state(ws);},
    warp:(ws,scene,x,y)=>{if(!transfer?.(ws,scene))return false;Object.assign(ws.role,{x,y});return true;}});
  let activity;
  const systemEvents = createSystemEvents({
    send,
    clients,
    now,
    onBossWave: () => (activity ? activity.respawnBosses() : 0),
  });
  const arena = createArena({send,clients,roles,save,now,
    writeItem:inventory.writeItem,snapshot:inventory.snapshot,self,sheet,resources,
    transfer:(ws,scene)=>transfer?.(ws,scene),
    isOpen:t=>systemEvents.arenaOpen(t),
    onParticipate:ws=>welfare.record(ws,{pvp:1}),
    // Solo play (data/solo-rules.json `arena`, LOCAL): bot opponents fought through the normal cast path.
    bots:solo.rules.arena,isStandIn:solo.isStandIn,world,collision,stats,appearance:appearanceModule,
    place:scene=>{if(!dummies.has(scene))dummies.set(scene,new Map());return dummies.get(scene);},
    hurt:(ws,amount,by)=>{const adj=Math.max(1,Math.floor(amount*itemBuffRules.damageTakenMultiplier(ws.role,now())));const before=currentHp(ws.role),hp=Math.max(0,before-adj);ws.role.combat.hp=hp;ws.role.combat.inCombatUntil=Date.now()+10000;
      for(const peer of world.observers(ws.entity)){send(peer,109,w=>writeAttack(w,{attacker:by.id,target:ws.role.id,skill:50000,dmg:before-hp,hp}));
        send(peer,110,w=>w.u32(ws.role.id).i32(hp).i32(stats(ws.role).hp));if(hp===0)send(peer,111,w=>w.u32(ws.role.id).u32(by.id));}
      if(hp===0){auto.stop(ws);meditation.stop(ws);death.died(ws,by);}self(ws);resources(ws);save();return hp===0;},
    revive:ws=>death.revive(ws,0,true)});
  const huashan = createHuashan({send,clients,roles,save,world,now,
    transfer:(ws,scene)=>transfer?.(ws,scene),
    isOpen:t=>systemEvents.huashanOpen(t),
    windowClosesAt:t=>systemEvents.huashanClosesAt(t),
    onParticipate:ws=>welfare.record(ws,{pvp:1}),
    earn:(role,gain)=>{const a=arena.state(role);a.pending.exp+=gain.exp||0;a.pending.prestige+=gain.prestige||0;},
    hurt:(shooter,ws,amount)=>{
      const victim=typeof ws==='object'&&ws?.role?ws:shooter;
      const rawDmg=typeof ws==='object'&&ws?.role?Number(amount)||0:Number(ws)||0;
      const dmg=Math.max(0,Math.floor(rawDmg*itemBuffRules.damageTakenMultiplier(victim.role,now())));
      const max=stats(victim.role),before=currentHp(victim.role),hp=Math.max(0,before-Math.max(0,Math.floor(dmg)));
      victim.role.combat.hp=hp;victim.role.combat.inCombatUntil=Date.now()+10000;
      const attackerId=shooter!==victim&&shooter?.role?.id?shooter.role.id:0;
      const attackerName=shooter!==victim&&shooter?.role?.name?`${shooter.role.name} (Hỏa Pháo)`:'Hỏa Pháo Chiến Trường';
      if(victim.entity){for(const peer of world.observers(victim.entity)){
        send(peer,109,w=>writeAttack(w,{attacker:attackerId,target:victim.role.id,skill:50000,dmg:before-hp,hp}));
        send(peer,110,w=>w.u32(victim.role.id).i32(hp).i32(max.hp));
        if(hp===0)send(peer,111,w=>w.u32(victim.role.id).u32(attackerId));
      }}
      if(hp===0){auto.stop(victim);meditation.stop(victim);death.died(victim,{id:attackerId,name:attackerName});if(shooter!==victim&&shooter?.role)huashan.kill(shooter,victim);}
      self(victim);resources(victim);save();return hp===0;
    },
    maxHp:ws=>stats(ws.role).hp,
    grant:(r,id,n)=>inventory.grant(r,id,n)});
  // Giao dịch, Phi Cáp Truyền Thư, bày bán: economy.cjs.
  const economy = createEconomy({send,clients,roles,save,inventory,refresh:ws=>{self(ws);sheet(ws);}});
  const instances = createInstances({send,clients,save,world,scenes,collision,
    team:ws=>social.team(ws),actors:key=>dummies.get(key),alive:ws=>currentHp(ws.role)>0,
    stop:ws=>{meditation.stop(ws);auto.stop(ws);jump.stop(ws);},
    reward:(r,exp,copper)=>reward(r,exp,copper),
    inventory,
    mail:economy.mail,
    syncRole:ws=>{meridian.qi(ws);inventory.wallet(ws);inventory.snapshot(ws);self(ws);sheet(ws);},
    onClear:(ws,def)=>{welfare.record(ws,{instances:1,exp:def.reward?.exp||0});if(enableSystemEvents)vngEvents?.onOfflineActivity(ws,'instance');},
    drop:key=>{for(const d of dummies.get(key)?.values()||[]){effects.clear(d.entity);world.remove(d.entity);}dummies.delete(key);monsterAI.forget(key);}});
  activity = createActivity({
    send,
    clients,
    collision,
    world,
    scenes,
    actors:key=>dummies.get(key),
    events:systemEvents,
    onBossKilled:(ws,row)=>{
      welfare.record(ws,{boss:1});
      cisha?.onKill(ws,{isBoss:true});
      if(enableSystemEvents)vngEvents?.onOfflineActivity(ws,'worldBoss');
      systemEvents.broadcast(`【Hệ Thống】Đại hiệp [${ws.role.name}] tại [${row.map}] đã tiêu diệt BOSS Thế Giới [${row.name}], uy chấn giang hồ!`);
    },
  });
  const flying = createFlyingEffects({send,save});
  const amulet = createAmulet({send,save,inventory,onChange:refreshAll});
  const feast = createFeast({send,save,roles,wedding,reward,onChange:ws=>{sheet(ws);self(ws);},onZhenqi:ws=>meridian.qi(ws)});
  const depot = createDepot({send,save,inventory,defs:itemDefById,onChange:ws=>{sheet(ws);self(ws);}});
  const luckycard = createLuckycard({send,save,inventory,onChange:ws=>inventory.snapshot(ws)});
  equipUpgrade = createEquipUpgrade({
    send,save,inventory,self,sheet,resources,
    invalidateRoleCache,
    onLook: ws => {
      const look = w => { w.u32(ws.role.id); appearanceModule.write(w, ws.role); };
      if (ws.entity) for (const peer of world.observers(ws.entity)) send(peer, 116, look);
      else send(ws, 116, look);
    },
    onZhenqi: ws => { meridian.qi(ws); info(ws); },
    rewardExp: (ws, gain) => {
      const levels = reward(ws.role, gain, 0);
      if (levels) { ws.role.combat.hp = stats(ws.role).hp; ws.role.combat.mp = stats(ws.role).mp; state(ws); }
    },
  });
  bagpass = createBagpass({
    send,save,roles,world,inventory,self,sheet,
    broadcast: text => systemEvents?.broadcast?.(text),
    onRenamed: (ws, _oldName, newName) => {
      for (const g of Object.values(guild?.state?.guilds || {})) {
        if (g?.leaderId === ws.role.id) g.leaderName = newName;
      }
    },
  });
  const equipSets = createEquipSets({send});
  const doiPhai = createDoiPhai({
    send,
    save,
    onChange: (ws) => {
      invalidateRoleCache(ws.role);
      info(ws);
      send(ws, 1211, (w) => w.u8(ws.role.head || 10));
      state(ws);
      inventory.snapshot(ws);
      inventory.body(ws);
      equipSets.sync(ws);
      sheet(ws);
      self(ws);
      if (ws.entity) {
        for (const peer of world.observers(ws.entity)) {
          send(peer, 116, (w) => { w.u32(ws.role.id); appearanceModule.write(w, ws.role); });
        }
      }
      emitBreakthroughVfx(ws);
    },
  });
  const honHoan = createHonHoan({send,save,onChange:ws=>{self(ws);sheet(ws);}});
  const lucLong = createLucLong({send,save});
  const thienPhu = createThienPhu({send,save});
  const yuanpan = createYuanpan({send,save,grant:(r,id,n)=>inventory.grant(r,id,n),onChange:ws=>inventory.snapshot(ws)});
  const vanBao = createVanBao({send,save});
  const biguan = createBiguan({send,save,reward,expMultiplier:()=>(enableSystemEvents?systemEvents.expMultiplier():1),onChange:refreshAll,onZhenqi:ws=>meridian.qi(ws)});
  const voice = createVoice({send,clients,save});
  const welfare = createWelfare({send,save,roles,affiche:()=>systemEvents.affiche(),grant:(r,id,n)=>inventory.grant(r,id,n),
    onChestClaim:(ws,_idx,chest)=>{if(enableSystemEvents&&(chest?.need||0)>=100)vngEvents?.onOfflineActivity(ws,'active100');},
    onChange:ws=>{sheet(ws);self(ws);inventory.snapshot(ws);inventory.wallet(ws);}});
  vngEvents = createVngEvents({
    send,
    save,
    clients,
    roles,
    now,
    pushFeatures: enableSystemEvents,
    grant: (r, id, n) => inventory.grant(r, id, n),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    rewardExp: (r, exp, copper) => reward(r, exp, copper),
    power: r => power(r),
    broadcast: text => systemEvents.broadcast(text),
    heldDefs: (ws, ids) => inventory.held(ws, ids.map(id => ({ id }))),
    onNpcDailyStarter: (ws, t) => jianghuTreasure?.claimDailyStarter(ws, t),
    onNpcClaim: (ws, npcId, func, t) =>
      legendaryForge?.handleNpcClaim(ws, npcId, func) ||
      bounty?.handleNpcClaim(ws, npcId, func, t) ||
      alchemyFurnace?.handleNpcClaim(ws, npcId, func, t) ||
      terrainEncounter?.handleNpcClaim(ws, npcId, func),
    onChange: ws => { sheet(ws); self(ws); inventory.snapshot(ws); inventory.wallet(ws); },
  });
  jianghuTreasure = createJianghuTreasure({
    send,
    save,
    now,
    inventory,
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    onMountUnlocked: ws => {
      mounts.login(ws);
      if (ws.entity) for (const peer of world.observers(ws.entity)) send(peer, 116, w => { w.u32(ws.role.id); appearanceModule.write(w, ws.role); });
    },
    broadcast: text => systemEvents.broadcast(text),
    onChange: ws => { sheet(ws); self(ws); resources(ws); meridian.qi(ws); inventory.snapshot(ws); inventory.wallet(ws); vngEvents?.sendGiftDots?.(ws); },
  });
  treasureHunt = createTreasureHunt({
    send,
    save,
    now,
    random: () => runtime.random(),
    scenes,
    collision,
    inventory,
    transfer,
    moveEntity: (ent, nx, ny) => world?.move?.(ent, nx, ny),
    canTeleport: (ws) => {
      if ((currentHp(ws.role) || 0) <= 0) { notice(ws, 'Nhân vật đang trọng thương, hãy hồi sinh trước!'); return false; }
      if (duel.inDuel(ws) || waveTrial?.inTrial?.(ws) || ws.place) { notice(ws, 'Không thể dùng La Bàn truyền tống khi đang ở Phó Bản / Lôi Đài / Tỷ Võ!'); return false; }
      return true;
    },
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    spawnGuardian: (spec) => worldEvents?.spawnTreasureGuardian?.(spec),
    onTopupBonus: (ws, pts, src) => vngEvents?.recordTopup?.(ws, pts, { creditWallet: true, source: src }),
    broadcast: (text) => systemEvents.broadcast(text),
    onChange: (ws) => { sheet(ws); self(ws); resources(ws); meridian.qi(ws); inventory.snapshot(ws); inventory.wallet(ws); vngEvents?.sendGiftDots?.(ws); },
  });
  terrainEncounter = createTerrainEncounters({
    send,
    save,
    now,
    scenes,
    collision,
    effects,
    stats: (r) => stats(r),
    currentHp: (r) => currentHp(r),
    rewardExp: (r, exp, copper) => reward(r, exp, copper),
    transfer,
    moveEntity: (ent, nx, ny) => world?.move?.(ent, nx, ny),
    canTeleport: (ws) => {
      if ((currentHp(ws.role) || 0) <= 0) { notice(ws, 'Nhân vật đang trọng thương, hãy hồi sinh trước!'); return false; }
      if (duel.inDuel(ws) || waveTrial?.inTrial?.(ws) || ws.place) { notice(ws, 'Không thể truyền tống Kỳ Ngộ khi đang ở Phó Bản / Lôi Đài / Tỷ Võ!'); return false; }
      return true;
    },
    spawnHeartDemon: (spec) => worldEvents?.spawnHeartDemonTrial?.(spec),
    emitBreakthroughVfx,
    onChange: (ws) => { sheet(ws); self(ws); resources(ws); meridian.qi(ws); inventory.wallet(ws); },
  });
  legendaryForge = createLegendaryForge({
    send,
    save,
    defsById: itemDefById,
    inventory,
    equipSets,
    transfer,
    moveEntity: (ent, nx, ny) => world?.move?.(ent, nx, ny),
    canTeleport: (ws) => {
      if ((currentHp(ws.role) || 0) <= 0) { notice(ws, 'Nhân vật đang trọng thương, hãy hồi sinh trước!'); return false; }
      if (duel.inDuel(ws) || waveTrial?.inTrial?.(ws) || ws.place) { notice(ws, 'Không thể truyền tống Lò Rèn khi đang ở Phó Bản / Lôi Đài / Tỷ Võ!'); return false; }
      return true;
    },
    openNpcMenu: (ws, npcId) => {
      const buf = Buffer.alloc(4);
      buf.writeInt32BE(npcId, 0);
      tasks.handle(ws, 300, buf);
    },
    invalidateRoleCache,
    onForged: (ws, weaponIt) => {
      inventory.snapshot(ws);
      inventory.body(ws);
      sheet(ws);
      self(ws);
      resources(ws);
      meridian.qi(ws);
      if (weaponIt && (weaponIt.slot || 0) < 100) {
        const writeLook = (w) => { w.u32(ws.role.id); appearanceModule.write(w, ws.role); };
        if (ws.entity) for (const peer of world.observers(ws.entity)) send(peer, 116, writeLook);
        else send(ws, 116, writeLook);
      }
    },
    emitBreakthroughVfx,
    broadcast: (text) => systemEvents?.broadcast?.(text),
  });
  alchemyFurnace = createAlchemyFurnace({
    send,
    save,
    now,
    random: () => runtime.random(),
    inventory,
    itemBuffRules,
    transfer,
    moveEntity: (ent, nx, ny) => world?.move?.(ent, nx, ny),
    canTeleport: (ws) => {
      if ((currentHp(ws.role) || 0) <= 0) { notice(ws, 'Nhân vật đang trọng thương, hãy hồi sinh trước!'); return false; }
      if (duel.inDuel(ws) || waveTrial?.inTrial?.(ws) || ws.place) { notice(ws, 'Không thể truyền tống Đan Lô khi đang ở Phó Bản / Lôi Đài / Tỷ Võ!'); return false; }
      return true;
    },
    openNpcMenu: (ws, npcId) => {
      const buf = Buffer.alloc(4);
      buf.writeInt32BE(npcId, 0);
      tasks.handle(ws, 300, buf);
    },
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onChange: (ws) => {
      invalidateRoleCache(ws.role);
      inventory.snapshot(ws);
      sheet(ws);
      self(ws);
      resources(ws);
      meridian.qi(ws);
    },
    broadcast: (text) => systemEvents?.broadcast?.(text),
  });
  const bossSpeech = createMobSpeech({
    send,
    world,
    table: mobtalkTable || new Map(),
    now,
    random: () => runtime.random(),
  });
  domainBosses = createDomainBosses({
    send,
    save,
    world,
    scenes,
    collision,
    dummies,
    monsterAI,
    drops,
    inventory,
    defsById: itemDefById,
    mobtalkTable,
    mobSpeech: bossSpeech,
    members: (ws) => social.members(ws),
    stats: (r) => stats(r),
    currentHp: (r) => currentHp(r),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    transfer,
    moveEntity: (ent, nx, ny) => world?.move?.(ent, nx, ny),
    canTeleport: (ws) => {
      if ((currentHp(ws.role) || 0) <= 0) { notice(ws, 'Nhân vật đang trọng thương, hãy hồi sinh trước!'); return false; }
      if (duel.inDuel(ws) || waveTrial?.inTrial?.(ws) || ws.place) { notice(ws, 'Không thể truyền tống săn BOSS Hộ Vực khi đang ở Phó Bản / Lôi Đài / Tỷ Võ!'); return false; }
      return true;
    },
    ensureSceneSpawns: (ws) => dummy(ws),
    emitBreakthroughVfx,
    onChange: (ws) => {
      invalidateRoleCache(ws.role);
      inventory.snapshot(ws);
      inventory.wallet(ws);
      sheet(ws);
      self(ws);
      resources(ws);
      meridian.qi(ws);
    },
    random: () => runtime.random(),
  });
  flashshop = createFlashshop({
    send,
    save,
    now,
    showOnLogin: enableSystemEvents,
    heldDefs: (ws, ids) => inventory.held(ws, ids.map(id => ({ id }))),
    grant: (r, id, n) => inventory.grant(r, id, n),
    onSpend: (ws, cost) => vngEvents.recordSpend(ws, cost),
    broadcast: text => systemEvents.broadcast(text),
    onChange: ws => { sheet(ws); self(ws); inventory.snapshot(ws); inventory.wallet(ws); },
  });
  twitchgift = createTwitchgift({
    send,
    save,
    now,
    inventory,
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    broadcast: text => systemEvents.broadcast(text),
    onChange: ws => { sheet(ws); self(ws); inventory.snapshot(ws); inventory.wallet(ws); },
  });
  tuinhuy = createTuinhuy({
    send,
    save,
    inventory,
    broadcast: text => systemEvents.broadcast(text),
  });
  cisha = createCisha({
    send,
    save,
    clients,
    roles,
    scenes,
    inventory,
    pvp,
    now,
    showOnLogin: enableSystemEvents,
    onSpend: (ws, cost) => vngEvents.recordSpend(ws, cost),
    broadcast: text => systemEvents.broadcast(text),
  });
  tetEvents = createTetEvents({
    send,
    save,
    now,
    inventory,
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    broadcast: text => systemEvents.broadcast(text),
    onChange: ws => { sheet(ws); self(ws); inventory.snapshot(ws); inventory.wallet(ws); },
  });
  tenmau = createTenmau({
    send,
    save,
    inventory,
    now,
  });
  worldEvents = createWorldEvents({
    enabled: enableSystemEvents,
    send,
    clients,
    world,
    collision,
    scenes,
    ensureSceneLoaded: scId => { if (!dummies.has(scId) && scenes.has(scId)) dummy({ role: { scene: scId } }); },
    actorsOf: scId => dummies.get(scId),
    ownerOf: id => online(id),
    clearEffects: ent => effects.clear(ent),
    rewardExp: (r, exp, copper) => reward(r, exp, copper),
    grant: (r, id, n) => inventory.grant(r, id, n),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    onBossRecord: ws => welfare.record(ws, { boss: 1 }),
    onHeartDemonSlain: (ws, bossActor) => terrainEncounter?.onHeartDemonSlain(ws, bossActor),
    onChange: ws => { sheet(ws); self(ws); inventory.snapshot(ws); inventory.wallet(ws); },
    broadcast: text => systemEvents.broadcast(text),
    save,
    now,
  });
  reincarnation = createReincarnation({
    send,
    save,
    grant: (r, id, n) => inventory.grant(r, id, n),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    triggerGuardKneel: (msg, ms) => worldEvents.triggerGuardKneel(msg, ms),
    broadcast: text => systemEvents.broadcast(text),
    stats: r => stats(r),
    invalidateRoleCache,
    onChange: ws => { sheet(ws); self(ws); resources(ws); state(ws); inventory.snapshot(ws); inventory.wallet(ws); meridian.qi(ws); },
  });
  const ascension = createAscension({
    send,
    save,
    grant: (r, id, n) => inventory.grant(r, id, n),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    triggerGuardKneel: (msg, ms) => worldEvents.triggerGuardKneel(msg, ms),
    broadcast: text => systemEvents.broadcast(text),
    stats: r => stats(r),
    invalidateRoleCache,
    onChange: ws => { sheet(ws); self(ws); resources(ws); state(ws); inventory.snapshot(ws); inventory.wallet(ws); meridian.qi(ws); },
  });
  bounty = createBounty({
    send,
    scenes,
    world,
    collision,
    dummies,
    monsterAI,
    drops,
    inventory,
    social,
    defsById: itemDefById,
    mobtalkTable,
    ensureDummies: ws => dummy(ws),
    emitBreakthroughVfx,
    transfer,
    save,
    rewardExp: (r, exp, copper) => reward(r, exp, copper),
    grant: (r, id, n) => inventory.grant(r, id, n),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    broadcast: text => systemEvents.broadcast(text),
    onChange: ws => { sheet(ws); self(ws); inventory.snapshot(ws); inventory.wallet(ws); meridian.qi(ws); },
    now,
  });
  waveTrial = createWaveTrial({
    send,
    world,
    scenes,
    collision,
    dummies,
    monsterAI,
    effects,
    inventory,
    stats: r => stats(r),
    rewardExp: (r, exp, copper) => reward(r, exp, copper),
    grant: (r, id, n) => inventory.grant(r, id, n),
    deliverMail: (r, opts) => economy.mail.deliver(r, opts),
    onTopupBonus: (ws, pts, src) => vngEvents.recordTopup(ws, pts, { creditWallet: true, source: src }),
    stopActions: ws => { meditation.stop(ws); auto.stop(ws); jump.stop(ws); },
    onChange: ws => { sheet(ws); self(ws); resources(ws); inventory.snapshot(ws); inventory.wallet(ws); meridian.qi(ws); },
    broadcast: text => systemEvents.broadcast(text),
    roles,
    save,
    now,
    random: () => runtime.random(),
  });
  const achievements = createAchievements({send,roles,clients,save,
    grant:(r,id,n)=>inventory.grant(r,id,n),notice});
  const questSpawns = createQuestSpawns({send,world,collision,save,effects,
    actors:key=>dummies.get(key),placeKey:ws=>where(ws),definitions:tasks.definitions});
  function syncJumpAppearance(ws) {
    const flags=jumpAppearanceModule.flags(ws.role);
    ws.lastJumpAppearance=flags;jump.state(ws);
    if(ws.entity)for(const peer of world.observers(ws.entity))send(peer,116,w=>{w.u32(ws.role.id);appearanceModule.write(w,ws.role);});
  }
  function init(r) {
    if (r.isClone === true && r._cloneInited === true) return;
    tasks.init(r);
    mounts.init(r);
    inventory.init(r);
    meridian.init(r);
    // weapon spends r.zhenqi, so it has to see the meridian state first.
    weapon.init(r);
    dugu.init(r);
    dck.init(r);
    gl18.init(r);
    dantian.init(r);
    jingjie.init(r);
    lianti.init(r);
    r.points ||= [0, 0, 0, 0];
    r.free ??= 10;
    r.copper ??= 10000;
    r.known ||= {};
    r.combat ||= { cooldowns: {}, castUntil: 0 };
    r.combat.buffs ||= {};
    if (r.combat.effects) {
      let nowMs = -1;
      for (const k in r.combat.effects) {
        if (nowMs < 0) nowMs = now();
        if ((r.combat.effects[k]?.until || 0) <= nowMs) delete r.combat.effects[k];
      }
    }
    const starter = starterByParty.get(r.party);
    r.known[50000] ||= { level: 1, slot: 2 };
    if (starter) r.known[starter.id] ||= { level: 1, slot: 1 };
    if (r.isClone === true) setHiddenCache(r, "_cloneInited", true);
  }
  function stats(r) {
    const nowMs = now();
    const cloneStatic =
      r.isClone === true &&
      !hasActiveTimedKey(r.combat?.buffs, nowMs, true) &&
      !hasActiveTimedKey(r.combat?.effects, nowMs, true);
    if (cloneStatic && r._cloneStats) return r._cloneStats;
    init(r);
    const stamp = !r.isClone ? statsStamp(r, nowMs) : null;
    if (stamp !== null && r._liveStats && r._liveStats.stamp === stamp) {
      return r._liveStats.value;
    }
    const gear = inventory.bonuses(r);
    if(status(r,52005))gear.atk-=gear.weaponAtk||0;
    if(status(r,52004))gear.def-=gear.armorDef||0;
    const pet=mounts.bonuses(r);
    gear.hp+=pet[0];gear.atk+=pet[3];gear.def+=pet[4];
    const passive = passiveStats(r);
    passive.mp+=pet[1];passive.pp+=pet[2];passive.crit+=pet[5];passive.dodge+=pet[6];
    const meridianAdd = status(r,58004) ? Array(7).fill(0) : meridian.add(r);
    const systems = [dck.add(r), dugu.add(r), gl18.add(r), dantian.add(r), jingjie.add(r), lianti.add(r), amulet.add(r)]
      .reduce((sum, add) => sum.map((v, i) => v + (add[i] || 0)), Array(7).fill(0));
    const bk = weapon.bonuses(r);
    gear.hp += bk.hp; gear.atk += bk.atk; gear.def += bk.def;
    passive.mp += bk.mp; passive.pp += bk.sp; passive.crit += bk.crit;
    const equipUp = equipUpgrade.bonuses(r);
    gear.atk += equipUp.atk; gear.def += equipUp.def; gear.hp += equipUp.hp;
    passive.crit += equipUp.crit; passive.dodge += equipUp.dodge; passive.mp += equipUp.mp; passive.pp += equipUp.pp;
    const reinc = createReincarnation.bonuses(r);
    gear.atk += reinc.atk; gear.def += reinc.def; gear.hp += reinc.hp;
    passive.crit += reinc.crit; passive.dodge += reinc.dodge; passive.mp += reinc.mp; passive.pp += reinc.pp;
    const asc = createAscension.bonuses(r);
    gear.atk += asc.atk; gear.def += asc.def; gear.hp += asc.hp;
    passive.crit += asc.crit; passive.dodge += asc.dodge; passive.mp += asc.mp; passive.pp += asc.pp;
    passive.crit += gear.crit || 0; passive.dodge += gear.dodge || 0; passive.mp += gear.mp || 0; passive.pp += gear.sp || 0;
    const active = (id) => (r.combat.buffs[id]?.until || 0) > nowMs;
    const computed = extraMapsCatalog.applyTerrainBuffBonuses(r, itemBuffRules.modify(r, equipSets.apply(r, {
      hp: Math.floor(
        (1000 + (r.level - 1) * 40 + gear.hp + r.points[3] * 8 + passive.hp + meridianAdd[4] + systems[4]) *
          (active(58002) ? 1.25 : 1),
      ),
      mp: 500 + (r.level - 1) * 10 + r.points[3] * 4 + passive.mp + meridianAdd[5] + systems[5],
      pp: 100 + r.points[3] + passive.pp + meridianAdd[6] + systems[6],
      atk: Math.floor(
        (50 + (r.level - 1) * 5 + gear.atk + r.points[0] * 2 + passive.atk + meridianAdd[0] + systems[0]) *
          (active(52008) ? 1+Math.min(1,(r.known[52008]?.level||0)*.01) : 1) *
          (active(58001) ? 1.5 : 1),
      ),
      def: Math.floor(
        (10 + (r.level - 1) * 2 + gear.def + r.points[1] * 2 + passive.def + meridianAdd[1] + systems[1]) *
          (active(52009) ? 1+Math.min(1,(r.known[52009]?.level||0)*.01) : 1) *
          (active(58001) ? 0.75 : 1),
      ),
      crit: Math.floor((r.points[2] + passive.crit + meridianAdd[2] + systems[2])*(status(r,53025)?.8:1)),
      dodge: Math.floor((r.points[2] * 2 + passive.dodge + meridianAdd[3] + systems[3])*(status(r,53023)?.8:1)*(active(58002)?.75:1)),
    })), nowMs);
    if (cloneStatic) return setHiddenCache(r, "_cloneStats", computed);
    if (stamp !== null) setHiddenCache(r, "_liveStats", { stamp, value: computed });
    return computed;
  }
  // Lực chiến (combat power)
  function power(r) {
    const nowMs = now();
    const cloneStatic =
      r.isClone === true &&
      !hasActiveTimedKey(r.combat?.buffs, nowMs, true) &&
      !hasActiveTimedKey(r.combat?.effects, nowMs, true);
    if (cloneStatic && r._clonePower !== undefined) return r._clonePower;
    const st = stats(r);
    if (!r.isClone && r._liveStats && r._livePower && r._livePower.stamp === r._liveStats.stamp) {
      return r._livePower.value;
    }
    const p = combatPower.compute(r, st);
    if (cloneStatic) return setHiddenCache(r, "_clonePower", p);
    if (!r.isClone && r._liveStats) setHiddenCache(r, "_livePower", { stamp: r._liveStats.stamp, value: p });
    return p;
  }
  function resources(ws) {
    send(ws,212,w=>w.i32(mana(ws)).i32(stats(ws.role).mp));
    send(ws,822,w=>w.i32(jump.pp(ws)).i32(stats(ws.role).pp));
  }
  function supply(ws,c) {
    const r=ws.role,max=stats(r);
    if(currentHp(r)<=0 || effects.blocked(ws.entity))return;
    const plans=[['hp','isSupplyHP','hpCount','hpType',[[900001,300],[2014,30000]]],
      ['mp','isSupplyMP','mpCount','mpType',[[900002,150],[2015,30000]]],
      ['pp','isSupplySP','spCount','spType',[[2016,1000]]]];
    for(const [key,flag,threshold,order,choices] of plans){
      const current=key==='hp'?currentHp(r):key==='mp'?mana(ws):jump.pp(ws);
      if(!c[flag] || !c[threshold] || current*100>=max[key]*c[threshold])continue;
      if(choices.some(([id])=>itemBuffRules.active(r,id)))continue;
      const ordered=[...choices].sort((a,b)=>c[order]===1?a[1]-b[1]:b[1]-a[1]);
      let item=ordered.map(([id])=>r.inventory.slots.find(it=>it.id===id&&it.slot>=100&&it.count>0)).find(Boolean);
      if(!item && !ws.isBot && r.autoBuyPotion !== false && (key==='hp'||key==='mp')){
        const buyId = key==='hp' ? 900001 : 900002;
        const buyCost = key==='hp' ? 2000 : 1600;
        if((r.copper||0)>=buyCost && inventory.grant(r,buyId,20)){
          r.copper-=buyCost;
          inventory.snapshot(ws);
          self(ws);
          save();
          const t=now();
          if(t-(ws._lastAutoPotionNoticeAt||0)>=30000){
            ws._lastAutoPotionNoticeAt=t;
            const pName=key==='hp'?'Kim Sang Dược':'Nội Lực Đan';
            notice(ws,`【Tự Mua Thuốc】Đã tự mua 20 bình ${pName} (-${buyCost.toLocaleString('vi-VN')} Đồng) để tiếp tục luyện công!`);
          }
          item=r.inventory.slots.find(it=>it.id===buyId&&it.slot>=100&&it.count>0);
        }
      }
      if(!item)continue;
      const b=Buffer.alloc(10);b.writeInt32BE(item.id);b.writeInt16BE(item.slot,4);b.writeInt32BE(1,6);
      inventory.handle(ws,260,b);
    }
  }
  function currentHp(r) {
    const max = stats(r).hp;
    if (r.combat && r.combat.hp !== undefined && !Number.isFinite(r.combat.hp)) r.combat.hp = max;
    return Math.min(max, r.combat.hp ?? max);
  }
  function supportCast(ws, skill, target) {
    const r = ws.role,
      d = byId.get(skill),
      rule = support[skill],
      now = Date.now();
    if (!learned(r, d) || (target !== r.id && target !== 0)) return;
    if(skill===6003){notice(ws,"Thủ Hộ cần phối ngẫu và hệ thống hồi sinh phối ngẫu; chưa thể kích hoạt.");return;}
    const cost=skill===58001?1000:10;
    const p=runtime.rule(skill)?.parameters || {};
    if (
      now < r.combat.castUntil ||
      now < (r.combat.cooldowns[skill] || 0)
    )
      return;
    if(mana(ws)<cost){notice(ws,"Không đủ nội lực: kỹ năng cần "+cost+" NL.");return;}
    if (rule.kind === "heal" && currentHp(r) >= stats(r).hp) return;
    r.combat.mp -= cost;
    r.combat.castUntil = now + timing.actionDelay(r);
    const cd = timing.cooldown(r,d);
    r.combat.cooldowns[skill] = now + cd;
    if (rule.kind === "heal")
      r.combat.hp = Math.min(
        stats(r).hp,
        currentHp(r) + Math.max(1, Math.floor(stats(r).hp * Math.min(1,skillLevel(r,skill)*(p.max_hp_ratio_per_level||0)))),
      );
    else {
      if(skill===58002)r.combat.hp=currentHp(r);
      const duration=p.duration_ms || Math.min(p.max_duration_ms||120000,(p.duration_per_level_ms||1000)*(skillLevel(r,skill)||1));
      r.combat.buffs[skill] = { until: now + duration };
      if (ws.entity)
        effects.apply(ws.entity, {
          id: skill,
          icon: d.icon,
          name: d.name,
          desc: d.desc,
          duration,
          status: 0,
        });
    }
    for (const peer of world.observers(ws.entity))
      send(peer, 214, (w) => w.u32(r.id).i32(skill).u8(1).u32(r.id).u16(0));
    send(ws, 213, (w) => w.u8(1).i32(skill).u32(cd).u32(cd));
    send(ws, 212, (w) => w.i32(r.combat.mp).i32(stats(r).mp));
    send(ws, 112, (w) => w.u8(0).str("Đã dùng " + d.name));
    sheet(ws);
    self(ws);
    save();
  }
  function mana(ws) {
    const max = stats(ws.role).mp,
      now = Date.now();
    const combat = ws.role.combat;
    combat.mp ??= max;
    combat.mpAt ??= now;
    const elapsed = Math.max(0, Math.floor((now - combat.mpAt) / 1000));
    combat.mp = Math.min(max, combat.mp + elapsed * 5);
    combat.mpAt += elapsed * 1000;
    return combat.mp;
  }
  function sheet(ws) {
    const r = ws.role,
      s = stats(r);
    send(ws, 380, (w) => {
      w.u16(r.level)
        .f64(r.exp || 0)
        .f64(requiredExp(r.level))
        .i32(currentHp(r))
        .i32(s.hp)
        .i32(s.mp)
        .i32(s.pp)
        .i32(s.atk)
        .i32(s.def)
        .i32(s.crit)
        .i32(s.dodge)
        .u16(timing.attackSpeed(r))
        .u16(movementSpeed(ws))
        .i32(r.free);
      for (const p of r.points) w.i32(p);
      w.f64(r.copper);
    });
    info(ws);
    // Every worn-gear change (equip, unequip, upgrade) ends in sheet(); S1214 goes out only on a change.
    equipSets.sync(ws);
  }
  function info(ws) {
    let r = ws.role,
      s = stats(r);
    send(ws, 1210, (w) =>
      w
        .u8(r.party)
        .u8(r.head)
        .str("")
        .str("")
        .i32(0)
        .i32(r.zhenqi.now)
        .i32(r.zhenqi.max)
        .i32(mana(ws))
        .i32(s.mp)
        .i32(jump.pp(ws))
        .i32(s.pp)
        // 12th field: DV Thành Chiến, the siege half of Danh vọng (the arena half rides packet 936).
        .i32(prestige.siege(r))
        .u8(0),
    );
  }
  function emitBreakthroughVfx(ws) {
    if (!ws?.ready || !ws.role?.id || ws.isBot) return;
    const t = Date.now();
    if (t - (ws._lastShakeVfxAt || 0) < 350) return;
    ws._lastShakeVfxAt = t;
    const write = (w) => w.u32(ws.role.id);
    if (ws.entity) {
      for (const peer of world.observers(ws.entity)) if (!peer.isBot) send(peer, 117, write);
    } else {
      send(ws, 117, write);
    }
  }
  function self(ws) {
    let r = ws.role,
      s = stats(r);
    const curLv = r.level || 1,
      curReinc = r.reincarnation || 0,
      curAsc = r.ascension || 0,
      curLianti = r.lianti?.realm || 1,
      curJingjie = r.jingjie?.level || 0,
      curDantian = r.dantian?.level || 0;
    const hadSnap = ws._vfxSnap !== undefined;
    const brokeThrough = hadSnap && ws.ready && !ws.isBot && (
      curLv > ws._vfxSnap.lv ||
      curReinc > ws._vfxSnap.reinc ||
      curAsc > ws._vfxSnap.asc ||
      curLianti > ws._vfxSnap.lianti ||
      curJingjie > ws._vfxSnap.jingjie ||
      curDantian > ws._vfxSnap.dantian
    );
    ws._vfxSnap = { lv: curLv, reinc: curReinc, asc: curAsc, lianti: curLianti, jingjie: curJingjie, dantian: curDantian };
    send(ws, 113, (w) =>
      w
        .u16(r.level)
        .f64(r.exp || 0)
        .f64(requiredExp(r.level))
        .i32(currentHp(r))
        .i32(s.hp)
        .i32(s.atk)
        .i32(s.def)
        .f64(r.copper),
    );
    if (brokeThrough) emitBreakthroughVfx(ws);
  }
  function catalog(ws) {
    send(ws, 210, (w) => {
      w.u16(definitions.length);
      for (const d of definitions)
        w.i32(d.id)
          .str(d.name)
          .str(d.desc)
          .i32(d.icon)
          .u8(d.party)
          .u16(d.needLevel)
          .u8(d.mode)
          .u8(d.range)
          .u8(d.maxTargets)
          .i32(d.e0)
          .i32(d.e1)
          .i32(d.e2)
          .i32(d.sound)
          .u8(d.tab)
          .u8(d.showOrder)
          .u8(d.scope);
    });
    send(ws, 1400, (w) => {
      w.u16(definitions.length);
      for (const d of definitions)
        w.i32(d.id)
          .i32(d.book || 0)
          .i32(d.bookIcon || 0)
          .i32(d.iconBig || d.icon)
          .u8(d.skillType || 2)
          .u8(d.depParam || 0)
          .u16(d.depValue || 0)
          .u16(d.bangGong || 0)
          .u32(d.cdOwn || 0)
          .u8(d.flags || 0);
    });
    state(ws);
  }
  function state(ws) {
    const r = ws.role,
      s = stats(r),
      known = Object.entries(r.known);
    send(ws, 211, (w) => {
      w.u8(r.party).u8(0).i32(mana(ws)).i32(s.mp).u8(known.length);
      for (const [id, k] of known)
        w.i32(+id)
          .u16(k.level)
          .u8(k.slot)
          .u16(+id === 50000 ? 0 : (chuongMp(+id, k.level) ?? (runtime.rule(+id)?.parameters.mp_cost || 10)))
          .u32(timing.cooldown(r,byId.get(+id)||{id:+id}))
          .u32(Math.max(0, (ws.role.combat.cooldowns?.[id] || 0) - Date.now()))
          .u32(timing.cooldown(r,byId.get(+id)||{id:+id}));
    });
    send(ws, 1212, (w) => {
      w.f64(known.reduce((sum, [, k]) => sum + k.level, 0)).u8(known.length);
      for (const [id, k] of known)
        w.i32(+id)
          .u16(k.level)
          .u16(k.level + 1)
          .f64(100 * k.level)
          .i32(0)
          .i32(0)
          .u8(k.level >= r.level ? 1 : 0);
    });
    if(ws.entity)for(const peer of world.observers(ws.entity))send(peer,116,w=>{w.u32(r.id);appearanceModule.write(w,r)});

  }
  function broadcast(d, id, fn) {
    if (!d) return;
    for (const ws of world.observers(d.entity)) send(ws, id, fn);
  }
  function dummy(ws) {
    const r = ws.role, place = where(ws);
    if (dummies.has(place)) return;
    const actors = new Map();
    dummies.set(place, actors);
    function spawn(d) {
      d.spawnX = d.x; d.spawnY = d.y; d.hp = d.maxHp;
      if (place !== r.scene) d.dungeon = place;
      d.entity = { id: d.id, actor: d, scene: r.scene, place, x: d.x, y: d.y,
        write: w => w.u32(d.id).u8(3).str(d.name).i32(d.cfgId || 0).i32(d.model || 143)
          .u8(0).u16(d.level ?? 1).i16(d.x).i16(d.y).u8(d.direction || 0)
          .i32(d.hp).i32(d.maxHp).u8(d.hp <= 0 ? 1 : 0).u8(0).u16(0) };
      actors.set(d.id, d); world.add(d.entity);
    }
    if (r.scene === 20001 && trainingDummy) spawn({ id: 500001, x: 91, y: 94, name: "Mộc Nhân Luyện Công", maxHp: DUMMY_MAX_HP });
    const scene = scenes.get(r.scene), grid = collision?.maps?.get(r.scene);
    if (!scene || !grid) return;
    // A dungeon floor without verified monsters borrows them from another floor (instances.cjs, LOCAL),
    // and Anh Hùng / Hồng Hoang runs dynamically scale monster level (120–500), HP & rewards per floor.
    for (const row of (place !== r.scene && instances.spawnsForPlace(place, r.scene, () => monstersCatalog.spawns(r.scene, grid))) || monstersCatalog.spawns(r.scene, grid)) spawn(row);
    if (place === r.scene) {
      for (const dec of extraMapsCatalog.decorations(r.scene, grid)) world.add(dec);
    }
  }

  function notice(ws, text) {
    send(ws, 112, (w) => w.u8(1).str(text));
  }
  function handle(ws, id, b) {
    const r = ws.role;
    init(r);
    if (death.handle(ws,id,b)) return true;
    // A dead player can only choose how to revive.
    if (death.dead(ws) && [6,200,819,351,1120].includes(id)) return true;
    if (guild.handle(ws,id,b)) return true;
    if (social.handle(ws,id,b)) return true;
    if (cisha.handle(ws,id,b)) return true;
    if (pvp.handle(ws,id,b)) return true;
    if (meditation.handle(ws,id,b)) return true;
    if ([3,10061,10051,819,200,6,351].includes(id)) meditation.stop(ws);
    if(id===819){jump.handle(ws,b);return true;}
    if ((id === 200 || id === 6) && jump.flying(ws))return true;
    if ((id === 200 || id === 6) && (effects.blocked(ws.entity) || (id===200 && b.readInt32BE()!==50000 && status(r,52002)))) return true;
    if (instances.handle(ws, id, b) || activity.handle(ws, id, b)) return true;
    if (tasks.handle(ws, id, b)) return true;
    if (mounts.handle(ws, id, b)) return true;
    if (meridian.handle(ws, id, b)) return true;
    // Đan Điền and Cảnh giới share packet 740 and tell each other apart by its `system` byte, so
    // either order works; both return false for the other's system.
    if (dantian.handle(ws, id, b)) return true;
    if (jingjie.handle(ws, id, b)) return true;
    if (lianti.handle(ws, id, b)) return true;
    if (curios.handle(ws, id, b)) return true;
    if (dugu.handle(ws, id, b) || dck.handle(ws, id, b) || gl18.handle(ws, id, b)) return true;
    if (weapon.handle(ws, id, b)) return true;
    if (tuteng.handle(ws, id, b)) return true;
    if (equipUpgrade.handle(ws, id, b)) return true;
    if (prestige.handle(ws, id, b)) return true;
    if (mentor.handle(ws, id, b)) return true;
    if (wedding.handle(ws, id, b)) return true;
    if (arena.handle(ws, id, b)) return true;
    if (huashan.handle(ws, id, b)) return true;
    if (amulet.handle(ws, id, b)) return true;
    if (feast.handle(ws, id, b)) return true;
    if (luckycard.handle(ws, id, b)) return true;
    if (depot.handle(ws, id, b)) return true;
    if (drops.handle(ws, id, b)) return true;
    if (economy.handle(ws, id, b)) return true;
    if (flying.handle(ws, id, b)) return true;
    if (doiPhai.handle(ws, id, b)) return true;
    if (honHoan.handle(ws, id, b)) return true;
    if (lucLong.handle(ws, id, b)) return true;
    if (thienPhu.handle(ws, id, b)) return true;
    if (yuanpan.handle(ws, id, b)) return true;
    if (vanBao.handle(ws, id, b)) return true;
    if (biguan.handle(ws, id, b)) return true;
    if (voice.handle(ws, id, b)) return true;
    if (welfare.handle(ws, id, b)) return true;
    if (vngEvents.handle(ws, id, b)) return true;
    if (flashshop.handle(ws, id, b)) return true;
    if (twitchgift.handle(ws, id, b)) return true;
    if (tuinhuy.handle(ws, id, b)) return true;
    if (tetEvents.handle(ws, id, b)) return true;
    if (tenmau.handle(ws, id, b)) return true;
    if (bagpass.handle(ws, id, b)) return true;
    if (id === 262 && bagpass.isLocked(ws)) {
      notice(ws, "Rương đang khóa an toàn! Hãy mở khóa rương trước khi hủy vật phẩm.");
      return true;
    }
    if (achievements.handle(ws, id, b)) return true;
    if (inventory.handle(ws, id, b)) return true;
    if (auto.handle(ws, id, b)) return true;
    if (id === 370) {
      sheet(ws);
      return true;
    }
    if (id === 371 || id === 372) {
      if (b.length !== 16) throw Error("points length");
      let pts = Array.from({ length: 4 }, (_, i) => b.readInt32BE(i * 4)),
        total = pts.reduce((a, b) => a + b, 0);
      let valid =
        pts.every((n, i) => n >= 0 && (id === 371 || n <= r.points[i])) &&
        (id === 372 || total <= r.free);
      if (valid) {
        r.points = r.points.map((n, i) => n + (id === 371 ? pts[i] : -pts[i]));
        r.free += id === 371 ? -total : total;
        save();
        sheet(ws);
        self(ws);
      }
      send(ws, 381, (w) =>
        w
          .u8(id === 371 ? 1 : 2)
          .u8(valid ? 0 : 1)
          .str(valid ? "Đã cập nhật tiềm năng" : "Điểm tiềm năng không hợp lệ"),
      );
      return true;
    }
    if (id === 1200) {
      if (b.length !== 1) throw Error("head length");
      if ((b[0] >= 10 && b[0] <= 39) || (b[0] >= 110 && b[0] <= 119) || (b[0] >= 130 && b[0] <= 139)) {
        r.head = b[0];
        save();
        send(ws, 1211, (w) => w.u8(r.head));
        info(ws);
      }
      return true;
    }
    if (id === 201) {
      if (b.length !== 5) throw Error("slot length");
      let skill = b.readInt32BE(),
        slot = b[4];
      if (r.known[skill] && slot <= 10) {
        for (const k of Object.values(r.known))
          if (slot && k.slot === slot) k.slot = 0;
        r.known[skill].slot = slot;
        save();
        state(ws);
      }
      return true;
    }
    if (id === 1201) {
      if (b.length !== 5) throw Error("upgrade length");
      let skill = b.readInt32BE(),
        k = r.known[skill];
      if (k && k.level < r.level && r.copper >= 100 * k.level) {
        r.copper -= 100 * k.level;
        k.level++;
        save();
        state(ws);
        self(ws);
      } else
        notice(ws, "Cần tăng cấp nhân vật hoặc đủ tiền đồng để nâng võ công.");
      return true;
    }
    if (id === 200 || id === 6) {
      if (!ws.ready) return true;
      // C6 Attack: main.js sends u32 target (4 B); the fallback attack in chunk-RULH24N7.js sends
      // u32 target + u16 0 (6 B). Both carry the target first; the trailing u16 is ignored.
      if (id === 200 ? b.length !== 8 : b.length !== 4 && b.length !== 6) throw Error("cast length");
      let skill = id === 200 ? b.readInt32BE() : 50000,
        target = b.readUInt32BE(id === 200 ? 4 : 0),
        k = r.known[skill],
        d = dummies.get(where(ws))?.get(target) || (target === 0 ? [...(dummies.get(where(ws))?.values() || [])].filter(actor => actor.hp > 0).sort((a,b) => Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y))[0] : pvp.victim(ws,target)),
        def = byId.get(skill);
      if(d&&!d.player)ws.mountTarget=d.id;
      if(skill===90001 && learned(r,def)) {
        const stance=r.training?.dichCanKinhStance;
        const duration=runtime.rule(90001).parameters.duration_by_training_stance_ms[stance];
        if(!duration){notice(ws,"Chưa có dữ liệu thức Dịch Cân Kinh để xác minh thời gian miễn nhiễm.");return true;}
        if(Date.now()<r.combat.castUntil||Date.now()<(r.combat.cooldowns[skill]||0)||mana(ws)<10)return true;
        effects.remove(ws.entity,52003);runtime.emit(r,ws.entity,90001,{duration});r.combat.mp-=10;r.combat.cooldowns[skill]=Date.now()+timing.cooldown(r,def);r.combat.castUntil=Date.now()+timing.actionDelay(r);state(ws);save();return true;
      }
      if ([6004].includes(skill) && learned(r,def)){notice(ws,"Kỹ năng cần dữ liệu phối ngẫu đã xác minh.");return true;}
      if (support[skill]) {
        supportCast(ws, skill, target);
        return true;
      }
      if (
        !learned(r, def) ||
        !attackSkill(def) ||
        !d ||
        (d.id !== target && !(def.mode===0 && target===0)) ||
        d.hp <= 0 || d.respawning ||
        (ws.entity?.visible && !ws.entity.visible.has(d.entity))
      ) {
        notice(ws, "Chọn quái còn sống để tấn công.");
        return true;
      }
      if(d.player){const why=pvp.reason(ws,d.player);if(why){pvp.refuse(ws,d.player,why);return true;}}
      if (Math.max(Math.abs(r.x - d.x), Math.abs(r.y - d.y)) > def.range + 1) {
        notice(ws, "Mục tiêu ở quá xa.");
        return true;
      }
      const victims=selectTargets(r,d,def,[...(dummies.get(where(ws))?.values()||[]),...pvp.candidates(ws)]);
      if(!victims.length){notice(ws,"Không có mục tiêu trong phạm vi chiêu.");return true}
      const now = Date.now();
      if (
        now < (ws.role.combat.castUntil || 0) ||
        now < (ws.role.combat.cooldowns?.[skill] || 0)
      )
        return true;
      const cost = skill === 50000 ? 0 : (chuongMp(skill, r.known?.[skill]?.level) ?? 10);
      if (mana(ws) < cost) {
        notice(ws, "Không đủ nội lực.");
        return true;
      }
      ws.role.combat.mp -= cost;
      ws.role.combat.cooldowns ||= {};
      const cooldown = timing.cooldown(r,def);
      ws.role.combat.cooldowns[skill] = now + cooldown;
      ws.role.combat.castUntil = now + timing.actionDelay(r);
      ws.role.combat.inCombatUntil=now+10000;
      if (!ws.isBot) {
        send(ws, 212, (w) => w.i32(ws.role.combat.mp).i32(stats(r).mp));
        info(ws);
        send(ws, 213, (w) => w.u8(1).i32(skill).u32(cooldown).u32(cooldown));
      }
      const viewers=new Set();
      if (!ws.isBot) viewers.add(ws);
      for(const victim of victims)for(const peer of world.observers(victim.entity))if(!peer.isBot)viewers.add(peer);
      for(const peer of viewers)send(peer,214,w=>{w.u32(r.id).i32(skill).u8(victims.length);for(const victim of victims)w.u32(victim.id).u16(200)});
      // Giáng Long tổ hợp: the skills in its open slots ride a cast of the learned chưởng.
      const mix=gl18.mix(r,skill),drains=skill===52001||mix.includes(52001);
      const procDef=mix.includes(53010)?{...def,party:r.party,showOrder:2}:def;
      for(const d of victims){
      const utility = runtime.direct(r,d.entity,skill);
      if(utility && ![53019,53021,53023,53025].includes(skill))continue;
      const sectHit = sectBalance.evaluateHit({
        caster: r,
        target: d,
        skill: def,
        skillLevel: skillLevel(r, skill),
        hasPoison: !!(d.entity && effects.has(d.entity, 53012)),
        advanceCombo: d === victims[0],
      });
      let damage = Math.floor((stats(r).atk + skillLevel(r,skill) * 10)*sectHit.multiplier*runtime.beforeHit(r,d.entity,def)*runtime.mix(r,d.entity,mix));
      if(sectHit.applyPoison && d.entity && d.hp > 0) runtime.poison(r, d.entity);
      if(sectHit.weaponProc?.healPct > 0){
        const maxHp = stats(r).hp;
        r.combat.hp = Math.min(maxHp, currentHp(r) + Math.max(1, Math.floor(maxHp * sectHit.weaponProc.healPct)));
        self(ws);
      }
      if(d.player){const removed=pvp.hit(ws,d.player,damage,skill);
        if(drains){r.combat.hp=Math.min(stats(r).hp,currentHp(r)+drainAmount(r,d.player.role,removed));self(ws);}
        if(currentHp(d.player.role)>0&&removed){if(runtime.onHit(r,d.entity,def))pvp.hit(ws,d.player,damage,skill);
          const proc=acupoint({caster:r,target:d.entity,skill:procDef,definitions:byId});
          if(proc&&currentHp(d.player.role)>0){effects.apply(d.entity,proc);broadcast(d,216,w=>w.u32(d.id).i32(53010));}}
        continue;}
      damage = combo.damage(ws,d,damage);
      let hitFlags = 0;
      if (d.waveTrial && waveTrial?.inTrial(ws)) {
        const affHit = waveTrial.modifyPlayerHit(ws, d, damage);
        damage = affHit.damage;
        if (affHit.crit) hitFlags |= HIT.CRIT;
      }
      monsterAI.engage(d,ws);
      const removedHp = Math.min(d.hp, damage);
      d.hp = Math.max(0, d.hp - damage);
      if (drains) {
        r.combat.hp = Math.min(
          stats(r).hp,
          currentHp(r) + drainAmount(r, d.entity.peer?.role, removedHp),
        );
        self(ws);
      }
      broadcast(d, 109, (w) => writeAttack(w, { attacker: r.id, target: d.id, skill, dmg: removedHp, flags: hitFlags, hp: d.hp }));
      broadcast(d, 110, (w) => w.u32(d.id).i32(d.hp).i32(d.maxHp));
      if (d.waveTrial && waveTrial?.inTrial(ws)) {
        const affAfter = waveTrial.afterPlayerHit(ws, d, removedHp, d === victims[0]);
        if (affAfter.healed > 0) self(ws);
        for (const ch of affAfter.chainHits || []) {
          broadcast(ch.actor, 109, (w) => writeAttack(w, { attacker: r.id, target: ch.actor.id, skill, dmg: ch.damage, flags: HIT.CRIT, hp: ch.actor.hp }));
          broadcast(ch.actor, 110, (w) => w.u32(ch.actor.id).i32(ch.actor.hp).i32(ch.actor.maxHp));
          if (ch.dead) killed(ch.actor, r.id);
        }
      }
      if (d.hp > 0 && sectHit.weaponProc?.burst && sectHit.weaponProc.swordQiShare > 0) {
        const qiDmg = Math.min(d.hp, Math.max(1, Math.floor(damage * sectHit.weaponProc.swordQiShare)));
        d.hp -= qiDmg;
        broadcast(d, 109, (w) => writeAttack(w, { attacker: r.id, target: d.id, skill, dmg: qiDmg, hp: d.hp }));
        broadcast(d, 110, (w) => w.u32(d.id).i32(d.hp).i32(d.maxHp));
      }
      if (d.hp > 0) {
        const double=runtime.onHit(r,d.entity,def);
        if(double){const extra=Math.min(d.hp,damage);d.hp-=extra;broadcast(d,109,w=>writeAttack(w,{attacker:r.id,target:d.id,skill,dmg:extra,hp:d.hp}));broadcast(d,110,w=>w.u32(d.id).i32(d.hp).i32(d.maxHp));}
        const proc = acupoint({
          caster: r,
          target: d.entity,
          skill: procDef,
          definitions: byId,
        });
        if (proc && d.hp>0) {
          effects.apply(d.entity, proc);
          broadcast(d, 216, (w) => w.u32(d.id).i32(53010));
        }
        if (d.domainBoss && d.hp > 0) domainBosses?.onBossDamaged(ws, d);
      }
      if (d.hp === 0) killed(d,r.id);
      }
      anqiProc(ws,d);
      if (!ws.isBot) save();
      return true;
    }
    return false;
  }
  // S1190 feature list; see docs/FEATURE-UNLOCKS.md.
  const unlocks = createUnlocks({send});
  function tick(ws) {
    economy.tick(ws);
    if(ws.ready&&ws.role){jump.regen(ws);tasks.tickRefresh(ws);mounts.tick(ws);mentor.tick(ws);wedding.tick(ws);arena.tick(ws);huashan.tick(ws);pvp.tick(ws);duel.tick();waveTrial.tick(ws);}
    instances.tick(ws);
    vanBao.tick(ws);                              // Vạn Bảo Các giám-bảo round reveal (newer build)
    if (!ws.role || !ws.ready) return;
    drops.tick();
    const actors=dummies.get(where(ws));
    if(actors)monsterAI.tick(where(ws),actors);
    social.tick(ws);
    combo.tick(ws);
    welfare.tick(ws);                             // quà online: accrue online time, auto-grant tiers
    achievements.tick(ws);                        // Thành tựu: accrue online time, detect new completions
    questSpawns.tick(ws);                          // spawn/clean quest monsters absent from the scene
    const langba=jumpAppearanceModule.flags(ws.role);
    if(ws.lastJumpAppearance!==langba)syncJumpAppearance(ws);
    const buffs = ws.role.combat?.buffs;
    if (!buffs) return;
    let expired = false;
    for (const [id, buff] of Object.entries(buffs))
      if (buff.until <= Date.now()) {
        delete buffs[id];
        expired = true;
      }
    if (expired) {
      sheet(ws);
      self(ws);
      save();
    }
  }
  // Lightweight scene-deduplicated tick ONLY for watched scenes where a real player is present.
  function tickBotScenes(watchedScenes = null) {
    duel.tick();
    drops.tick();
    const seen = new Set();
    for (const ws of clients) {
      if (!ws.isBot || !ws.ready || !ws.role) continue;
      if (watchedScenes && !watchedScenes.has(ws.role.scene)) continue;
      jump.settle(ws);
      const pl = where(ws);
      if (seen.has(pl)) continue;
      seen.add(pl);
      const actors = dummies.get(pl);
      if (actors) monsterAI.tick(pl, actors);
    }
  }
  return {
    death,
    combo,
    meditation,
    social,
    pvp,
    duel,
    guild,
    init,
    invalidateRoleCache,
    stats,
    sheet,
    self,
    catalog,
    state,
    dummy,
    handle,
    auto,
    tick,
    tickBotScenes,
    effects,
    inventory,
    mounts,
    tasks,
    meridian,
    weapon, dugu, dck, gl18, dantian, jingjie, lianti, curios, wardrobe: wardrobeModule, tuteng, prestige, mentor, wedding, arena, huashan, solo,
    amulet, feast, luckycard,
    economy,
    instances, activity, flying,
    doiPhai, honHoan, lucLong, thienPhu, yuanpan, vanBao,
    resources,
    power,
    runtime, movementSpeed, jump,
    drops,
    unlocks,
    equipUpgrade,
    equipSets,
    bagpass,
    emitBreakthroughVfx,
    biguan, voice,
    welfare,
    vngEvents,
    flashshop,
    twitchgift,
    tuinhuy,
    cisha,
    tetEvents,
    jianghuTreasure,
    treasureHunt,
    terrainEncounter,
    legendaryForge,
    alchemyFurnace,
    domainBosses,
    tenmau,
    worldEvents,
    hasActiveEventMob: (sceneId, x, y, radius = 26) => {
      const map = dummies.get(sceneId);
      if (!map) return false;
      for (const d of map.values()) {
        if ((d.worldEvent || d.bountyWarlord) && d.hp > 0 && !d.respawning && Math.max(Math.abs(d.x - x), Math.abs(d.y - y)) <= radius) {
          return true;
        }
      }
      return false;
    },
    systemEvents,
    achievements,
    questSpawns,
    reincarnation,
    ascension,
    bounty,
    waveTrial,
    recycleJunkGear,
  };
};
