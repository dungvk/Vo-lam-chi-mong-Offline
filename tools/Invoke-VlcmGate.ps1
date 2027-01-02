param(
  [switch]$Quick
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$RuntimeDir = Join-Path $RepoRoot 'mongchiton-runtime'

Write-Host "[VLCM-GATE] Repo: $RepoRoot"

# 1. Dọn tệp rác runtime nếu trình duyệt vô tình kích hoạt CDN miss cache vào client/
$DirtyClientFiles = git -C $RepoRoot status --porcelain -- 'mongchiton-runtime/client' 'mongchiton-runtime/client-readable'
if ($DirtyClientFiles) {
  Write-Host "[VLCM-GATE] FAIL: Phát hiện thay đổi trái phép trong client/ hoặc client-readable/:" -ForegroundColor Red
  Write-Host $DirtyClientFiles
  Write-Host "GATE_STATUS=FAIL"
  exit 1
}

Push-Location $RuntimeDir
try {
  # 2. Kiểm định toàn bộ bản vá serve-time trong client-patches.cjs khớp đúng 1 lần trên mọi chunk
  $PatchAudit = @'
const fs = require('node:fs');
const path = require('node:path');
const { PATCHES, createPatcher } = require('./server/src/client-patches.cjs');
const warnings = [];
const patcher = createPatcher({ warn: (m) => warnings.push(m) });
const files = [...new Set(PATCHES.map((p) => p.file))];
for (const rel of files) {
  const isJs = rel.endsWith('.js');
  const full = path.join(isJs ? 'client-readable' : 'client/cdn-mct.tepaylink.vn/h5', rel);
  if (!fs.existsSync(full)) throw new Error('Missing target file for patch: ' + full);
  const src = fs.readFileSync(full, 'utf8');
  const res = patcher.apply(rel, src, isJs ? 'readable' : undefined);
  const expected = PATCHES.filter((p) => p.file === rel && (!p.variant || p.variant === (isJs ? 'readable' : 'original'))).length;
  if (res.applied.length !== expected) {
    throw new Error(`Patch mismatch on ${rel}: applied ${res.applied.length}/${expected}`);
  }
}
if (warnings.length > 0) throw new Error(warnings.join('\n'));
console.log(`[VLCM-GATE] Verified ${PATCHES.length} serve-time patches across ${files.length} files (0 warnings).`);
'@
  $PatchAudit | node -
  if ($LASTEXITCODE -ne 0) {
    Write-Host "GATE_STATUS=FAIL"
    exit 1
  }

  # 3. Chạy bộ kiểm thử bất biến client + các phase đồ họa, môn phái, đại bản đồ & hiệu năng
  $TestFiles = @(
    'server/tests/readable-client.test.cjs',
    'server/tests/phase6-graphics-lianti-curios.test.cjs',
    'server/tests/phase7-gems-synth-bagpass-flowers-webgl.test.cjs',
    'server/tests/phase8-new-sects-bachda-minhgiao.test.cjs',
    'server/tests/phase9-sect-event-graphics-maps.test.cjs',
    'server/tests/phase10-high-level-maps-graphics-exp.test.cjs',
    'server/tests/phase11-mega-maps-zoom-worldmap.test.cjs',
    'server/tests/phase12-tamgioi-vutru-honghoang-bugfixes.test.cjs',
    'server/tests/phase13-cas-hdr-graphics-and-portal-fixes.test.cjs',
    'server/tests/phase14-admin-event-preview-festival.test.cjs',
    'server/tests/phase15-day-night-cycle.test.cjs',
    'server/tests/phase16-extra-scenes-collision-audit.test.cjs',
    'server/tests/phase17-continent-events-banner-tp.test.cjs',
    'server/tests/phase18-epic-boss-breakthrough-fx.test.cjs',
    'server/tests/phase19-cdn-misses-eid1-fallback.test.cjs',
    'server/tests/phase20-sect-balance-and-drops.test.cjs',
    'server/tests/phase21-jade-gold-portals-ui.test.cjs',
    'server/tests/phase22-modern-ui-6sects-audit.test.cjs',
    'server/tests/phase23-admin-hourly-schedule-continent.test.cjs',
    'server/tests/phase24-minimap-radar-aura-compass.test.cjs',
    'server/tests/phase25-divine-weapons-6sects.test.cjs',
    'server/tests/phase26-jianghu-treasure-event.test.cjs',
    'server/tests/phase27-kiemmo-longmach-realms.test.cjs',
    'server/tests/phase28-heroic-honghoang-instances.test.cjs',
    'server/tests/phase29-jade-gold-admin-ui.test.cjs',
    'server/tests/phase30-item-s240-icon-zero404-audit.test.cjs',
    'server/tests/phase31-sacred-weapons-awakening-arrows.test.cjs',
    'server/tests/phase32-treasure-map-compass-excavation.test.cjs',
    'server/tests/phase33-terrain-encounters-kiembia-linhtuyen.test.cjs',
    'server/tests/phase34-cuutrung-tower-20-affixes.test.cjs',
    'server/tests/phase35-landscape-color-filter-webgl2.test.cjs',
    'server/tests/phase37-legendary-weapon-forge-ascend.test.cjs',
    'server/tests/phase38-alchemy-furnace-combat-elixirs.test.cjs',
    'server/tests/phase39-domain-bosses-enrage-sealed-chests.test.cjs',
    'server/tests/phase40-bounty-5star-warlord-chivalry.test.cjs',
    'server/tests/phase41-immortal-mist-stardust-treasure-rays.test.cjs'
  )
  if (-not $Quick) {
    $TestFiles += @(
      'server/tests/phase4-admin-persistence.test.cjs'
    )
  }

  & node --test --test-concurrency=6 @TestFiles
  if ($LASTEXITCODE -ne 0) {
    Write-Host "GATE_STATUS=FAIL"
    exit 1
  }

  # 4. Chạy tách biệt các bài đo benchmark độ trễ thực (wall-clock < 3ms / < 15ms) không bị nhiễu CPU bởi 6 worker song song
  $PerfFiles = @(
    'server/tests/phase36-clone-320-memory-admin-perf.test.cjs'
  )
  if (-not $Quick) {
    $PerfFiles += @(
      'server/tests/phase3-clones-events-perf.test.cjs'
    )
  }
  & node --test --test-concurrency=1 @PerfFiles
  if ($LASTEXITCODE -ne 0) {
    Write-Host "GATE_STATUS=FAIL"
    exit 1
  }
} finally {
  Pop-Location
}

Write-Host "GATE_STATUS=PASS" -ForegroundColor Green
exit 0
