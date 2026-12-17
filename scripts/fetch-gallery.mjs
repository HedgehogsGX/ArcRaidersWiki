#!/usr/bin/env node
// Builds the Gallery: official ARC Raiders artwork, viewable and downloadable at
// full size, including 4K and 8K images.
//
//   node scripts/fetch-gallery.mjs        rebuild curated and automatic entries
//   node scripts/sync-gallery.mjs         check official feeds for new artwork
//
// There are two ways to serve originals:
//
// - Manually selected images in arcraiders.com news posts. Their originals stay on
//   assets.arcraiders.com/media/, and the site serves them through /news-full/
//   (worker.js) for viewing and download, as it does for news images.
// - All new automatic entries and other manually selected art are copied
//   into content/gallery-full/ as full-size JPEG.
//   Each entry pairs a direct image URL (from) with its public page (source).
//
// The list below is picked by hand. content/gallery-sync.json stores subsequent
// selections from the same categories: key art, characters, places, machines and
// still lifes, leaving out infographics, charts, UI screenshots, store and promo
// cards with large text, and repeats (the earliest post of an image is kept).
// To add a post's new art, add an entry with the image's file name from the post.
//
// Writes content/gallery.js and a WebP preview of each picture in
// content/gallery-img/. Pictures already in content/gallery.js keep their size
// and preview, so a re-run only downloads new entries; files nothing lists any
// more are removed.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SYNC = path.join(ROOT, 'content/gallery-sync.json');
const OUT = path.join(ROOT, 'content/gallery.js');
const IMG_DIR = path.join(ROOT, 'content/gallery-img');
const FULL_DIR = path.join(ROOT, 'content/gallery-full');
const MEDIA = 'https://assets.arcraiders.com/media/';
const NEWS = 'https://arcraiders.com/news/';
const KIT = 'https://www.embark-studios.com/press';
const HOME = 'https://arcraiders.com';
const NEXON = 'https://arcraiders.nexon.com/ja-JP/';
const XBOX_LAUNCH = 'https://news.xbox.com/en-us/2025/10/30/arc-raiders-preview/';
const XBOX_TURBINE = 'https://news.xbox.com/en-us/2026/05/01/arc-raiders-arc-turbine-guide/';
const drive = (id) => `https://drive.usercontent.google.com/download?id=${id}&export=download`;
const PREVIEW = 720; // preview width in px

const nexon = (category, file, tag, en, zh) => ({
  from: `https://sht-vod.dn.nexoncdn.co.kr/shpd-comm/Media/AR/${file}`,
  source: `${NEXON}media?category=${category}`,
  tag, en, zh,
});
const release = (id, date, file, tag, en, zh) => ({
  from: `https://prcdn.freetls.fastly.net/release_image/14847/${id}/${file}`,
  source: `https://prtimes.jp/main/html/rd/p/${String(id).padStart(9, '0')}.000014847.html`,
  date, tag, en, zh,
});
const steam = (id, date, file, tag, en, zh) => ({
  from: `https://clan.akamai.steamstatic.com/images/41624047/${file}`,
  source: `https://store.steampowered.com/news/app/1808500/view/${id}`,
  date, tag, en, zh,
});

// tag: key (key art), raiders, traders, places, arc, objects.
// Pictures without a post (media kits, home pages) come first; the rest
// are sorted newest first by `date`, the date of the post they come from.
const ART = [
  // Embark media kit (Google Drive, linked as MEDIA KIT on embark-studios.com/press).
  { id: 'key-art', from: drive('1fZMvsvUVrcPDzrj0uaUL1__oPngqszKp'), source: KIT, tag: 'key', en: 'ARC Raiders key art', zh: 'ARC Raiders 主视觉' },
  { id: 'key-art-portrait', from: drive('1MTnJgSrEerdoyQfiZ7S6TdbNSEW3bmdU'), source: KIT, tag: 'key', en: 'ARC Raiders key art, portrait', zh: 'ARC Raiders 主视觉（竖版）' },
  // The Features section of arcraiders.com.
  { id: 'queen', from: 'https://assets.arcraiders.com/static/features/feature-3.jpg', source: HOME, tag: 'arc', en: 'Queen', zh: '女王' },
  { id: 'raider-in-the-woods', from: 'https://assets.arcraiders.com/static/features/feature-1.jpg', source: HOME, tag: 'raiders', en: 'Watching from the woods', zh: '林间守望' },
  { id: 'rust-belt', from: 'https://assets.arcraiders.com/static/features/feature-2.jpg', source: HOME, tag: 'places', en: 'The Rust Belt', zh: '锈带' },
  { id: 'raiders-underground', from: 'https://assets.arcraiders.com/static/features/feature-4.jpg', source: HOME, tag: 'raiders', en: 'Raiders underground', zh: '地下的奇袭者' },

  // Nexon key art and environments.
  nexon('keyart', '64_media_src.jpg', 'key', 'ARC Raiders squad key art', 'ARC Raiders 小队主视觉'),
  nexon('keyart', '69_media_src.jpg', 'key', 'Forest ambush, day to night', '林间伏击，昼夜交替'),
  nexon('keyart', '106_media_src.png', 'places', 'The ring at sunset', '落日下的圆环'),
  nexon('keyart', '99_media_src.png', 'places', 'The excavation site from above', '俯瞰开挖现场'),
  nexon('keyart', '80_media_src.jpg', 'places', 'Dusk on the ridge', '山脊暮色'),
  nexon('keyart', '74_media_src.png', 'places', 'Beneath the skylights', '天窗之下'),
  nexon('keyart', '82_media_src.jpg', 'places', 'The red lake', '红色湖泊'),
  nexon('keyart', '70_media_src.jpg', 'places', 'The flooded checkpoint', '被淹没的检查站'),
  nexon('keyart', '71_media_src.jpg', 'places', 'Power lines across the flats', '荒原上的输电线'),
  nexon('keyart', '125_media_src.png', 'places', 'Light through the gantries', '栈桥间的光'),
  nexon('keyart', '123_media_src.png', 'raiders', 'At the edge of the ice', '冰原边缘'),
  nexon('keyart', '126_media_src.png', 'places', 'A bunker in the snow', '雪中地堡'),
  nexon('keyart', '128_media_src.png', 'places', 'Under the red pipes', '红色管道下'),
  nexon('keyart', '127_media_src.png', 'places', 'Summit in a whiteout', '风雪中的山顶'),
  nexon('keyart', '124_media_src.png', 'places', 'The dark corridor', '幽暗走廊'),
  nexon('keyart', '107_media_src.png', 'places', 'Geodesic domes in the mist', '雾中的球形穹顶'),
  nexon('keyart', '105_media_src.png', 'raiders', 'Under falling stars', '流星雨下'),
  nexon('keyart', '104_media_src.png', 'places', 'Moon over the mast', '桅杆上的月光'),
  nexon('keyart', '103_media_src.png', 'places', 'Satellite dishes at sundown', '夕阳下的卫星天线'),
  nexon('keyart', '102_media_src.png', 'places', 'The tunnel exit', '隧道出口'),
  nexon('keyart', '101_media_src.png', 'places', 'The broken rings', '残破的圆环'),
  nexon('keyart', '100_media_src.png', 'places', 'The sunken hall', '下沉大厅'),
  nexon('keyart', '98_media_src.png', 'places', 'Watchtower in the hills', '山间瞭望塔'),
  nexon('keyart', '75_media_src.png', 'places', 'Flooded loading bay', '积水的装卸区'),
  nexon('keyart', '73_media_src.png', 'places', 'The grand lobby', '中央大厅'),
  nexon('keyart', '72_media_src.png', 'places', 'Suspended cargo', '悬空的货物'),
  nexon('keyart', '76_media_src.jpg', 'places', 'Sunlight on the concourse', '阳光洒满大厅'),
  nexon('keyart', '77_media_src.jpg', 'places', 'Hilltop outpost', '山顶哨所'),
  nexon('keyart', '78_media_src.jpg', 'places', 'The hillside bunker', '山坡上的地堡'),
  nexon('keyart', '79_media_src.jpg', 'places', 'Above the spillway', '溢洪道上方'),
  nexon('keyart', '81_media_src.jpg', 'places', 'Wrecks among the trees', '林中废车'),
  nexon('keyart', '83_media_src.jpg', 'places', 'The white laboratory', '白色实验室'),
  nexon('keyart', '84_media_src.jpg', 'places', 'Light through the blinds', '透过百叶窗的光'),
  nexon('keyart', '85_media_src.jpg', 'places', 'The suit room', '防护服存放室'),
  nexon('keyart', '87_media_src.jpg', 'places', 'The abandoned control room', '荒废的控制室'),
  nexon('keyart', '88_media_src.jpg', 'places', 'Swallowed by sand', '黄沙掩城'),
  nexon('keyart', '89_media_src.jpg', 'places', 'Beyond the concrete pillars', '混凝土立柱外'),
  nexon('keyart', '68_media_src.jpg', 'places', 'The green corridor', '绿色走廊'),
  nexon('keyart', '66_media_src.jpg', 'places', 'Abandoned offices', '废弃办公室'),

  // Nexon wallpapers.
  nexon('wallpaper', '131_media_src.png', 'places', 'Through the orange haze', '橙雾中的树影'),
  nexon('wallpaper', '57_media_src.png', 'raiders', 'A wall of fire', '烈焰之墙'),
  nexon('wallpaper', '55_media_src.png', 'raiders', 'Caught between Raiders and ARC', '腹背受敌'),
  nexon('wallpaper', '54_media_src.png', 'raiders', 'Taking aim at a Leaper', '瞄准跳跃者'),
  nexon('wallpaper', '53_media_src.png', 'raiders', 'Fighting at dusk', '黄昏交火'),
  nexon('wallpaper', '52_media_src.png', 'raiders', 'Behind the goggles', '护目镜后'),
  nexon('wallpaper', '50_media_src.png', 'raiders', 'Three Raiders on the move', '同行的三名奇袭者'),
  nexon('wallpaper', '49_media_src.png', 'raiders', 'Ready to deploy', '整装待发'),
  nexon('wallpaper', '45_media_src.png', 'arc', 'Four legs at sunset', '夕阳下的四足机体'),
  nexon('wallpaper', '46_media_src.png', 'arc', 'A glowing sphere in the dark', '暗处的发光球体'),
  nexon('wallpaper', '47_media_src.png', 'places', 'Lightning over the road', '公路上空的闪电'),
  nexon('wallpaper', '48_media_src.png', 'arc', 'Wasps overhead', '头顶的黄蜂'),

  // Scenes from the Japanese site.
  { from: 'https://sht-vod.dn.nexoncdn.co.kr/arcraiders/app-assets/img_main_feature_3_bg.D8PG3V86.jpg', source: NEXON + 'main', tag: 'places', en: 'The wooded trail', zh: '林间小径' },
  { from: 'https://sht-vod.dn.nexoncdn.co.kr/arcraiders/app-assets/img_main_feature_4_bg.CEuDdGpY.jpg', source: NEXON + 'main', tag: 'raiders', en: 'In the workshop', zh: '工坊里的奇袭者' },
  { from: 'https://sht-vod.dn.nexoncdn.co.kr/arcraiders/app-assets/img_main_world_3_bg.BX1u2rYy.jpg', source: NEXON + 'main', tag: 'places', en: 'Between the towers', zh: '双塔之间' },
  { from: 'https://sht-vod.dn.nexoncdn.co.kr/arcraiders/static-assets/images/main/img_main_news_bg.jpg', source: NEXON + 'main', tag: 'places', en: 'Snow over the valley', zh: '白雪覆盖的山谷' },

  // Embark media kit, Tech Test 2.
  { from: drive('11ulF8FUHMjifod1duM1ejfTplbe30zn3'), source: KIT, tag: 'raiders', en: 'Through the doorway', zh: '门后的身影' },
  { from: drive('1wqdeQH1ZWk2OJywlghatTPiPjHoYLx33'), source: KIT, tag: 'raiders', en: 'Firefight in the sand', zh: '沙地交火' },
  { from: drive('1zCf43JDd6t_YknSyfjmKyVdB-baRNAZf'), source: KIT, tag: 'raiders', en: 'Outrunning the blast', zh: '冲出爆炸的火光' },
  { from: drive('1QktaLpmIUEbCzWsSYHI6X63XZ_cQmeSi'), source: KIT, tag: 'arc', en: 'The courtyard from above', zh: '俯瞰庭院' },

  // Nexon press releases.
  release(543, '2026-10-08', '14847-543-06d357e71a8222ad89842c57d8e3e905-1920x1080.jpg', 'places', 'The broken span at Pendola Pass', '彭多拉山口的断桥'),
  release(469, '2026-04-28', '14847-469-8ef5620e21ec4ad59c1cd4d566ed84b6-3840x2160.jpg', 'places', 'Riven Tides, the drained pool', '裂潮镇的干涸泳池'),
  release(469, '2026-04-28', '14847-469-5a72fca8258587fd8cc566e5e4677485-3840x2160.jpg', 'places', 'Cargo cranes in the mist', '薄雾中的货运起重机'),
  release(469, '2026-04-28', '14847-469-d3eb3671f8216108c319163fbcf8267f-3840x2160.jpg', 'places', 'Patrol over the sea wall', '海堤上空的巡逻队'),
  release(445, '2026-02-24', '14847-445-20efd647f629ae6d238efeffa59cf4e8-1920x1080.jpg', 'places', 'A hurricane at the gate', '飓风中的关口'),
  release(445, '2026-02-24', '14847-445-5ed516b1c40c5cc391775df7a76f9b8f-1920x1080.jpg', 'places', 'Wreckage in the mountain pass', '山口的残骸'),
  release(436, '2026-01-27', '14847-436-46a9986e76cb3258bb98243a1136aebd-1920x1080.jpg', 'raiders', 'Showdown in the dust', '风沙中的对峙'),
  release(436, '2026-01-27', '14847-436-505ccd5e55cb67a7fc5a6f90688f8c79-3840x2160.jpg', 'places', 'A flock in the sandstorm', '沙尘暴中的鸟群'),
  release(431, '2025-12-16', '14847-431-99f953018677ae2dad13e49848f28dfd-3900x2194.jpg', 'places', 'Snow over the palms', '棕榈树上的积雪'),
  release(431, '2025-12-16', '14847-431-977b3415c623a69fe35573dd811834b9-3900x2194.jpg', 'places', 'The snowbound metro', '雪中的地铁站'),
  release(431, '2025-12-16', '14847-431-2947a96402a1b65bae6f097aa4957b06-3900x2194.jpg', 'places', 'The red rotunda', '雪中的红色圆楼'),
  release(424, '2025-11-13', '14847-424-c340709d9ec37d3c103dd6861382d86f-3840x2160.jpg', 'places', 'Stella Montis engine hall', '星辰山引擎大厅'),

  // Xbox Wire, PlayStation Blog and Embark’s Steam announcements.
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2026/05/ArcRaiders_ScreenShot_16x9_TurbineGameplay_01-c77774a0976e95f70026.jpg', source: XBOX_TURBINE, date: '2026-05-01', tag: 'arc', en: 'Turbine strike at sea', zh: '海面上的涡轮袭击' },
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2026/05/ArcRaiders_ScreenShot_16x9_TurbineGameplay_03-293f52a5bd7b887668ea.jpg', source: XBOX_TURBINE, date: '2026-05-01', tag: 'arc', en: 'Facing the Turbine', zh: '直面涡轮' },
  steam('531003754000941828', '2026-04-28', '5cf5ef3ac34ec0791ced3b80c2280b8a63b509ed.jpg', 'arc', 'Turbines over the harbor', '港口上空的涡轮'),
  steam('531003754000941828', '2026-04-28', '6261d9eefd96e20fab7221687b0c15b6ee70fe40.jpg', 'places', 'Riven Tides coastline', '裂潮镇海岸线'),
  { from: 'https://blog.playstation.com/tachyon/2026/04/6d5dbde5237680f87e86735d71b918afc7bbeff6.png', source: 'https://blog.playstation.com/2026/04/27/arc-raiders-upgraded-ps5-pro-pssr-upscaling-available-april-28/', date: '2026-04-27', tag: 'places', en: 'Sunrise over the Rust Belt', zh: '锈带日出' },
  steam('491585297311597426', '2025-12-16', '63e6a8af6e13d6c81ed21283f7f8c97b2b959b53.jpg', 'places', 'Snow on the power lines', '风雪中的输电线'),
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2025/10/ARC-Raiders_16-9_05-6937a5053bc2cd2b6d16.jpg', source: XBOX_LAUNCH, date: '2025-10-30', tag: 'arc', en: 'Patrol among the wrecks', zh: '残骸间的巡逻队' },
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2025/10/ARC-Raiders_16-9_06-603c0f8c4d2332f0de66.jpg', source: XBOX_LAUNCH, date: '2025-10-30', tag: 'places', en: 'The leaning tower', zh: '倾斜的高塔' },
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2025/10/ARC-Raiders_16-9_07-6e952e5106b285eecf60.jpg', source: XBOX_LAUNCH, date: '2025-10-30', tag: 'arc', en: 'Caught in the red beam', zh: '被红光锁定' },
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2025/10/ARC-Raiders_16-9_09-2693f8b51e598bb90016.jpg', source: XBOX_LAUNCH, date: '2025-10-30', tag: 'places', en: 'At the foot of the wreck', zh: '巨型残骸之下' },
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2025/10/ARC-Raiders_16-9_14-472c5b76fa38ed1f2a48.jpg', source: XBOX_LAUNCH, date: '2025-10-30', tag: 'raiders', en: 'Into the amber light', zh: '走向金色光芒' },
  { from: 'https://xboxwire.thesourcemediaassets.com/sites/2/2025/10/ARC-Raiders_16-9_15-63caf70213c119c5984c.jpg', source: XBOX_LAUNCH, date: '2025-10-30', tag: 'places', en: 'Above the underground market', zh: '俯瞰地下集市' },
  steam('6692998230497683651', '2024-08-20', '88fae76c17d283d8b8c39ce37f0e4a454a86d9f7.png', 'places', 'A clearing in the mist', '薄雾渐散'),
  steam('6990193952045556101', '2023-05-16', 'ce9aa9737a07e06e88f4dbf60f8ab42f9ef4f234.jpg', 'raiders', 'Scouting at sunset', '日落时分的侦察'),
  steam('3099036942813234683', '2021-12-10', '3779aec03c75fdfc458f9f85800d1c99244920bc.jpg', 'arc', 'Searchlights in the night', '夜色中的探照灯'),

  // ARC Raiders news.
  { media: '8d8a3d75-2e0d-ArcRaiders_ScreenShot_16x9-Snowblind.jpg', post: 'live-update-2-9-0', date: '2026-12-08', tag: 'places', en: 'Snowblind', zh: '雪盲' },
  { media: '24cc1136-7c46-ARCRaiders_FlickeringFlamesRewardPass_Screenshot_00.png', post: 'live-update-2-9-0', date: '2026-12-08', tag: 'key', en: 'Flickering Flames reward pass', zh: '摇曳火光奖励通行证' },
  { media: '13d788ae-c9ec-ArcRaiders_ScreenShot_16x9.jpg', post: 'pve-returns-as-map-condition', date: '2026-11-30', tag: 'raiders', en: 'Under fire in Buried City', zh: '掩埋废城遇袭' },
  { media: '9fd23080-d878-ArcRaiders_ScreenShot_Ceasefire_16x9.jpg', post: 'pve-returns-as-map-condition', date: '2026-11-30', tag: 'raiders', en: 'Ceasefire', zh: '停火' },
  { media: '2805571e-402c-ArcRaiders_ScreenShot_16x9_Contradasl.jpg', post: 'who-are-the-contradas-of-toledo', date: '2026-10-29', tag: 'places', en: 'A message from Toledo', zh: '托雷多的留言' },
  { media: 'fd0f24d7-7d19-ArcRaiders_SoMe_ScreenShot_16x9-Soul\'sOffering_03 (1).jpg', post: 'live-update-2-3-0', date: '2026-10-27', tag: 'objects', en: 'Soul’s Offering, the mask', zh: '灵魂祭品：面具' },
  { media: 'e856d960-0278-ArcRaiders_SoMe_ScreenShot_16x9-Soul\'sOffering_02 (1).jpg', post: 'live-update-2-3-0', date: '2026-10-27', tag: 'objects', en: 'Soul’s Offering, candlelight', zh: '灵魂祭品：烛光' },
  { media: '37a5d474-7dfd-ArcRaiders_SoMe_ScreenShot_16x9-Soul\'sOffering_01 (1).jpg', post: 'live-update-2-3-0', date: '2026-10-27', tag: 'objects', en: 'Soul’s Offering, the helmet', zh: '灵魂祭品：头盔' },
  { media: 'c32ec8ed-08fa-ArcRaiders_ScreenShot_FrozenTrailConceptArt_16x9_07_500kb.jpg', post: 'frozen-trail-2-0-update', date: '2026-10-08', tag: 'places', en: 'Frozen Trail concept art, the passage', zh: '霜痕小径概念图：通道' },
  { media: 'f15dc203-2369-ArcRaiders_ScreenShot_FrozenTrailConceptArt_16x9_10_500kb.jpg', post: 'frozen-trail-2-0-update', date: '2026-10-08', tag: 'places', en: 'Frozen Trail concept art, supply drop', zh: '霜痕小径概念图：物资空投' },
  { media: '5eb8a501-8511-ArcRaiders_ScreenShot_WeaponStencils_16x9.jpg', post: 'frozen-trail-2-0-update', date: '2026-10-08', tag: 'objects', en: 'Weapon stencils', zh: '武器贴花' },
  { media: '6b60ee9e-b912-ArcRaiders_ScreenShot_16x9_HighGainAntenna.jpg', post: 'patch-notes-1-22-0', date: '2026-03-31', tag: 'objects', en: 'High-gain antenna', zh: '高增益天线' },
  { media: '8c78c576-d103-ArcRaiders_ScreenShot_16x9_Flashpoint-Assessor.jpg', post: 'flashpoint-content-update', date: '2026-03-30', tag: 'arc', en: 'The ARC Assessor', zh: 'ARC评估者' },
  { media: 'e206f517-9bd2-ArcRaiders-ShroudedSky_WeatherMonitoringProject_2.jpg', post: 'shrouded-sky-patch-notes-1-17-0', date: '2026-02-24', tag: 'objects', en: 'Weather station, solar panel', zh: '气象站的太阳能板' },
  { media: '20937ded-245f-ArcRaiders-ShroudedSky_Debris.jpg', post: 'surviving-the-hurricane-map-condition', date: '2026-02-19', tag: 'places', en: 'Debris in the hurricane', zh: '飓风中的残骸' },
  { media: '5603669a-d9c4-ArcRaiders_ScreenShot_Master_16_9_SharedWatch-500kb.jpg', post: 'patch-notes-1-15-0', date: '2026-02-10', tag: 'raiders', en: 'Shared Watch', zh: '并肩守望' },
  { media: '34d9aa74-392b-ARCRaiders_Blog_Expedition2_16x9.jpg', post: 'second-expedition-rewards-and-requirements', date: '2026-02-05', tag: 'objects', en: 'Preparing the expedition caravan', zh: '整备远征车队' },
  { media: 'aca3d5ee-9414-ArcRaiders_Screenshot_Winter-Tips_2_16-9.jpg', post: 'winter-condition-dev-top-tips', date: '2025-12-20', tag: 'places', en: 'Snow over the watchtower', zh: '雪中的瞭望塔' },
  { media: '1c9561f3-252e-ArcRaiders_Screenshot_Spaceport-500kb.jpg', post: 'cold-snap-patch-notes', date: '2025-12-16', tag: 'places', en: 'Spaceport in a blizzard', zh: '暴风雪中的太空港' },
  { media: '6dd3b5bb-76bd-ARCRaiders_ECPNewsBlog-Celeste.png', post: 'creator-program', date: '2025-10-10', tag: 'traders', en: 'Celeste at the workbench', zh: '工作台前的塞莱斯特' },

  { media: '0f0364ca-a160-ArcRaiders_ScreenShot_16x9_TrialsS06_02_4K.jpg', post: 'trials-season-6', date: '2026-10-12', tag: 'raiders', en: 'Trials Season 6 outfit', zh: '试炼第 6 赛季外观' },
  { media: '229ce844-bff1-ArcRaiders_ScreenShot_16x9_Frigate.jpg', post: 'frozen-trail-is-live', date: '2026-10-08', tag: 'arc', en: 'ARC Frigate', zh: 'ARC护卫者' },
  { media: 'e594110f-7551-ArcRaiders_ScreenShot_Outpost_16x9_02.jpg', post: 'frozen-trail-is-live', date: '2026-10-08', tag: 'places', en: 'Outpost', zh: '哨站' },
  { media: '5a84000e-1b26-ArcRaiders_ScreenShot_FrozenTrailConceptArt_16x9_08.jpg', post: 'frozen-trail-2-0-update', date: '2026-10-08', tag: 'places', en: 'Frozen Trail concept art', zh: '霜痕小径概念图' },
  { media: '0e53db8b-2ff0-ArcRaiders_ScreenShot_Bully_16x9.jpg', post: 'frozen-trail-2-0-update', date: '2026-10-08', tag: 'arc', en: 'Bully', zh: '恶霸' },
  { media: 'f66d8559-3832-ArcRaiders_ScreenShot_16x9_Celeste-02.png', post: 'celeste-capture-upgrade', date: '2026-10-05', tag: 'traders', en: 'Celeste', zh: '塞莱斯特' },
  { media: 'd727c20f-27c3-ArcRaiders_ScreenShot_16x9_Celeste-01.png', post: 'celeste-capture-upgrade', date: '2026-10-05', tag: 'traders', en: 'Celeste in profile', zh: '塞莱斯特侧影' },
  { media: 'c0d3f2f8-6b9e-ArcRaiders_ScreenShot_16x9_Narrative_01.jpg', post: 'live-update-1-45-0', date: '2026-09-08', tag: 'places', en: 'Forging the way north', zh: '向北开路' },
  { media: '2cf42228-8c79-ArcRaiders_ScreenShot_Master_16_9_Duckies.jpg', post: 'live-update-1-45-0', date: '2026-09-08', tag: 'objects', en: 'Community rubber ducks', zh: '社区设计的橡皮鸭子' },
  { media: 'a4b678dd-0879-ArcRaiders_ScreenShot_16x9_Project.jpg', post: 'live-update-1-45-0', date: '2026-09-08', tag: 'objects', en: 'Balloon charm', zh: '热气球挂饰' },
  { media: '2fa346cc-2883-ArcRaiders_ScreenShot_GlitchedARC_16x9.jpg', post: 'live-update-1-42-0', date: '2026-08-18', tag: 'arc', en: 'Glitched ARC', zh: '故障ARC' },
  { media: 'ArcRaiders_ScreenShot_16x9_04.jpg', post: 'frozen-trail-is-coming-october-8th', date: '2026-08-12', tag: 'places', en: 'The next frontier', zh: '下一片边疆' },
  { media: '5d36182d-f462-ArcRaiders_ScreenShot_16x9_03.jpg', post: 'frozen-trail-is-coming-october-8th', date: '2026-08-12', tag: 'places', en: 'Snowbound peaks', zh: '雪封群峰' },
  { media: 'fbe7917e-5c32-ArcRaiders_ScreenShot_16x9_PhantomTargets (1).jpg', post: 'store-update-1-40-0', date: '2026-08-04', tag: 'objects', en: 'Phantom Targets', zh: '幻影目标' },
  { media: '6d8514d2-53d6-ArcRaiders_ScreenShot_TickHunterDLC_16x9 (1).jpg', post: 'store-update-1-40-0', date: '2026-08-04', tag: 'raiders', en: 'Tick Hunter', zh: '跳蚤猎手' },
  { media: 'e9049617-77a6-ArcRaiders_ScreenShot_Master_16_9_FinalsCrossPromo.jpg', post: 'live-update-1-36-0', date: '2026-07-07', tag: 'raiders', en: 'THE FINALS crossover outfit', zh: 'THE FINALS 联动外观' },
  { media: 'c19d9b6a-7cd2-ArcRaiders_ScreenShot_16x9_TrialsSeason05.jpg', post: 'trials-season-5', date: '2026-07-02', tag: 'raiders', en: 'Trials Season 5 outfit', zh: '试炼第 5 赛季外观' },
  { media: '4cd990bd-e6d9-ArcRaiders_ScreenShot_16x9_ForgottenRelics.jpg', post: 'live-update-1-33-0', date: '2026-06-16', tag: 'raiders', en: 'Forgotten Relics', zh: '被遗忘的遗物' },
  { media: 'f826b2c3-34e7-ArcRaiders_ScreenShot_16x9_ForgottenRelics-03.jpg', post: 'live-update-1-33-0', date: '2026-06-16', tag: 'raiders', en: 'Relic hunter', zh: '遗物猎人' },
  { media: '5825a547-f5b7-ArcRaiders_ScreenShot_16x9_ConvergingPathsCabinet-1.jpg', post: 'live-update-1-33-0', date: '2026-06-16', tag: 'places', en: 'Converging Paths', zh: '交汇之路' },
  { media: 'd1786cb6-6456-ARCRaiders-1-33_Reaver_3840x2160.png', post: 'live-update-1-33-0', date: '2026-06-16', tag: 'raiders', en: 'Reaver Set', zh: 'Reaver 套装' },
  { media: 'be1e27b5-d1dc-ArcRaiders_ScreenShot_16x9_NewWeapon.png', post: 'patch-notes-1-29-0', date: '2026-05-19', tag: 'objects', en: 'Rascal', zh: '无赖' },
  { media: 'bf89a5db-6349-ArcRaiders_ScreenShot_16x9_NewTrader_01.png', post: 'patch-notes-1-29-0', date: '2026-05-19', tag: 'places', en: 'Nomadic Envoys', zh: '游牧使团' },
  { media: '465000cc-424c-ARCRaiders-Screenshot_RivenTides_Map_01.jpg', post: 'riven-tides-patch-notes-1-26-0', date: '2026-04-28', tag: 'places', en: 'Hotel Panorama Azzurro', zh: '蔚蓝全景酒店' },
  { media: '89862074-738d-ArcRaiders_ScreenShot_16x9_Turbine_01.jpg', post: 'riven-tides-patch-notes-1-26-0', date: '2026-04-28', tag: 'arc', en: 'ARC Turbine', zh: 'ARC涡轮' },
  { media: '9c9e480e-83fc-ArcRaiders_ScreenShot_16x9_Beachcombing-01.jpg', post: 'riven-tides-patch-notes-1-26-0', date: '2026-04-28', tag: 'places', en: 'Beachcombing', zh: '海滩拾荒点' },
  { media: '21e89ebf-cf0b-ARCRaiders-Screenshot_RivenTides_AvianAlarm.jpg', post: 'riven-tides-patch-notes-1-26-0', date: '2026-04-28', tag: 'objects', en: 'Birdcage', zh: '鸟笼' },
  { media: '46211ade-16c0-ArcRaiders_ScreenShot_16x9_RivenTidesBoats.jpg', post: 'riven-tides-patch-notes-1-26-0', date: '2026-04-28', tag: 'objects', en: 'Model ships', zh: '船模' },
  { media: 'a6877b83-0252-ARCRaiders_Screenshot_RivenTides_NewCosmetics_3840x2160.jpg', post: 'riven-tides-patch-notes-1-26-0', date: '2026-04-28', tag: 'raiders', en: 'Riven Tides outfits', zh: '裂潮镇外观' },
  { media: '009b24ef-58bd-ArcRaiders_ScreenShot_16x9_TrialsS04.jpg', post: 'quick-guide-to-trials-season-4', date: '2026-04-26', tag: 'raiders', en: 'Trials Season 4 outfit', zh: '试炼第 4 赛季外观' },
  { media: 'c4859ba2-68ee-ArcRaiders_ScreenShot_16x9_Flashpoint-Shredders.jpg', post: 'flashpoint-content-update', date: '2026-03-31', tag: 'arc', en: 'Shredder', zh: '粉碎者' },
  { media: 'cf8ed110-a409-ArcRaiders_ScreenShot_16x9_Flashpoint-Scrappy.jpg', post: 'flashpoint-content-update', date: '2026-03-31', tag: 'objects', en: 'Scrappy', zh: '废品仔' },
  { media: 'd307d61e-b825-ArcRaiders_ScreenShot_16x9_Flashpoint-NewCosmetics.jpg', post: 'flashpoint-content-update', date: '2026-03-31', tag: 'raiders', en: 'Brigade, Vanguard and Nascosto sets', zh: 'Brigade、Vanguard 与 Nascosto 套装' },
  { media: '300b4a2b-1ee3-ArcRaiders_ScreenShot_16x9_NewArc-2.jpg', post: 'firefly-comet-tips-and-tricks', date: '2026-02-26', tag: 'arc', en: 'Firefly', zh: '萤火虫' },
  { media: '4280c531-325f-ArcRaiders-ShroudedSky_Hurricane_Screenshot_1.jpg', post: 'shrouded-sky-content-update', date: '2026-02-24', tag: 'places', en: 'Hurricane', zh: '飓风' },
  { media: '9aaa9167-e77b-ArcRaiders-ShroudedSky_WeatherMonitoringProject_1.jpg', post: 'shrouded-sky-content-update', date: '2026-02-24', tag: 'objects', en: 'Weather monitoring', zh: '气象监测' },
  { media: 'ae959a67-cc23-ArcRaiders-ShroudedSky_Hurricane_Screenshot_2.jpg', post: 'shrouded-sky-patch-notes-1-17-0', date: '2026-02-24', tag: 'places', en: 'Into the storm', zh: '迎向风暴' },
  { media: '190a3769-c76b-ArcRaiders-ShroudedSky_WeatherMonitoringProject_3.jpg', post: 'shrouded-sky-patch-notes-1-17-0', date: '2026-02-24', tag: 'objects', en: 'Weathervane', zh: '风向标' },
  { media: '975bafc1-7381-ArcRaiders-ShroudedSky_Visibility.jpg', post: 'surviving-the-hurricane-map-condition', date: '2026-02-20', tag: 'places', en: 'Low visibility', zh: '低能见度' },
  { media: '54efe281-aee2-ArcRaiders_ScreenShot_BuriedCity_1920x1080_1.jpg', post: 'patch-notes-1-13-0', date: '2026-01-27', tag: 'places', en: 'Buried City', zh: '掩埋废城' },
  { media: 'c3bf1c5c-81ac-ArcRaiders_ScreenShot_Headwinds_16x9_02.jpg', post: 'headwinds-content-update', date: '2026-01-27', tag: 'places', en: 'Bird City', zh: '鸟城' },
  { media: '99ed4677-3792-ArcRaiders_Screenshot_Winter-Tips-1_16-9.jpg', post: 'winter-condition-dev-top-tips', date: '2025-12-21', tag: 'places', en: 'Snowfall', zh: '落雪' },
  { media: '2e315ca0-fc31-ArcRaiders_Screenshot_Winter-Tips-Fireworks_16-9.jpg', post: 'winter-condition-dev-top-tips', date: '2025-12-21', tag: 'places', en: 'Fireworks in the snow', zh: '雪中烟花' },
  { media: '83bbb0c4-f9e4-ArcRaiders_FlickeringFlames_16x9.jpg', post: 'cold-snap-patch-notes', date: '2025-12-16', tag: 'places', en: 'Flickering Flames', zh: '摇曳火光' },
  { media: 'f9bc269b-8c7c-ArcRaiders_ColdSnap_16x9.jpg', post: 'whats-coming-in-the-december-update', date: '2025-12-15', tag: 'places', en: 'Cold Snap', zh: '寒潮' },
  { media: '1ea19ba1-e0f9-ARCRaiders_CaravanScreenshot.png', post: 'the-expedition-project-is-departing-soon', date: '2025-12-06', tag: 'objects', en: 'Expedition caravan', zh: '远征车队' },
  { media: '3fd48179-17ba-ArcRaiders_PatchNotes-Ducks_16-9.png', post: 'duck-update-patch-notes-1-3-0', date: '2025-11-20', tag: 'raiders', en: 'Duck collector', zh: '鸭子收藏家' },
  { media: '0e6a2e98-8a98-ArcRaiders_BlogImage_NorthLine-1_16x9.jpg', post: 'north-line-update', date: '2025-11-13', tag: 'places', en: 'Tunnels to the north', zh: '通往北方的隧道' },
  { media: 'bb86620d-e249-ArcRaiders_BlogImage_NorthLine-2_16x9.jpg', post: 'north-line-update', date: '2025-11-13', tag: 'places', en: 'Stella Montis', zh: '星辰山' },
  { media: 'ca7f1e5a-6a7d-ArcRaiders_MapConditions_ElectromagneticStorm_16-9.jpg', post: 'new-map-conditions', date: '2025-11-08', tag: 'places', en: 'Electromagnetic Storm', zh: '电磁风暴' },
  { media: 'bbf29359-06eb-ArcRaiders_MapConditions_HiddenBunker_16-9.jpg', post: 'new-map-conditions', date: '2025-11-08', tag: 'places', en: 'Hidden Bunker', zh: '隐藏地堡' },
  { media: '59bfe924-e89c-ArcRaiders_MapConditions_NightRaid_16-9.jpg', post: 'new-map-conditions', date: '2025-11-08', tag: 'places', en: 'Night Raid', zh: '夜间奇袭' },
  { media: '2d31d39f-055b-ArcRaiders_ServerSlam_DamBattlegrounds.jpg', post: 'server-slam-info', date: '2025-10-14', tag: 'places', en: 'Dam Battlegrounds', zh: '大坝战场' },
  { media: '1efce18e-0783-ArcRaiders_ServerSlam_DamBattlegrounds2.jpg', post: 'server-slam-info', date: '2025-10-14', tag: 'places', en: 'Dam Battlegrounds, clear skies', zh: '晴空下的大坝战场' },
  { media: '70c10a5d-0d0c-ArcRaiders_ServerSlam_Scavenging.jpg', post: 'server-slam-info', date: '2025-10-14', tag: 'raiders', en: 'Scavenging', zh: '搜刮物资' },
  { media: '2ebf6fae-89fe-ArcRaiders_ServerSlam_Arc.jpg', post: 'server-slam-info', date: '2025-10-14', tag: 'arc', en: 'The ARC machines', zh: 'ARC 机器' },
  { media: '523cbda2-5a92-Arc Raiders_Blog-NightRaids_16-9.png', post: 'everything-you-need-to-know', date: '2025-10-13', tag: 'places', en: 'Moonlit raid', zh: '月下奇袭' },
  { media: '8a5bbb11-e3c9-Arc Raiders_Blog-Speranza_16-9.png', post: 'everything-you-need-to-know', date: '2025-10-13', tag: 'places', en: 'Speranza', zh: '斯佩兰扎' },
  { media: '14a3a132-603e-Arc Raiders_Blog-Weapons_16-9.png', post: 'everything-you-need-to-know', date: '2025-10-13', tag: 'objects', en: 'Weapons', zh: '武器' },
  { media: '0cbb6222-5656-Arc Raiders_Blog-CowboyScrappy_16-9.png', post: 'everything-you-need-to-know', date: '2025-10-13', tag: 'objects', en: 'Cowboy Scrappy', zh: '牛仔废品仔' },
  { media: '9dbd6ce1-3057-ArcRaiders_Trader_Celeste.png', post: 'meet-the-traders-blog', date: '2025-09-18', tag: 'traders', en: 'Celeste’s workshop', zh: '塞莱斯特的工坊' },
  { media: '8178d01e-043a-ArcRaiders_Trader_Shani.png', post: 'meet-the-traders-blog', date: '2025-09-18', tag: 'traders', en: 'Shani', zh: '萨尼' },
  { media: 'f95659d2-95f9-ArcRaiders_Trader_TianWen.png', post: 'meet-the-traders-blog', date: '2025-09-18', tag: 'traders', en: 'Tian Wen', zh: '天玟' },
  { media: '12dc951c-ed5c-ArcRaiders_Trader_Apollo.png', post: 'meet-the-traders-blog', date: '2025-09-18', tag: 'traders', en: 'Apollo', zh: '阿波罗' },
  { media: '18ec2c91-3167-ArcRaiders_Trader_Lance.png', post: 'meet-the-traders-blog', date: '2025-09-18', tag: 'traders', en: 'Lance', zh: '兰斯' },
];

// ---- helpers -------------------------------------------------------------------------

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const curatedUrls = ART.map((a) => a.media ? MEDIA + encodeURIComponent(a.media) : a.from);

export async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60000), headers: { 'user-agent': 'ArcRaidersWiki gallery (+https://github.com/HedgehogsGX/ArcRaidersWiki)' } });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const type = res.headers.get('content-type') || '';
      if (!/^image\/|octet-stream/.test(type)) throw new Error(`not an image (${type}) ${url}`);
      const chunks = [];
      let size = 0;
      for await (const chunk of res.body) {
        size += chunk.length;
        if (size > 64 * 1024 * 1024) throw new Error('Image exceeds 64 MiB');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    } catch (err) {
      if (i >= tries) throw err;
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

export function previous() {
  if (!fs.existsSync(OUT)) return new Map();
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(OUT, 'utf8'), context);
  return new Map((context.window.ARC_GALLERY || []).map((p) => [p.id, p]));
}

// ---- main ------------------------------------------------------------------------------

export async function buildGallery(automatic, originals = new Map()) {
  const { default: sharp } = await import('sharp');
  fs.mkdirSync(IMG_DIR, { recursive: true });
  fs.mkdirSync(FULL_DIR, { recursive: true });
  const before = previous();

  // Ids: the given one, else the English title; repeats get -2, -3.
  const used = new Map();
  const entries = [...ART, ...automatic].map((a) => {
    const base = a.id || slug(a.en);
    const n = (used.get(base) || 0) + 1;
    if (n > 1 && a.id) throw new Error('Duplicate gallery id: ' + base);
    used.set(base, n);
    return { ...a, id: n > 1 ? `${base}-${n}` : base };
  });

  if (originals.size) {
    const ids = new Set(entries.map((a) => a.id));
    for (const id of before.keys()) {
      if (!ids.has(id)) throw new Error('Automatic sync would remove a picture: ' + id);
    }
  }
  const pictures = [];
  let fetched = 0;
  for (const a of entries) {
    const thumb = `content/gallery-img/${a.id}.webp`;
    const full = a.media ? MEDIA + encodeURIComponent(a.media) : `content/gallery-full/${a.id}.jpg`;
    const old = before.get(a.id);
    let { w, h, bytes } = old && old.full === full ? old : {};
    const have = w && fs.existsSync(path.join(ROOT, thumb)) && (a.media || fs.existsSync(path.join(ROOT, full)));
    if (!have) {
      const input = originals.get(a.id) ?? await get(a.media ? full : a.from);
      if (a.sha256 && createHash('sha256').update(input).digest('hex') !== a.sha256)
        throw new Error('Original no longer matches the reviewed image: ' + a.id);
      let file = input;
      if (!a.media) {
        // Keep JPEGs as they are and convert PNGs without changing resolution.
        const meta = await sharp(input).metadata();
        if (meta.format !== 'jpeg' || meta.orientation > 1 || input.length > 24 * 1024 * 1024)
          file = await sharp(input).rotate().flatten({ background: '#130918' }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
        if (file.length > 24 * 1024 * 1024) throw new Error('Image too large for deployment: ' + a.id);
        fs.writeFileSync(path.join(ROOT, full), file);
      }
      const meta = await sharp(file).metadata();
      w = meta.width;
      h = meta.height;
      bytes = file.length;
      await sharp(file).resize({ width: PREVIEW, withoutEnlargement: true }).webp({ quality: 74 }).toFile(path.join(ROOT, thumb));
      fetched += 1;
      console.log(`  ${a.id}: ${w}×${h}, ${(bytes / 1048576).toFixed(1)} MB`);
    }
    pictures.push({
      id: a.id,
      title: { en: a.en, zh: a.zh },
      tag: a.tag,
      date: a.date || null,
      source: a.post ? NEWS + a.post : a.source,
      w,
      h,
      bytes,
      thumb,
      full,
    });
  }

  // New finds first, preserving the original order of the curated collection.
  const latest = new Set(automatic.map((a) => a.id));
  const order = new Map(pictures.map((p, i) => [p.id, i]));
  pictures.sort((a, b) => {
    if (latest.has(a.id) || latest.has(b.id))
      return Number(latest.has(b.id)) - Number(latest.has(a.id)) || order.get(a.id) - order.get(b.id);
    return Boolean(a.date) - Boolean(b.date) || (b.date || '').localeCompare(a.date || '') || order.get(a.id) - order.get(b.id);
  });

  // Only remove obsolete files owned by a previous build. An unattended
  // gallery update must never prune unrelated files or existing selections.
  const keep = new Set(pictures.flatMap((p) => [p.thumb, p.full]).map((p) => path.join(ROOT, p)));
  let removed = 0;
  if (!originals.size) {
    for (const old of before.values()) for (const name of [old.thumb, old.full]) {
      if (/^content\/gallery-(?:img|full)\/[\w-]+\.(?:webp|jpg)$/.test(name) && !keep.has(path.join(ROOT, name))) {
        fs.rmSync(path.join(ROOT, name), { force: true });
        removed += 1;
      }
    }
  }

  fs.writeFileSync(
    OUT,
    `// Generated by scripts/fetch-gallery.mjs from official ARC Raiders artwork. Do not edit.\nwindow.ARC_GALLERY = ${JSON.stringify(pictures, null, 1)};\n`
  );
  const fourK = pictures.filter((p) => p.w >= 3840 || p.h >= 3840).length;
  console.log(`Gallery: ${pictures.length} pictures (${fourK} at 4K or higher), ${fetched} downloaded${removed ? `, ${removed} old files removed` : ''}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildGallery(JSON.parse(fs.readFileSync(SYNC, 'utf8')).entries);
}
