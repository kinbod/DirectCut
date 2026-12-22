// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

/**
 * 28 empirically validated film, TV & commercial background-extra presets.
 * Derived from 4 rounds of local 16MP supersampling + lifelike skin + H3 video benchmarks.
 */

import type {
  ExtrasCategoryId,
  ExtrasCellId,
  ExtrasCellSlot,
  ExtrasDispatchMode,
  ExtrasGenrePreset,
  ExtrasImageModel
} from './extrasStudioTypes'

export const ALL_GRID_CELL_IDS: readonly ExtrasCellId[] = [
  'R1C1',
  'R1C2',
  'R1C3',
  'R1C4',
  'R1C5',
  'R1C6',
  'R2C1',
  'R2C2',
  'R2C3',
  'R2C4',
  'R2C5',
  'R2C6'
] as const

interface CompactExtraSeed {
  roleZh: string
  roleEn: string
  ageGender: string
  facialTrait: string
  wardrobe: string
  expression?: string
}

interface CompactPresetSpec {
  id: string
  category: ExtrasCategoryId
  nameZh: string
  nameEn: string
  taglineZh: string
  taglineEn: string
  recommendedLayout: 'grid_2x6' | 'acting_1x6_1x6'
  recommendedDispatch: ExtrasDispatchMode
  recommendedModel?: ExtrasImageModel
  sceneAnchor: string
  lightingSpec: string
  costumePalette: string
  pitfallsZh: string[]
  pitfallsEn: string[]
  seeds: CompactExtraSeed[]
}

const DEFAULT_TRAITS: readonly string[] = [
  'square jaw, slight under-eye lines, short practical hair',
  'round warm cheeks, natural eyebrows, faint laugh lines',
  'narrow oval face, thin-rim glasses, tidy side part',
  'broad shoulders, weathered tanned skin, strong brow ridge',
  'gentle mature features, subtle forehead creases, neat bun',
  'youthful slightly asymmetrical smile, light freckles, messy bangs',
  'high cheekbones, calm dark eyes, loose collarbones',
  'fuller build, friendly squint lines, relaxed double chin',
  'lean angular face, slight stubble, natural skin texture',
  'soft heart-shaped face, understated natural brows, stray ear strands',
  'silver-streaked temples, steady gaze, deep smile folds',
  'athletic sun-kissed complexion, crisp short cut, alert posture'
]

const ACTING_EXPRESSIONS: readonly string[] = [
  'surprised raised eyebrows and half-open mouth reacting mid-conversation',
  'suppressed wry smirk glancing sideways with amused crinkles around eyes',
  'furrowed brow tense skepticism leaning slightly forward',
  'warm genuine laugh with squinting eyes and natural cheek creases',
  'wide-eyed sudden realization pausing mid-breath',
  'tired exasperated sigh looking slightly off-camera'
]

function expandRoster(
  seeds: CompactExtraSeed[],
  layout: 'grid_2x6' | 'acting_1x6_1x6'
): ExtrasCellSlot[] {
  const out: ExtrasCellSlot[] = []
  for (let i = 0; i < 12; i++) {
    const row = (i < 6 ? 1 : 2) as 1 | 2
    const col = ((i % 6) + 1) as 1 | 2 | 3 | 4 | 5 | 6
    const cellId = ALL_GRID_CELL_IDS[i]
    if (layout === 'acting_1x6_1x6' && row === 2) {
      const base = seeds[col - 1] || seeds[0]
      out.push({
        cellId,
        row,
        col,
        roleZh: `${base.roleZh} · 表情特写`,
        roleEn: `${base.roleEn} · Expression Close-up`,
        ageGender: base.ageGender,
        facialTrait: base.facialTrait || DEFAULT_TRAITS[(col - 1) % DEFAULT_TRAITS.length],
        wardrobe: base.wardrobe,
        expression: base.expression || ACTING_EXPRESSIONS[(col - 1) % ACTING_EXPRESSIONS.length]
      })
    } else {
      const seed = seeds[i] || seeds[i % seeds.length]
      out.push({
        cellId,
        row,
        col,
        roleZh: seed.roleZh,
        roleEn: seed.roleEn,
        ageGender: seed.ageGender,
        facialTrait: seed.facialTrait || DEFAULT_TRAITS[i % DEFAULT_TRAITS.length],
        wardrobe: seed.wardrobe,
        expression: seed.expression
      })
    }
  }
  return out
}

const COMPACT_PRESETS: CompactPresetSpec[] = [
  // ==================== A. 剧集 8 大类 (drama) ====================
  {
    id: 'urban_family_drama',
    category: 'drama',
    nameZh: '都市生活 / 家庭伦理',
    nameEn: 'Urban Life & Family Drama',
    taglineZh: '职场通勤、菜场邻里、多代际普通人群像，烟火气拉满',
    taglineEn: 'Realistic commuters, neighbors, parents & seniors across everyday urban life',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'contemporary Chinese metropolitan daily life, realistic neighborhood and office commuters',
    lightingSpec: 'soft diffused natural daylight, clean neutral light-gray studio seamless backdrop',
    costumePalette: 'muted knitwear, cotton trench coats, practical shirts, canvas totes, worn sneakers',
    pitfallsZh: [
      '避免出现网红磨皮脸与同款大波浪，确保 20–70 岁年龄跨度清晰。',
      'T 恤与布袋严禁印人物卡通人脸，防止视频模型锁脸漂移。'
    ],
    pitfallsEn: [
      'Avoid glossy influencer symmetry; preserve realistic 20-70 age range and distinct bone structure.',
      'Keep T-shirts and totes free of printed cartoon faces to prevent identity drift in video generation.'
    ],
    seeds: [
      { roleZh: '社区物业阿姨', roleEn: 'Property Clerk', ageGender: '48yo East Asian woman', facialTrait: '', wardrobe: 'navy knit cardigan over striped cotton tee, cloth lanyard, comfortable flats' },
      { roleZh: '疲惫程序员', roleEn: 'Tired Engineer', ageGender: '31yo East Asian man', facialTrait: '', wardrobe: 'wrinkled olive utility jacket over plain gray hoodie, black backpack strap, jeans' },
      { roleZh: '接娃外婆', roleEn: 'Grandmother', ageGender: '66yo East Asian woman', facialTrait: '', wardrobe: 'warm beige quilted vest over floral-free linen blouse, woven market bag' },
      { roleZh: '快递骑手', roleEn: 'Delivery Courier', ageGender: '27yo East Asian man', facialTrait: '', wardrobe: 'weather-worn charcoal windbreaker, cargo pants, practical running shoes' },
      { roleZh: '外企白领', roleEn: 'Office Manager', ageGender: '36yo East Asian woman', facialTrait: '', wardrobe: 'tailored oatmeal blazer, simple cream blouse, structured leather commuter tote' },
      { roleZh: '退休老教师', roleEn: 'Retired Teacher', ageGender: '69yo East Asian man', facialTrait: '', wardrobe: 'sand cotton Mandarin-collar jacket, dark pleated trousers, wireframe glasses' },
      { roleZh: '新手奶爸', roleEn: 'Young Father', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'faded denim overshirt over white crew tee, khaki chinos, crossbody diaper pouch' },
      { roleZh: '烘焙店女孩', roleEn: 'Bakery Staff', ageGender: '23yo East Asian woman', facialTrait: '', wardrobe: 'khaki canvas apron over oatmeal long-sleeve tee, corduroy pants' },
      { roleZh: '房产中介', roleEn: 'Realtor', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'slightly loose navy suit jacket, light blue shirt without tie, scuffed leather shoes' },
      { roleZh: '小学班主任', roleEn: 'School Teacher', ageGender: '42yo East Asian woman', facialTrait: '', wardrobe: 'soft sage knit dress, thin wool shawl, holding plain folder' },
      { roleZh: '修车行师傅', roleEn: 'Auto Mechanic', ageGender: '45yo East Asian man', facialTrait: '', wardrobe: 'dark slate cotton work shirt rolled to elbows, durable work pants' },
      { roleZh: '实习大学生', roleEn: 'College Intern', ageGender: '22yo East Asian woman', facialTrait: '', wardrobe: 'oversized striped button-down shirt, straight dark jeans, canvas sneakers' }
    ]
  },
  {
    id: 'historical_court_drama',
    category: 'drama',
    nameZh: '古装历史 / 朝堂权谋',
    nameEn: 'Historical & Court Intrigue',
    taglineZh: '唐宋明清朝臣、侍卫、宫女、掌柜、布衣商贩严谨形制',
    taglineEn: 'Period court officials, guards, attendants, merchants & commoners in authentic fabrics',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'authentic Chinese historical period drama casting, natural linen silk and brocade weaves',
    lightingSpec: 'soft cinema key light revealing handwoven textile textures on neutral light-gray seamless background',
    costumePalette: 'earthy indigo, cinnabar rust, raw hemp beige, muted celadon, dark bronze trim',
    pitfallsZh: [
      '同制式官服/宫女服极易在 Ref2VA 中串脸串色，多人朝堂同框优先走 V4 两步法首帧。',
      '避免出现现代拉链、塑料亮片或违和韩式/影楼发饰。'
    ],
    pitfallsEn: [
      'Uniform court robes easily cross-bleed in Ref2VA; prefer V4 two-step keyframe synthesis for crowd shots.',
      'Avoid modern zippers, plastic sequins, or anachronistic studio hairpieces.'
    ],
    seeds: [
      { roleZh: '老成户部主事', roleEn: 'Senior Official', ageGender: '56yo East Asian man', facialTrait: '', wardrobe: 'deep slate-blue Ming-style round-collar robe, black gauze cap, horn belt' },
      { roleZh: '沉稳大宫女', roleEn: 'Senior Maid', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'muted celadon cross-collar ruqun with simple silver hairpin, modest silk sash' },
      { roleZh: '带刀禁军校尉', roleEn: 'Palace Guard', ageGender: '34yo East Asian man', facialTrait: '', wardrobe: 'matte dark leather lamellar vest over indigo tunic, iron bracers, cloth boots' },
      { roleZh: '茶楼掌柜', roleEn: 'Teahouse Keeper', ageGender: '51yo East Asian man', facialTrait: '', wardrobe: 'warm brown homespun cotton robe, dark vest, cloth cap, abacus tucked at waist' },
      { roleZh: '药铺女大夫', roleEn: 'Herbalist', ageGender: '39yo East Asian woman', facialTrait: '', wardrobe: 'oatmeal hemp jacket over dark pleated skirt, cloth medicine satchel' },
      { roleZh: '翰林年轻庶吉士', roleEn: 'Young Scholar', ageGender: '24yo East Asian man', facialTrait: '', wardrobe: 'pale gray scholar gown with dark trim, neat topknot, jade pendant' },
      { roleZh: '市井布衣货郎', roleEn: 'Street Peddler', ageGender: '43yo East Asian man', facialTrait: '', wardrobe: 'patched indigo coarse-cloth short jacket, wrapped leg bindings, straw sandals' },
      { roleZh: '富商夫人', roleEn: 'Merchant Wife', ageGender: '46yo East Asian woman', facialTrait: '', wardrobe: 'muted plum silk jacket with subtle woven cloud motif, dark pleated skirt' },
      { roleZh: '老内侍总管', roleEn: 'Palace Steward', ageGender: '61yo East Asian man', facialTrait: '', wardrobe: 'charcoal silk narrow-sleeve court robe, folded cloth hat, calm bowed posture' },
      { roleZh: '绣坊绣娘', roleEn: 'Embroiderer', ageGender: '21yo East Asian woman', facialTrait: '', wardrobe: 'soft apricot cotton jacket, indigo skirt, practical twin-braid hairdo' },
      { roleZh: '镖局趟子手', roleEn: 'Escort Runner', ageGender: '30yo East Asian man', facialTrait: '', wardrobe: 'rust-brown tight-cuff martial tunic, wide cloth waist sash, weathered boots' },
      { roleZh: '农妇菜农', roleEn: 'Village Woman', ageGender: '54yo East Asian woman', facialTrait: '', wardrobe: 'faded blue homespun blouse, kerchief tied neatly, coarse linen apron' }
    ]
  },
  {
    id: 'wuxia_xianxia_drama',
    category: 'drama',
    nameZh: '武侠 / 仙侠江湖',
    nameEn: 'Wuxia & Xianxia Martial World',
    taglineZh: '各门派弟子、游医、客栈小二、江湖散修与长老',
    taglineEn: 'Jianghu martial artists, sect elders, innkeepers, wandering healers & disciples',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'grounded wuxia and xianxia cinema casting, weathered linen silk layers and practical leather straps',
    lightingSpec: 'clear directional studio daylight highlighting layered drapery on neutral light-gray backdrop',
    costumePalette: 'ink charcoal, misty bamboo green, weathered ivory, faded crimson, warm bronze',
    pitfallsZh: [
      '角色卡严禁手持长剑/长枪等复杂兵器防手部畸变，兵器由独立道具卡另行注入。',
      '压制廉价荧光仙气光效，突出亚麻/素纱真实布料垂坠感。'
    ],
    pitfallsEn: [
      'Never draw complex swords or polearms in extra hands to avoid finger distortion; inject weapons via prop cards.',
      'Avoid cheap neon glow; emphasize grounded linen, matte leather, and natural drapery.'
    ],
    seeds: [
      { roleZh: '客栈跑堂小二', roleEn: 'Inn Waiter', ageGender: '22yo East Asian man', facialTrait: '', wardrobe: 'raw hemp tunic, white shoulder towel, wrapped waist sash, cloth shoes' },
      { roleZh: '剑派外门女弟子', roleEn: 'Sect Disciple', ageGender: '24yo East Asian woman', facialTrait: '', wardrobe: 'mist-white layered martial robe with slate-blue cuffs, high practical ponytail' },
      { roleZh: '独行刀客', roleEn: 'Wandering Bladesman', ageGender: '38yo East Asian man', facialTrait: '', wardrobe: 'weathered charcoal coarse-linen cloak, leather wrist guards, dusty boots' },
      { roleZh: '丹堂长老', roleEn: 'Alchemy Elder', ageGender: '63yo East Asian man', facialTrait: '', wardrobe: 'pale sage Taoist-inspired layered robe, silver beard, wooden hairpin' },
      { roleZh: '苗疆采药女', roleEn: 'Herbal Gatherer', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'deep indigo embroidered short tunic, woven bamboo herb basket strap' },
      { roleZh: '说书盲眼先生', roleEn: 'Storyteller', ageGender: '58yo East Asian man', facialTrait: '', wardrobe: 'faded warm gray scholar coat, dark cloth eye-wrap or squinting calm eyes' },
      { roleZh: '铁匠铺师父', roleEn: 'Village Blacksmith', ageGender: '47yo East Asian man', facialTrait: '', wardrobe: 'sleeveless thick brown leather apron over coarse linen shirt, soot-dusted forearms' },
      { roleZh: '商会女掌柜', roleEn: 'Guild Mistress', ageGender: '35yo East Asian woman', facialTrait: '', wardrobe: 'deep burgundy textured silk coat, subtle bronze belt buckle, sharp confident gaze' },
      { roleZh: '驿站信使', roleEn: 'Post Courier', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'ochre tight-sleeved riding coat, leather scroll tube across back' },
      { roleZh: '古寺扫地僧', roleEn: 'Temple Monk', ageGender: '52yo East Asian man', facialTrait: '', wardrobe: 'washed ash-gray cotton monastic robe, wooden prayer beads, cloth sandals' },
      { roleZh: '戏班武生', roleEn: 'Opera Acrobat', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'dark teal fitted rehearsal jacket, crisp cloth sash, flexible martial shoes' },
      { roleZh: '茶寮阿婆', roleEn: 'Roadside Tea Granny', ageGender: '68yo East Asian woman', facialTrait: '', wardrobe: 'muted brown quilted jacket, folded headscarf, weathered hands' }
    ]
  },
  {
    id: 'fantasy_mythology_drama',
    category: 'drama',
    nameZh: '玄幻 / 东方神话',
    nameEn: 'Eastern Fantasy & Mythology',
    taglineZh: '天庭文武仙官、山海异人、部族巫祝、市集凡人',
    taglineEn: 'Celestial clerks, shrine attendants, tribal artisans & mythic market folk',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'high-craft Eastern mythology and fantasy cinema casting, tactile hammered bronze woven silk and natural wool',
    lightingSpec: 'soft editorial studio key light on neutral light-gray seamless backdrop, grounded realism',
    costumePalette: 'antique gold, weathered turquoise, ivory linen, obsidian slate, earthy ochre',
    pitfallsZh: [
      '严禁给群演长翅膀、多臂或漂浮法环，否则进入视频模型极易触发畸形肢体穿帮。',
      '神话金属饰件保持哑光氧化青铜质感，避免高反光塑料金色。'
    ],
    pitfallsEn: [
      'Avoid wings, extra limbs, or floating halos on extras—these trigger anatomical glitches in video diffusion.',
      'Keep metallic ornaments matte oxidized bronze rather than plastic specular gold.'
    ],
    seeds: [
      { roleZh: '司礼星官', roleEn: 'Celestial Clerk', ageGender: '44yo East Asian man', facialTrait: '', wardrobe: 'deep indigo ceremonial robe with subtle antique-bronze cloud trim, jade tablet strap' },
      { roleZh: '古祭司学徒', roleEn: 'Shrine Apprentice', ageGender: '23yo East Asian woman', facialTrait: '', wardrobe: 'ivory woven linen shawl over muted teal wrap skirt, matte copper hair clasp' },
      { roleZh: '锻灵匠师', roleEn: 'Rune Artisan', ageGender: '49yo East Asian man', facialTrait: '', wardrobe: 'heavy rawhide vest over ochre tunic, carved bone pendant, calloused hands' },
      { roleZh: '雪原部族猎手', roleEn: 'Highland Scout', ageGender: '32yo East Asian man', facialTrait: '', wardrobe: 'faux-shearling trimmed wool coat, woven geometric sash, rugged leather boots' },
      { roleZh: '百草仙姑', roleEn: 'Spirit Botanist', ageGender: '55yo East Asian woman', facialTrait: '', wardrobe: 'moss-green layered silk coat, braided silver-streaked hair, woven pouch' },
      { roleZh: '城门守碑卫', roleEn: 'Gate Sentinel', ageGender: '36yo East Asian man', facialTrait: '', wardrobe: 'dark stone-gray scale vest over crimson-brown under-tunic, matte bronze shoulder plates' },
      { roleZh: '云市商贩', roleEn: 'Sky-Market Vendor', ageGender: '41yo East Asian man', facialTrait: '', wardrobe: 'layered saffron and charcoal nomad coat, striped woven scarf, leather belt' },
      { roleZh: '乐坊琵琶女', roleEn: 'Court Musician', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'muted terracotta silk blouse, flowing dark teal skirt, subtle pearl ear studs' },
      { roleZh: '观天老祭酒', roleEn: 'Elder Astronomer', ageGender: '70yo East Asian man', facialTrait: '', wardrobe: 'charcoal wool robe with faded silver star embroidery, weathered serene expression' },
      { roleZh: '水乡采珠少女', roleEn: 'Pearl Diver', ageGender: '20yo East Asian woman', facialTrait: '', wardrobe: 'light sea-salt linen tunic, braided waist cord, sun-tanned natural skin' },
      { roleZh: '行脚机关师', roleEn: 'Tinkerer', ageGender: '37yo East Asian man', facialTrait: '', wardrobe: 'multi-pocket canvas waistcoat over hemp shirt, brass calipers tucked at belt' },
      { roleZh: '守陵老妪', roleEn: 'Tomb Keeper', ageGender: '67yo East Asian woman', facialTrait: '', wardrobe: 'ash-brown heavy linen mantle, wrapped turban, quiet stoic demeanor' }
    ]
  },
  {
    id: 'suspense_crime_drama',
    category: 'drama',
    nameZh: '悬疑 / 刑侦涉案',
    nameEn: 'Suspense & Crime Investigation',
    taglineZh: '便衣警员、法医技术员、夜班保安、证人邻居、涉案小老板',
    taglineEn: 'Plainclothes detectives, forensics techs, night guards, witnesses & gritty street locals',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'gritty realistic Chinese crime thriller casting, unglamorous everyday textures and tired authenticity',
    lightingSpec: 'neutral overcast cinema studio key light on clean mid-light gray backdrop, truthful skin pores',
    costumePalette: 'washed navy, olive drab, charcoal, faded khaki, matte black nylon',
    pitfallsZh: [
      '场景中若含警戒线/门牌等文字，务必用英文双引号锁字；群演卡严禁印警徽伪字。',
      '刑侦群演切忌全体穿同一套黑夹克，必须拉开便衣、物业、商户与居民装束差异。'
    ],
    pitfallsEn: [
      'Lock any caution-tape or sign text in quotes downstream; avoid garbled fake badges on extra jackets.',
      'Differentiate plainclothes officers, guards, shopkeepers, and neighbors rather than uniform black jackets.'
    ],
    seeds: [
      { roleZh: '老刑警队副', roleEn: 'Veteran Detective', ageGender: '48yo East Asian man', facialTrait: '', wardrobe: 'creased dark navy zip jacket, plain polo shirt, tired observant eyes, worn leather belt' },
      { roleZh: '痕检法医助理', roleEn: 'Forensics Tech', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'clean pale-blue utility windbreaker, practical dark trousers, hair tied tight in low bun' },
      { roleZh: '小区夜班保安', roleEn: 'Night Guard', ageGender: '55yo East Asian man', facialTrait: '', wardrobe: 'plain dark slate security cardigan without unreadable text, flashlight clipped to belt' },
      { roleZh: '五金店老板', roleEn: 'Hardware Owner', ageGender: '44yo East Asian man', facialTrait: '', wardrobe: 'faded plaid flannel overshirt, gray undershirt, dark utility pants' },
      { roleZh: '便利店夜班店员', roleEn: 'Night Clerk', ageGender: '23yo East Asian woman', facialTrait: '', wardrobe: 'oversized beige fleece vest over charcoal tee, dark jeans, weary eyes' },
      { roleZh: '目击证人保洁阿姨', roleEn: 'Cleaner Witness', ageGender: '58yo East Asian woman', facialTrait: '', wardrobe: 'practical teal work smock, dark trousers, rubber-soled shoes' },
      { roleZh: '年轻实习警员', roleEn: 'Rookie Officer', ageGender: '25yo East Asian man', facialTrait: '', wardrobe: 'neat black softshell jacket, gray crewneck, dark tactical chinos, buzz cut' },
      { roleZh: '出租车司机', roleEn: 'Taxi Driver', ageGender: '46yo East Asian man', facialTrait: '', wardrobe: 'olive zip-up vest over striped long-sleeve shirt, weathered complexion' },
      { roleZh: '法务女律师', roleEn: 'Defense Counsel', ageGender: '35yo East Asian woman', facialTrait: '', wardrobe: 'sharp charcoal double-breasted coat, black turtleneck, slim document briefcase' },
      { roleZh: '废品站大爷', roleEn: 'Scrap Collector', ageGender: '64yo East Asian man', facialTrait: '', wardrobe: 'worn army-green padded jacket, dark trousers, sun-weathered face' },
      { roleZh: '网吧网管', roleEn: 'Cafe Attendant', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'washed black hoodie, faded straight jeans, slight dark circles' },
      { roleZh: '茶室女老板', roleEn: 'Teahouse Owner', ageGender: '41yo East Asian woman', facialTrait: '', wardrobe: 'muted camel wool trench coat, understated silk scarf, guarded calm gaze' }
    ]
  },
  {
    id: 'romance_youth_drama',
    category: 'drama',
    nameZh: '言情 / 青春偶像',
    nameEn: 'Romance & Youth Campus',
    taglineZh: '自然清透大学生、书店咖啡师、画室同学、乐队青年',
    taglineEn: 'Sunlit realistic college students, baristas, art classmates & young creatives',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'sunlit natural East Asian youth romance cinema, candid authentic college and cafe peers',
    lightingSpec: 'bright airy soft natural daylight, Kodak Portra 400 clean warmth on neutral light-gray backdrop',
    costumePalette: 'cream linen, sky denim, soft sage, warm khaki, pale heather gray',
    pitfallsZh: [
      '严禁磨皮成“千人一面偶像网红脸”，必须保留酒窝、雀斑、眼镜、微胖等鲜活路人辨识度。',
      '保持清透自然日光感，禁加廉价粉色滤镜或过曝死白肤色。'
    ],
    pitfallsEn: [
      'Avoid porcelain idol-clone faces; keep freckles, glasses, braces-free real smiles, and varied builds.',
      'Maintain clean natural daylight without cheesy pink tint or blown-out skin highlights.'
    ],
    seeds: [
      { roleZh: '书店女咖啡师', roleEn: 'Cafe Barista', ageGender: '23yo East Asian woman', facialTrait: '', wardrobe: 'olive linen apron over ivory cotton shirt, relaxed beige trousers' },
      { roleZh: '建筑系男学长', roleEn: 'Architecture Senior', ageGender: '22yo East Asian man', facialTrait: '', wardrobe: 'light denim overshirt, white cotton tee, khaki trousers, round metal glasses' },
      { roleZh: '社团吉他手', roleEn: 'Club Guitarist', ageGender: '21yo East Asian man', facialTrait: '', wardrobe: 'washed forest-green corduroy jacket, dark chinos, canvas high-tops' },
      { roleZh: '美术系女生', roleEn: 'Art Student', ageGender: '20yo East Asian woman', facialTrait: '', wardrobe: 'soft oatmeal knit sweater, midi denim skirt, canvas tote bag' },
      { roleZh: '图书馆学霸', roleEn: 'Bookish Student', ageGender: '21yo East Asian woman', facialTrait: '', wardrobe: 'pale blue striped button shirt, navy pleated skirt, low ponytail, thin glasses' },
      { roleZh: '篮球队替补', roleEn: 'Varsity Guard', ageGender: '20yo East Asian man', facialTrait: '', wardrobe: 'heather-gray zip sweatshirt, athletic shorts or joggers, clean sneakers' },
      { roleZh: '花店打工女孩', roleEn: 'Florist Helper', ageGender: '24yo East Asian woman', facialTrait: '', wardrobe: 'sage cotton cardigan, cream tee, light-wash jeans, warm candid expression' },
      { roleZh: '摄影社男生', roleEn: 'Photo Club Member', ageGender: '22yo East Asian man', facialTrait: '', wardrobe: 'sand multipocket utility vest over striped tee, loose charcoal pants' },
      { roleZh: '留学归国助教', roleEn: 'Teaching Assistant', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'camel belted trench coat, white knit top, smart loafers' },
      { roleZh: '甜品店老板', roleEn: 'Pastry Owner', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'crisp white cotton shirt rolled sleeves, tan leather apron, relaxed smile' },
      { roleZh: '播音社女生', roleEn: 'Radio Host', ageGender: '21yo East Asian woman', facialTrait: '', wardrobe: 'soft butter-yellow cardigan, white blouse, neat bob haircut' },
      { roleZh: '食堂打饭大哥', roleEn: 'Canteen Cook', ageGender: '39yo East Asian man', facialTrait: '', wardrobe: 'clean white chef jacket, navy cap, cheerful sturdy build' }
    ]
  },
  {
    id: 'sitcom_comedy_acting',
    category: 'drama',
    nameZh: '喜剧 / 情景喜剧（带戏母表）',
    nameEn: 'Sitcom & Comedy (Acting Sheet)',
    taglineZh: '1×6 全身 + 1×6 对应夸张喜感表情特写，自带 M4 防呆护盾',
    taglineEn: '1x6 full-body + 1x6 matching comic reaction close-ups with built-in M4 safety guard',
    recommendedLayout: 'acting_1x6_1x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'bright warm multi-camera sitcom casting, expressive grounded everyday comedic neighbors and coworkers',
    lightingSpec: 'even bright warm television studio key light on clean light-gray seamless backdrop',
    costumePalette: 'cheerful mustard, warm terracotta, denim blue, mint knit, classic plaid',
    pitfallsZh: [
      '带戏表启用 M4 防呆锁：严禁把同列上下两格合并成竖图塞进视频，必须横劈为独立单格分别绑定。',
      '喜感来自眼神与眉骨微张力，避免扭曲出鬼脸或恐怖谷露齿。'
    ],
    pitfallsEn: [
      'M4 Guard active: NEVER feed stacked full-body + close-up vertical columns into video models; split into single cells.',
      'Keep comic expressions grounded in eye/brow timing instead of distorted uncanny grins.'
    ],
    seeds: [
      { roleZh: '热心肠居委会大姐', roleEn: 'Nosy Neighbor', ageGender: '47yo East Asian woman', facialTrait: '', wardrobe: 'warm mustard knit cardigan, patterned scarf, lively expressive stance', expression: 'gleeful gossiping sideways glance with raised eyebrows and pinched smile' },
      { roleZh: '社恐抠门会计', roleEn: 'Frugal Accountant', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'neat tan sweater vest over plaid shirt, thick glasses, clutch folder', expression: 'wide-eyed panicked double-take gripping collar nervously' },
      { roleZh: '自来熟外卖小哥', roleEn: 'Chatty Courier', ageGender: '25yo East Asian man', facialTrait: '', wardrobe: 'bright teal zip windbreaker, jeans, cheerful energetic posture', expression: 'beaming infectious grin giving an upbeat nod mid-chuckle' },
      { roleZh: '毒舌咖啡店长', roleEn: 'Deadpan Manager', ageGender: '31yo East Asian woman', facialTrait: '', wardrobe: 'charcoal apron over rust blouse, folded arms, dry wit presence', expression: 'unimpressed deadpan eye-roll with one raised eyebrow' },
      { roleZh: '爱吹牛退休大叔', roleEn: 'Boastful Uncle', ageGender: '62yo East Asian man', facialTrait: '', wardrobe: 'retro striped polo, pleated khakis, hands tucked at waist', expression: 'smug proud chuckling grin puffing cheeks slightly' },
      { roleZh: '元气职场萌新', roleEn: 'Eager Intern', ageGender: '22yo East Asian woman', facialTrait: '', wardrobe: 'mint cropped jacket over white tee, corduroy skirt, canvas tote', expression: 'awkwardly startled oh-no expression biting lip slightly' }
    ]
  },
  {
    id: 'scifi_space_opera',
    category: 'drama',
    nameZh: '科幻 / 星际空间站',
    nameEn: 'Sci-Fi & Orbital Crew',
    taglineZh: '宇航工程师、轨站医官、行星地质员、殖民地居民实用工装',
    taglineEn: 'Hard sci-fi orbital engineers, medics, geologists & station colonists in utilitarian gear',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'hard grounded sci-fi cinema casting like industrial orbital station crew, matte technical fabrics and utilitarian seams',
    lightingSpec: 'clean neutral cinema studio lighting with subtle cool edge fill on neutral light-gray seamless backdrop',
    costumePalette: 'matte titanium gray, industrial ochre, mission navy, bleached off-white, carbon black',
    pitfallsZh: [
      '严禁添加外露机械义肢、发蓝光面罩或复杂外骨骼，防多臂与荧光色块溢色。',
      '连体工装款式容易雷同，尽量按岗位（医务/维修/调度/平民）区分外套层次与配色。'
    ],
    pitfallsEn: [
      'Avoid cybernetic limbs, glowing visors, or bulky exoskeletons to prevent extra-arm artifacts.',
      'Differentiate roles (medic, maintenance, flight ops, civilian) with distinct layering and muted color accents.'
    ],
    seeds: [
      { roleZh: '轨站首席维修师', roleEn: 'Hull Technician', ageGender: '43yo East Asian man', facialTrait: '', wardrobe: 'industrial ochre padded utility vest over charcoal thermal jumpsuit, work boots' },
      { roleZh: '星舰生物医官', roleEn: 'Station Medic', ageGender: '34yo East Asian woman', facialTrait: '', wardrobe: 'off-white matte technical lab coat over slate-blue scrub tunic, clean utility trousers' },
      { roleZh: '深空通信调度员', roleEn: 'Comms Officer', ageGender: '29yo South Asian man', facialTrait: '', wardrobe: 'mission-navy structured flight jacket with matte woven patches, dark cargo pants' },
      { roleZh: '行星地质勘探员', roleEn: 'Exo-Geologist', ageGender: '38yo Caucasian woman', facialTrait: '', wardrobe: 'dust-beige rugged field parka, dark breathable under-layer, sturdy boots' },
      { roleZh: '空间站水培农艺师', roleEn: 'Hydroponics Specialist', ageGender: '51yo East Asian woman', facialTrait: '', wardrobe: 'muted olive canvas utility apron over heather-gray jumpsuit, rolled sleeves' },
      { roleZh: '货船大副', roleEn: 'Freighter First Mate', ageGender: '46yo Black man', facialTrait: '', wardrobe: 'weathered charcoal canvas flight vest, ribbed dark knit sweater, utility belt' },
      { roleZh: '殖民地小学教师', roleEn: 'Colony Educator', ageGender: '32yo East Asian woman', facialTrait: '', wardrobe: 'warm sand minimalist collarless jacket, soft charcoal trousers, calm practical stance' },
      { roleZh: '导航实习生', roleEn: 'Nav Cadet', ageGender: '23yo East Asian man', facialTrait: '', wardrobe: 'crisp slate-gray zip tunic with thin rust trim, neat cropped hair' },
      { roleZh: '反应堆安全官', roleEn: 'Reactor Supervisor', ageGender: '57yo Caucasian man', facialTrait: '', wardrobe: 'heavy matte-navy insulated vest over gray collared jumpsuit, silver hair' },
      { roleZh: '星港地勤调度', roleEn: 'Dock Marshall', ageGender: '27yo Latina woman', facialTrait: '', wardrobe: 'charcoal technical bomber with muted amber reflective stripes, dark work pants' },
      { roleZh: '太空食堂主厨', roleEn: 'Galley Cook', ageGender: '41yo East Asian man', facialTrait: '', wardrobe: 'off-white minimalist wrap jacket, dark technical pants, friendly sturdy build' },
      { roleZh: '轨道站老管理员', roleEn: 'Station Archivist', ageGender: '66yo East Asian man', facialTrait: '', wardrobe: 'soft taupe quilted liner jacket, wireframe glasses, unhurried dignified posture' }
    ]
  },

  // ==================== B. 特种题材与商拍 8 大类 (commercial) ====================
  {
    id: 'thriller_mystery_acting',
    category: 'commercial',
    nameZh: '奇幻惊悚 / 心理悬疑（带戏母表）',
    nameEn: 'Psychological Thriller (Acting Sheet)',
    taglineZh: '1×6 全身 + 1×6 惊疑戒备微表情，克制写实不血腥不油腻',
    taglineEn: '1x6 full-body + 1x6 restrained uneasy reaction close-ups without horror clichés',
    recommendedLayout: 'acting_1x6_1x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'grounded psychological mystery cinema casting, ordinary people in understated autumn wool and raincoats',
    lightingSpec: 'controlled directional soft studio light with gentle shadow modeling, zero crushed blacks, neutral gray backdrop',
    costumePalette: 'deep slate, mossy brown, faded charcoal, rain-gray, muted burgundy',
    pitfallsZh: [
      '带戏表启用 M4 防呆锁，切勿合并上下两格塞入视频模型。',
      '心理惊悚严禁黑眼圈涂成鬼妆或惨白死黑打光，保持真实皮肤细纹与瞳孔克制紧张感。'
    ],
    pitfallsEn: [
      'M4 Guard active: split rows into separate individual cell cards before video binding.',
      'Avoid theatrical pale horror makeup or crushed black shadows; rely on subtle eye tension and posture.'
    ],
    seeds: [
      { roleZh: '老宅守门人', roleEn: 'Estate Caretaker', ageGender: '61yo East Asian man', facialTrait: '', wardrobe: 'weathered charcoal wool overcoat, knit scarf, stooped quiet posture', expression: 'guarded sideways squint listening intently with parted lips' },
      { roleZh: '失眠图书管理员', roleEn: 'Archivist', ageGender: '34yo East Asian woman', facialTrait: '', wardrobe: 'deep olive turtleneck, dark tweed coat, thin spectacles', expression: 'frozen startled stillness peering slightly above frame with taut brow' },
      { roleZh: '雨夜旅馆前台', roleEn: 'Motel Clerk', ageGender: '28yo East Asian man', facialTrait: '', wardrobe: 'faded maroon cardigan over pale shirt, dark trousers', expression: 'uneasy forced polite half-smile with tense eyes' },
      { roleZh: '心理诊所护士', roleEn: 'Clinic Nurse', ageGender: '42yo East Asian woman', facialTrait: '', wardrobe: 'muted slate cardigan over neat pale shirt, hair pulled back cleanly', expression: 'calmly concerned furrowed brow watching closely' },
      { roleZh: '古董钟表匠', roleEn: 'Watchmaker', ageGender: '54yo East Asian man', facialTrait: '', wardrobe: 'brown corduroy jacket, linen apron, weathered glasses', expression: 'skeptical narrowed eyes tilting chin down quietly' },
      { roleZh: '迷路旅人', roleEn: 'Stranded Traveler', ageGender: '24yo East Asian woman', facialTrait: '', wardrobe: 'matte rain-gray trench coat, canvas backpack strap, damp stray hair strands', expression: 'anxious breathless alertness glancing over shoulder' }
    ]
  },
  {
    id: 'military_espionage_drama',
    category: 'commercial',
    nameZh: '军旅 / 民国谍战',
    nameEn: 'Military & Period Espionage',
    taglineZh: '1930-40s 报社记者、译电员、洋行职员、地下联络员与黄包车夫',
    taglineEn: '1930s-40s espionage journalists, telegraph clerks, tailors, merchants & street informants',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: '1940s Republican-era Shanghai espionage drama casting, authentic wool coats cotton cheongsam and coarse cloth',
    lightingSpec: 'classic cinema tungsten-balanced soft studio daylight on neutral light-gray seamless backdrop',
    costumePalette: 'herringbone brown, vintage navy, muted khaki, dark charcoal, faded indigo',
    pitfallsZh: [
      '军服/制式中山装多人同框易跨人串色，强烈建议先走 V4 两步法合成首帧再入视频。',
      '严格区分三教九流服饰层次（呢大衣/长衫/素色旗袍/短打），禁用现代尼龙与亮光化纤。'
    ],
    pitfallsEn: [
      'Uniform tunics cross-bleed easily in Ref2VA; prefer V4 two-step keyframe synthesis for group scenes.',
      'Separate social strata via vintage wool, plain cotton qipao, long gowns, and coarse workwear.'
    ],
    seeds: [
      { roleZh: '报社老编辑', roleEn: 'Newspaper Editor', ageGender: '52yo East Asian man', facialTrait: '', wardrobe: 'herringbone tweed suit jacket, dark vest, round tortoiseshell glasses' },
      { roleZh: '电讯室女译电员', roleEn: 'Telegraph Clerk', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'muted navy wool cardigan over plain cotton cheongsam, neat finger-wave bob' },
      { roleZh: '码头搬运工', roleEn: 'Dock Laborer', ageGender: '37yo East Asian man', facialTrait: '', wardrobe: 'faded coarse indigo frog-button shirt, cloth waist belt, rugged canvas shoes' },
      { roleZh: '洋行账房先生', roleEn: 'Trading Clerk', ageGender: '45yo East Asian man', facialTrait: '', wardrobe: 'slate-gray cotton long gown (changshan), dark sleeveless jacket, cloth shoes' },
      { roleZh: '裁缝铺掌柜', roleEn: 'Master Tailor', ageGender: '57yo East Asian man', facialTrait: '', wardrobe: 'brown waistcoat over white collarless shirt, cloth measuring tape around neck' },
      { roleZh: '大学进步女学生', roleEn: 'College Student', ageGender: '21yo East Asian woman', facialTrait: '', wardrobe: 'pale blue linen blouse, dark calf-length pleated skirt, black cloth shoes' },
      { roleZh: '侦缉队便衣', roleEn: 'Plainclothes Agent', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'khaki belted trench coat, dark wool trousers, leather oxford shoes' },
      { roleZh: '当铺朝奉', roleEn: 'Pawnshop Clerk', ageGender: '60yo East Asian man', facialTrait: '', wardrobe: 'dark plum brocade-trim mandarin jacket, skullcap optional or neat combed-back hair' },
      { roleZh: '医院战地护士', roleEn: 'Field Nurse', ageGender: '29yo East Asian woman', facialTrait: '', wardrobe: 'practical off-white cotton coat over slate dress, leather satchel strap' },
      { roleZh: '火车站卖报少年', roleEn: 'Newsboy', ageGender: '19yo East Asian man', facialTrait: '', wardrobe: 'patched brown wool cap, faded cotton jacket, canvas newspaper bag' },
      { roleZh: '茶楼女账房', roleEn: 'Teahouse Cashier', ageGender: '38yo East Asian woman', facialTrait: '', wardrobe: 'dark olive printed-free silk blouse, black trousers, composed observant posture' },
      { roleZh: '退役老兵车夫', roleEn: 'Rickshaw Puller', ageGender: '42yo East Asian man', facialTrait: '', wardrobe: 'worn gray cotton short jacket, towel around neck, weathered sun-tanned skin' }
    ]
  },
  {
    id: 'corporate_finance_war',
    category: 'commercial',
    nameZh: '商战 / 职场金融',
    nameEn: 'Corporate & Financial Drama',
    taglineZh: '投行分析师、董事高管、律所合伙人、公关与行政团队',
    taglineEn: 'Investment analysts, board executives, legal partners, PR leads & office staff',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'high-end contemporary corporate and finance drama casting, tailored wool suiting with realistic posture',
    lightingSpec: 'clean architectural studio daylight with subtle fabric texture separation on neutral light-gray backdrop',
    costumePalette: 'charcoal wool, midnight navy, camel cashmere, crisp ivory, muted taupe',
    pitfallsZh: [
      '全员黑西装极易导致视频人物混淆：必须拉开工装色阶（深灰/藏蓝/驼色/条纹/针织内搭）与性别年龄差。',
      '多人董事会/路演同框优先 V4 首帧再动。'
    ],
    pitfallsEn: [
      'Identical black suits cause identity swaps; differentiate charcoal, navy, camel, pinstripe, and knit layering.',
      'Prefer V4 two-step keyframe synthesis for boardroom multi-person scenes.'
    ],
    seeds: [
      { roleZh: '董事会资深独董', roleEn: 'Board Director', ageGender: '61yo East Asian man', facialTrait: '', wardrobe: 'tailored charcoal wool suit, crisp white shirt, muted burgundy silk tie, silver hair' },
      { roleZh: '投行女总监', roleEn: 'IB Director', ageGender: '38yo East Asian woman', facialTrait: '', wardrobe: 'camel structured blazer, ivory silk shell, tailored trousers, sleek low bun' },
      { roleZh: '量化数据分析师', roleEn: 'Quant Analyst', ageGender: '27yo East Asian man', facialTrait: '', wardrobe: 'navy unstructured blazer over charcoal fine-knit crewneck, rimless glasses' },
      { roleZh: '法务合规律师', roleEn: 'Compliance Counsel', ageGender: '43yo East Asian woman', facialTrait: '', wardrobe: 'pinstripe dark navy jacket, pale blue blouse, slim leather portfolio' },
      { roleZh: '创业公司技术合伙人', roleEn: 'Tech Co-Founder', ageGender: '34yo East Asian man', facialTrait: '', wardrobe: 'dark olive merino quarter-zip sweater, crisp charcoal slacks, minimalist sneakers' },
      { roleZh: '公关危机顾问', roleEn: 'PR Strategist', ageGender: '32yo East Asian woman', facialTrait: '', wardrobe: 'taupe belted trench-style dress, understated watch, confident poised stance' },
      { roleZh: '外资基金代表', roleEn: 'Foreign Investor', ageGender: '49yo Caucasian man', facialTrait: '', wardrobe: 'mid-gray worsted suit, pale blue open-collar shirt, brown leather oxfords' },
      { roleZh: '总裁行政秘书', roleEn: 'Executive Assistant', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'ivory tweed collarless jacket, black pencil trousers, notebook in hand' },
      { roleZh: '老牌实业厂长', roleEn: 'Factory Chairman', ageGender: '58yo East Asian man', facialTrait: '', wardrobe: 'dark navy zip jacket over collared shirt, sturdy grounded presence' },
      { roleZh: '财经女记者', roleEn: 'Finance Reporter', ageGender: '29yo East Asian woman', facialTrait: '', wardrobe: 'slate-blue tailored blazer over white tee, dark jeans, crossbody press bag' },
      { roleZh: '财务审计师', roleEn: 'Senior Auditor', ageGender: '41yo East Asian man', facialTrait: '', wardrobe: 'dark brown blazer, light gray shirt, black trousers, rectangular glasses' },
      { roleZh: '大厦礼宾经理', roleEn: 'Building Concierge', ageGender: '35yo East Asian man', facialTrait: '', wardrobe: 'crisp dark charcoal double-breasted coat, neat parted hair, polite posture' }
    ]
  },
  {
    id: 'haute_fashion_editorial',
    category: 'commercial',
    nameZh: '高定时装 / 杂志买手',
    nameEn: 'High-Fashion & Editorial Crew',
    taglineZh: '秀场看客、买手主编、造型师、摄影助理，高级但不塑料',
    taglineEn: 'Runway guests, fashion editors, buyers, stylists & editorial crew with real skin texture',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'contemporary fashion-week street editorial casting, architectural silhouettes with authentic unretouched faces',
    lightingSpec: 'crisp magazine daylight key light preserving natural pores and fabric grain on clean light-gray backdrop',
    costumePalette: 'architectural black, bone ivory, burnt sienna, deep emerald, raw denim',
    pitfallsZh: [
      '时尚片最容易滑向“塑料蜡像网红脸”，必须坚持半哑光真实肤质与鲜明骨相个性。',
      '服饰切忌堆砌乱码大牌 Logo，全走纯剪裁与材质高级感。'
    ],
    pitfallsEn: [
      'Fashion prompts easily drift into plastic airbrushed faces; enforce real skin texture and distinct bone structure.',
      'Avoid gibberish luxury logos—rely on clean architectural tailoring and rich textiles.'
    ],
    seeds: [
      { roleZh: '杂志资深时装编辑', roleEn: 'Fashion Editor', ageGender: '44yo East Asian woman', facialTrait: '', wardrobe: 'oversized architectural bone-white wool coat, wide charcoal trousers, sleek bob' },
      { roleZh: '独立男装设计师', roleEn: 'Menswear Designer', ageGender: '35yo East Asian man', facialTrait: '', wardrobe: 'boxy black raw-selvedge jacket, relaxed pleated pants, thick acetate glasses' },
      { roleZh: '巴黎买手店代表', roleEn: 'Boutique Buyer', ageGender: '37yo Caucasian woman', facialTrait: '', wardrobe: 'burnt-sienna leather trench, cream knit turtleneck, structured minimalist bag' },
      { roleZh: '秀场灯光统筹', roleEn: 'Show Producer', ageGender: '31yo East Asian man', facialTrait: '', wardrobe: 'all-charcoal layered technical vest over matte black long-sleeve, utilitarian boots' },
      { roleZh: '新锐胶片摄影师', roleEn: 'Film Photographer', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'deep emerald knit sweater, wide cream corduroy trousers, vintage camera strap' },
      { roleZh: '时尚造型师', roleEn: 'Lead Stylist', ageGender: '33yo Black man', facialTrait: '', wardrobe: 'tailored oatmeal double-breasted jacket, ribbed ivory tank, relaxed drape trousers' },
      { roleZh: '品牌公关总监', roleEn: 'Brand PR Lead', ageGender: '39yo East Asian woman', facialTrait: '', wardrobe: 'minimalist espresso silk shirt dress, slim leather belt, calm sharp expression' },
      { roleZh: '后台化妆师', roleEn: 'Makeup Artist', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'matte black cropped utility shirt, olive cargo skirt, brush belt pouch' },
      { roleZh: '秀场评论专栏作家', roleEn: 'Fashion Critic', ageGender: '56yo East Asian man', facialTrait: '', wardrobe: 'tailored navy overcoat, patterned silk neckerchief, silver-rimmed round glasses' },
      { roleZh: '年轻插画博主', roleEn: 'Style Illustrator', ageGender: '24yo East Asian woman', facialTrait: '', wardrobe: 'chunky slate-blue cardigan, pleated charcoal skirt, chunky leather loafers' },
      { roleZh: '布料工艺顾问', roleEn: 'Textile Curator', ageGender: '51yo East Asian woman', facialTrait: '', wardrobe: 'handwoven raw-silk charcoal tunic, indigo wide pants, natural silver strands' },
      { roleZh: '模特经纪人', roleEn: 'Casting Agent', ageGender: '30yo East Asian man', facialTrait: '', wardrobe: 'clean stone-gray minimalist blouson, crisp white shirt, black straight trousers' }
    ]
  },
  {
    id: 'musical_theater_stage',
    category: 'commercial',
    nameZh: '音乐剧 / 剧场群舞群像',
    nameEn: 'Musical Theater & Stage Ensemble',
    taglineZh: '剧场乐手、群舞演员、复古剧院观众与后台剧务',
    taglineEn: 'Stage ensemble dancers, orchestra musicians, theatergoers & backstage crew',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'theatrical musical ensemble casting, expressive movement-ready vintage-modern costumes in Morandi tones',
    lightingSpec: 'warm neutral 5000K cinema spotlight fill on clean light-gray seamless backdrop, zero oversaturation',
    costumePalette: 'muted burgundy, dusty teal, warm ochre, cream linen, charcoal vest',
    pitfallsZh: [
      '舞台服装严禁高饱和大红大紫压溢色，控制在莫兰迪高级灰彩度区间。',
      '群舞动作幅度大时建议先 V4 合成首帧，再切 I2VA 保证舞台队形稳定。'
    ],
    pitfallsEn: [
      'Keep stage costumes in refined Morandi saturation to avoid neon clipping under stage lights.',
      'For wide choreographed formations, compose the keyframe via V4 before animating.'
    ],
    seeds: [
      { roleZh: '群舞领舞男演员', roleEn: 'Ensemble Dancer', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'charcoal fitted waistcoat, rolled cream linen shirt, suspenders, flexible jazz shoes' },
      { roleZh: '群舞女演员', roleEn: 'Chorus Dancer', ageGender: '24yo East Asian woman', facialTrait: '', wardrobe: 'dusty-teal flared knee-length rehearsal dress, low character heels, neat hair bun' },
      { roleZh: '乐池大提琴手', roleEn: 'Pit Cellist', ageGender: '38yo East Asian woman', facialTrait: '', wardrobe: 'matte black tailored blouse, flowing charcoal concert skirt, calm artistic poise' },
      { roleZh: '复古售票员', roleEn: 'Theater Usher', ageGender: '49yo East Asian man', facialTrait: '', wardrobe: 'muted burgundy double-breasted vest, crisp white shirt, dark pleated trousers' },
      { roleZh: '音乐剧群演青年', roleEn: 'Chorus Tenor', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'warm ochre corduroy jacket, dark knit tee, tapered trousers, expressive stance' },
      { roleZh: '后台服装督导', roleEn: 'Wardrobe Lead', ageGender: '45yo East Asian woman', facialTrait: '', wardrobe: 'navy linen jumpsuit, canvas tool belt, pincushion wrist band' },
      { roleZh: '剧院老乐师', roleEn: 'Senior Violinist', ageGender: '62yo East Asian man', facialTrait: '', wardrobe: 'classic dark tweed jacket, cream shirt, soft bow tie, silver-gray hair' },
      { roleZh: '舞美木工剧务', roleEn: 'Stagehand', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'matte black work tee, heavy utility trousers, leather work gloves tucked at waist' },
      { roleZh: '女高音合声', roleEn: 'Chorus Soprano', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'warm terracotta wrap blouse, cream pleated midi skirt, natural warm smile' },
      { roleZh: '首演夜女观众', roleEn: 'Opening Night Guest', ageGender: '41yo East Asian woman', facialTrait: '', wardrobe: 'muted sage silk shawl over charcoal slip dress, small evening clutch' },
      { roleZh: '爵士鼓手', roleEn: 'Pit Drummer', ageGender: '30yo East Asian man', facialTrait: '', wardrobe: 'washed black denim shirt rolled sleeves, olive chinos, relaxed rhythmic posture' },
      { roleZh: '老牌声乐指导', roleEn: 'Vocal Coach', ageGender: '57yo East Asian woman', facialTrait: '', wardrobe: 'soft plum cashmere cardigan, silk scarf, dark trousers, dignified warmth' }
    ]
  },
  {
    id: 'mv_dance_pop_crew',
    category: 'commercial',
    nameZh: '唱跳 MV / 街头潮舞伴舞',
    nameEn: 'Music Video & Street Dance Crew',
    taglineZh: '街头舞者、DJ、潮酷路人与乐队贝斯手，动态松弛有态度',
    taglineEn: 'Street dancers, DJs, indie bandmates & stylish youth extras with grounded authenticity',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'contemporary music video street-dance and indie crew casting, layered urban streetwear without messy logos',
    lightingSpec: 'clean neutral cinema studio lighting with crisp fabric separation on neutral light-gray seamless backdrop',
    costumePalette: 'washed charcoal, faded denim, bone white, forest green, muted rust',
    pitfallsZh: [
      '严禁街头卫衣上出现大面积涂鸦人脸或乱码英文短句，一律用纯色拼接/条纹/肌理替代。',
      'MV 中伴舞退居中后景虚化，主唱贴前景 MCU，避免一字横排游客照。'
    ],
    pitfallsEn: [
      'Keep hoodies free of garbled text or cartoon face prints; use color-blocking and fabric texture instead.',
      'Stage backup dancers in mid/background depth behind the foreground lead rather than flat lineups.'
    ],
    seeds: [
      { roleZh: 'Popping 女舞者', roleEn: 'Street Dancer', ageGender: '23yo East Asian woman', facialTrait: '', wardrobe: 'cropped washed-charcoal bomber, loose bone-white cargo pants, clean retro sneakers' },
      { roleZh: 'Hip-Hop 男舞者', roleEn: 'Hip-Hop Dancer', ageGender: '25yo East Asian man', facialTrait: '', wardrobe: 'oversized forest-green rugby polo, baggy faded denim jeans, knit beanie' },
      { roleZh: '电子乐女 DJ', roleEn: 'Club DJ', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'matte black sleeveless utility vest over white mesh-free tee, charcoal trousers' },
      { roleZh: '滑板少年', roleEn: 'Skater', ageGender: '20yo East Asian man', facialTrait: '', wardrobe: 'muted rust flannel overshirt, heavy cotton tee, cuffed khaki work pants' },
      { roleZh: '女贝斯手', roleEn: 'Indie Bassist', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'faded vintage-wash denim jacket, striped knit top, black straight jeans' },
      { roleZh: '编舞男助教', roleEn: 'Choreo Assistant', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'stone-gray boxy hoodie, dark nylon track pants, athletic sneakers' },
      { roleZh: '地下说唱和声', roleEn: 'Backup Vocalist', ageGender: '24yo Black man', facialTrait: '', wardrobe: 'camel workwear chore jacket, off-white tee, relaxed black trousers' },
      { roleZh: '复古胶片跟拍员', roleEn: 'BTS Shooter', ageGender: '28yo East Asian man', facialTrait: '', wardrobe: 'olive canvas utility vest, dark long-sleeve tee, cargo shorts or work pants' },
      { roleZh: 'Krump 女舞者', roleEn: 'Krump Dancer', ageGender: '22yo East Asian woman', facialTrait: '', wardrobe: 'deep navy zip track jacket, heather-gray sweatpants, braided hair' },
      { roleZh: '键盘手', roleEn: 'Synth Player', ageGender: '27yo East Asian man', facialTrait: '', wardrobe: 'cream waffle-knit sweater, dark corduroy trousers, round metal glasses' },
      { roleZh: '街头涂鸦师', roleEn: 'Mural Artist', ageGender: '31yo East Asian man', facialTrait: '', wardrobe: 'paint-speckled canvas overalls over plain charcoal tee, sturdy work boots' },
      { roleZh: 'Live 观众女孩', roleEn: 'Concert Fan', ageGender: '21yo East Asian woman', facialTrait: '', wardrobe: 'soft lavender cardigan over white tank, high-waist denim jeans, crossbody mini bag' }
    ]
  },
  {
    id: 'commercial_lifestyle_ad',
    category: 'commercial',
    nameZh: '商业广告 / 品牌生活片',
    nameEn: 'Commercial & Lifestyle Ad',
    taglineZh: '真实中产家庭、晨跑白领、咖啡烘焙师、手冲顾客，高级亲和',
    taglineEn: 'Relatable brand-ad families, joggers, artisans & everyday consumers in sunlit warmth',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'high-craft television commercial lifestyle casting, warm authentic approachable real people',
    lightingSpec: 'bright sunlit Kodak Portra 400 clean studio daylight on neutral light-gray seamless backdrop',
    costumePalette: 'warm cream, oat beige, denim blue, sage green, soft terracotta',
    pitfallsZh: [
      '广告群演切忌僵硬竖大拇指或过度露齿假笑，保持轻松自然生活神态。',
      '服饰保持无商标纯色质感，避免与客户主推产品发生视觉干扰。'
    ],
    pitfallsEn: [
      'Avoid stiff thumbs-up poses or forced stock-photo grins; keep candid relaxed micro-smiles.',
      'Use clean unbranded wardrobes so extras never clash with the hero product.'
    ],
    seeds: [
      { roleZh: '晨跑女白领', roleEn: 'Morning Runner', ageGender: '29yo East Asian woman', facialTrait: '', wardrobe: 'sage breathable zip running jacket, charcoal leggings, athletic trainers' },
      { roleZh: '年轻爸爸', roleEn: 'Young Dad', ageGender: '34yo East Asian man', facialTrait: '', wardrobe: 'oatmeal cotton knit crewneck, tapered navy chinos, clean white leather sneakers' },
      { roleZh: '年轻妈妈', roleEn: 'Young Mom', ageGender: '32yo East Asian woman', facialTrait: '', wardrobe: 'warm cream linen shirt, light-wash straight jeans, understated natural warmth' },
      { roleZh: '精品咖啡烘焙师', roleEn: 'Coffee Roaster', ageGender: '36yo East Asian man', facialTrait: '', wardrobe: 'indigo canvas apron over striped cotton tee, khaki work trousers' },
      { roleZh: '退休银发爷爷', roleEn: 'Active Grandpa', ageGender: '67yo East Asian man', facialTrait: '', wardrobe: 'light sand cotton utility jacket, soft blue polo, comfortable walking shoes' },
      { roleZh: '退休银发奶奶', roleEn: 'Active Grandma', ageGender: '65yo East Asian woman', facialTrait: '', wardrobe: 'soft terracotta knit cardigan, ivory blouse, dark ankle trousers' },
      { roleZh: '建筑设计师', roleEn: 'Architect', ageGender: '39yo East Asian man', facialTrait: '', wardrobe: 'charcoal linen blazer over white tee, slim gray trousers, glasses' },
      { roleZh: '花艺店主', roleEn: 'Florist Owner', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'dusty-rose cotton work apron over ivory blouse, rolled sleeves' },
      { roleZh: '骑行通勤青年', roleEn: 'Bike Commuter', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'stone-gray windbreaker, dark technical pants, slim commuter backpack' },
      { roleZh: '居家远程博主', roleEn: 'Remote Creative', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'soft butter-cream lounge knit sweater, relaxed linen pants' },
      { roleZh: '宠物医院女医生', roleEn: 'Veterinarian', ageGender: '33yo East Asian woman', facialTrait: '', wardrobe: 'clean pale-teal medical scrub top, charcoal trousers, friendly gentle eyes' },
      { roleZh: '手工木作匠人', roleEn: 'Woodworker', ageGender: '44yo East Asian man', facialTrait: '', wardrobe: 'tan heavy canvas workshop apron over chambray shirt, rolled cuffs' }
    ]
  },
  {
    id: 'city_promo_documentary',
    category: 'commercial',
    nameZh: '城市文旅 / 形象宣传片',
    nameEn: 'City Promo & Civic Film',
    taglineZh: '非遗传承人、地铁站务、科研工程师、港口工人、市民游客',
    taglineEn: 'Civic film portraits: artisans, transit staff, engineers, dockworkers & joyful citizens',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic Chinese city promotional documentary casting, dignified everyday builders and citizens',
    lightingSpec: 'clear warm daylight studio key light on clean neutral light-gray seamless backdrop',
    costumePalette: 'civic navy, warm linen, safety-free matte workwear, natural cotton tones',
    pitfallsZh: [
      '制服/工牌严禁出现不可读乱码文字，保持干净素色工装剪裁。',
      '真实年龄与职业手部/体态差异决定宣传片格局，避免清一色年轻模特。'
    ],
    pitfallsEn: [
      'Keep uniforms and badges free of garbled pseudo-text; rely on clean silhouette and color cues.',
      'Real occupational diversity across ages makes civic films credible—avoid uniform young models.'
    ],
    seeds: [
      { roleZh: '桥梁结构工程师', roleEn: 'Bridge Engineer', ageGender: '42yo East Asian man', facialTrait: '', wardrobe: 'navy technical field jacket over crisp collared shirt, dark work trousers' },
      { roleZh: '高铁女乘务员', roleEn: 'Rail Attendant', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'clean slate-blue tailored uniform jacket without garbled badge, neat chignon' },
      { roleZh: '非遗制瓷老匠人', roleEn: 'Ceramic Master', ageGender: '68yo East Asian man', facialTrait: '', wardrobe: 'indigo linen mandarin shirt, clay-dusted cotton apron, serene weathered hands' },
      { roleZh: '港口吊车操作员', roleEn: 'Port Operator', ageGender: '37yo East Asian man', facialTrait: '', wardrobe: 'matte dark-blue heavy cotton work jacket, sturdy work boots, sun-tanned face' },
      { roleZh: '博物馆女讲解员', roleEn: 'Museum Docent', ageGender: '31yo East Asian woman', facialTrait: '', wardrobe: 'warm ivory tailored blazer, muted jade silk blouse, dark ankle trousers' },
      { roleZh: '中学体育老师', roleEn: 'PE Teacher', ageGender: '35yo East Asian man', facialTrait: '', wardrobe: 'clean navy track jacket, athletic pants, whistle lanyard, healthy tan' },
      { roleZh: '晨练太极阿姨', roleEn: 'Tai-Chi Senior', ageGender: '64yo East Asian woman', facialTrait: '', wardrobe: 'off-white breathable cotton-linen morning exercise suit, cloth shoes' },
      { roleZh: '芯片实验室研究员', roleEn: 'Lab Researcher', ageGender: '30yo East Asian woman', facialTrait: '', wardrobe: 'crisp white cotton lab coat over beige knit top, rimless glasses' },
      { roleZh: '园林园艺师傅', roleEn: 'City Gardener', ageGender: '53yo East Asian man', facialTrait: '', wardrobe: 'olive utility shirt, khaki canvas vest, weathered practical posture' },
      { roleZh: '海外背包游客', roleEn: 'Visiting Tourist', ageGender: '28yo Caucasian woman', facialTrait: '', wardrobe: 'light denim shirt, khaki shorts or linen trousers, compact daypack' },
      { roleZh: '老字号点心师傅', roleEn: 'Dim Sum Chef', ageGender: '50yo East Asian man', facialTrait: '', wardrobe: 'crisp white double-breasted chef coat, cloth cap, warm prideful expression' },
      { roleZh: '滨江慢跑大学生', roleEn: 'Riverfront Student', ageGender: '21yo East Asian man', facialTrait: '', wardrobe: 'heather-gray short-sleeve tee, navy athletic shorts, running shoes' }
    ]
  },

  // ==================== C. 12 强活人感高难实景垂类 (lifelike) ====================
  {
    id: 'night_bbq_streetfood',
    category: 'lifelike',
    nameZh: '深夜烧烤摊 / 夜市大排档',
    nameEn: 'Late-Night BBQ & Street Food',
    taglineZh: '光膀套汗衫烤串老板、下班撸串食客、啤酒促销大姐，极致活人感',
    taglineEn: 'Gritty late-night skewer chef, off-duty diners & street market vendors with raw realism',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic Chinese late-night street BBQ and night market casting, unpolished real working people',
    lightingSpec: 'natural neutral studio key light showing truthful pores and relaxed posture on light-gray backdrop',
    costumePalette: 'faded cotton tees, grease-resistant dark aprons, summer shorts, casual flip-flops or sneakers',
    pitfallsZh: [
      '严禁写入 wind-reddened cheeks / rosy cheeks，否则容易长出荧光红晕腮红贴纸。',
      '烤串大排档皮肤保持真实微糙半哑光，严禁油膜高光过曝（oil_gap <= 0.23）。'
    ],
    pitfallsEn: [
      'Never use "wind-reddened cheeks" or "rosy cheeks"—causes orange blush artifacts in video.',
      'Keep skin semi-matte and natural rather than shiny grease-glaze.'
    ],
    seeds: [
      { roleZh: '炭火烤串老板', roleEn: 'BBQ Grill Master', ageGender: '43yo East Asian man', facialTrait: '', wardrobe: 'dark waterproof waist apron over faded charcoal cotton tee, towel draped on shoulder' },
      { roleZh: '穿串老板娘', roleEn: 'Stall Co-Owner', ageGender: '40yo East Asian woman', facialTrait: '', wardrobe: 'floral-free maroon short-sleeve cotton shirt, dark apron, hair clipped up casually' },
      { roleZh: '刚下夜班小哥', roleEn: 'Off-Duty Worker', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'relaxed white crew tee, olive cargo shorts, worn running sneakers' },
      { roleZh: '聚餐闺蜜甲', roleEn: 'Late-Night Diner A', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'oversized striped cotton shirt over tank, denim shorts, casual canvas bag' },
      { roleZh: '拉客代驾师傅', roleEn: 'Designated Driver', ageGender: '49yo East Asian man', facialTrait: '', wardrobe: 'navy breathable polo shirt, reflective-free dark vest, utility pouch at hip' },
      { roleZh: '微醺胡同大叔', roleEn: 'Neighborhood Uncle', ageGender: '56yo East Asian man', facialTrait: '', wardrobe: 'loose pale-blue short-sleeve linen shirt, dark relaxed trousers, leather sandals' },
      { roleZh: '夜市炒粉小伙', roleEn: 'Wok Vendor', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'washed slate short-sleeve work tee, black canvas apron, sturdy forearms' },
      { roleZh: '冰粉摊阿姨', roleEn: 'Dessert Auntie', ageGender: '52yo East Asian woman', facialTrait: '', wardrobe: 'soft sage cotton blouse, light gingham-free apron, warm approachable smile' },
      { roleZh: '程序员夜宵党', roleEn: 'Night-Owl Coder', ageGender: '31yo East Asian man', facialTrait: '', wardrobe: 'faded navy graphic-free tee, dark joggers, black-rim glasses, relaxed slouch' },
      { roleZh: '驻唱吉他青年', roleEn: 'Busker', ageGender: '24yo East Asian man', facialTrait: '', wardrobe: 'open washed denim shirt over oatmeal tee, relaxed black jeans' },
      { roleZh: '下班女护士', roleEn: 'Off-Duty Nurse', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'soft cream cardigan over light tee, wide cotton pants, tired gentle smile' },
      { roleZh: '回收纸箱大爷', roleEn: 'Night Recycler', ageGender: '67yo East Asian man', facialTrait: '', wardrobe: 'faded gray short-sleeve shirt, dark worn trousers, cloth cap' }
    ]
  },
  {
    id: 'hospital_er_crew',
    category: 'lifelike',
    nameZh: '医院急诊室 / 医护与家属',
    nameEn: 'Hospital ER Staff & Families',
    taglineZh: '值班主治医、急诊护士、焦急家属、120 担架员，真实疲惫感',
    taglineEn: 'ER doctors, triage nurses, anxious family members & EMT crew with authentic fatigue',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'realistic Chinese public hospital emergency department casting, unglamorous authentic staff and waiting families',
    lightingSpec: 'clean clinical neutral studio daylight on light-gray seamless backdrop, truthful tired eyes',
    costumePalette: 'crisp white coats, muted teal/sky scrubs, everyday autumn jackets of waiting relatives',
    pitfallsZh: [
      '白大褂/同色洗手衣容易在多人镜头里跨人串脸，建议医护配家属混合编组并按需走 V4 首帧。',
      '胸牌不写小字乱码，听诊器简洁自然垂挂颈间。'
    ],
    pitfallsEn: [
      'Identical white coats risk face-bleed in multi-person shots; mix staff and civilian relatives or use V4.',
      'Keep ID badges text-free and stethoscopes draped simply.'
    ],
    seeds: [
      { roleZh: '急诊主治男医生', roleEn: 'ER Attending', ageGender: '41yo East Asian man', facialTrait: '', wardrobe: 'slightly creased white doctor coat over dark polo, stethoscope around neck' },
      { roleZh: '分诊台护士长', roleEn: 'Charge Nurse', ageGender: '38yo East Asian woman', facialTrait: '', wardrobe: 'muted sky-blue medical scrub set, hair secured neatly in bun, calm decisive gaze' },
      { roleZh: '熬夜规培女医生', roleEn: 'Resident Doctor', ageGender: '26yo East Asian woman', facialTrait: '', wardrobe: 'white coat over pale-teal scrubs, subtle under-eye fatigue, thin glasses' },
      { roleZh: '120 急救员', roleEn: 'Paramedic', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'navy high-mobility utility jacket without unreadable text, cargo trousers, boots' },
      { roleZh: '焦急年轻母亲', roleEn: 'Worried Mother', ageGender: '31yo East Asian woman', facialTrait: '', wardrobe: 'hastily thrown-on beige zip hoodie, dark leggings, holding folded jacket' },
      { roleZh: '陪护老伴大爷', roleEn: 'Elderly Spouse', ageGender: '70yo East Asian man', facialTrait: '', wardrobe: 'worn dark wool jacket, insulated thermos in hand, anxious creased brow' },
      { roleZh: '外科主任医师', roleEn: 'Chief Surgeon', ageGender: '54yo East Asian man', facialTrait: '', wardrobe: 'deep teal surgical scrubs, white coat unbuttoned, authoritative composed stance' },
      { roleZh: '药房女药师', roleEn: 'Pharmacist', ageGender: '34yo East Asian woman', facialTrait: '', wardrobe: 'neat white pharmacist coat over oatmeal sweater, dark slacks' },
      { roleZh: '医院护工阿姨', roleEn: 'Ward Caregiver', ageGender: '52yo East Asian woman', facialTrait: '', wardrobe: 'practical heather-gray vest over cotton long-sleeve, dark trousers, cloth shoes' },
      { roleZh: '轮椅陪护儿子', roleEn: 'Family Caregiver', ageGender: '37yo East Asian man', facialTrait: '', wardrobe: 'wrinkled olive field jacket, faded jeans, sneakers, tired concerned posture' },
      { roleZh: '检验科技师', roleEn: 'Lab Technician', ageGender: '29yo East Asian man', facialTrait: '', wardrobe: 'white lab coat over dark crew tee, rectangular glasses, neat short hair' },
      { roleZh: '保洁大叔', roleEn: 'Hospital Janitor', ageGender: '58yo East Asian man', facialTrait: '', wardrobe: 'faded slate-blue work jacket, dark trousers, non-slip rubber shoes' }
    ]
  },
  {
    id: 'retro_hk_cha_chaan_teng',
    category: 'lifelike',
    nameZh: '复古港风茶餐厅 / 90s 冰室',
    nameEn: '1990s Hong Kong Cha Chaan Teng',
    taglineZh: '90 年代港片伙计、奶茶师傅、街坊熟客、写字楼文员，胶片质感',
    taglineEn: '1990s Hong Kong cafe waiters, milk-tea masters, office clerks & neighborhood regulars',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic 1990s Hong Kong cinema casting, grounded vintage shirts knitwear and unpolished neighborhood charm',
    lightingSpec: 'warm neutral 35mm film studio key light on clean light-gray seamless backdrop',
    costumePalette: 'vintage ochre, faded denim, warm olive, crisp white waiter shirt, muted burgundy',
    pitfallsZh: [
      '避免做成廉价绿青霓虹 Cosplay，90 年代港风精髓在于剪裁略宽松的自然复古日常服与松弛体态。',
      '发式自然蓬松微油而不僵硬，严禁现代韩式空气刘海。'
    ],
    pitfallsEn: [
      'Avoid cheap neon-green cosplay; authentic 90s HK realism comes from relaxed vintage silhouettes and natural hair.',
      'Keep hairstyles grounded to the era—avoid modern K-pop bangs.'
    ],
    seeds: [
      { roleZh: '冰室水吧师傅', roleEn: 'Milk-Tea Master', ageGender: '51yo East Asian man', facialTrait: '', wardrobe: 'short-sleeve white button shirt with rolled cuffs, dark waist apron, watch on wrist' },
      { roleZh: '茶餐厅阿姐', roleEn: 'Cafe Waitress', ageGender: '45yo East Asian woman', facialTrait: '', wardrobe: 'muted yellow collared polo, dark apron with order pad pocket, practical perm' },
      { roleZh: '90s 中环女文员', roleEn: '90s Office Clerk', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'slightly oversized beige double-breasted blazer, white blouse, midi skirt' },
      { roleZh: '报摊阿伯', roleEn: 'Newsstand Uncle', ageGender: '66yo East Asian man', facialTrait: '', wardrobe: 'vintage pale-green short-sleeve shirt, loose pleated trousers, wire glasses' },
      { roleZh: '货运 van 仔司机', roleEn: 'Van Driver', ageGender: '34yo East Asian man', facialTrait: '', wardrobe: 'washed denim sleeveless vest over white cotton tee, relaxed jeans' },
      { roleZh: '九龙街坊师奶', roleEn: 'Local Housewife', ageGender: '49yo East Asian woman', facialTrait: '', wardrobe: 'soft terracotta short-sleeve knit top, loose dark trousers, woven shopping tote' },
      { roleZh: '年轻巡警便衣', roleEn: 'Off-Duty Constable', ageGender: '28yo East Asian man', facialTrait: '', wardrobe: 'faded olive bomber jacket, tucked white tee, high-waist straight jeans' },
      { roleZh: '烧腊斩料师傅', roleEn: 'Roast-Meat Chef', ageGender: '42yo East Asian man', facialTrait: '', wardrobe: 'white cotton undershirt, heavy dark butcher apron, sturdy relaxed build' },
      { roleZh: '唱片店女孩', roleEn: 'Record Shop Girl', ageGender: '22yo East Asian woman', facialTrait: '', wardrobe: 'vintage plaid overshirt, white tee, straight high-waist denim, natural wavy hair' },
      { roleZh: '西装保险经纪', roleEn: 'Insurance Agent', ageGender: '36yo East Asian man', facialTrait: '', wardrobe: 'relaxed 90s charcoal suit jacket, patterned subtle tie, slightly loosened collar' },
      { roleZh: '中学女生', roleEn: '90s Student', ageGender: '19yo East Asian woman', facialTrait: '', wardrobe: 'plain cream cardigan, dark pleated skirt, white ankle socks, neat bob' },
      { roleZh: '退休海员', roleEn: 'Retired Sailor', ageGender: '63yo East Asian man', facialTrait: '', wardrobe: 'faded navy striped knit shirt, khaki trousers, weathered tanned complexion' }
    ]
  },
  {
    id: 'sports_stadium_sideline',
    category: 'lifelike',
    nameZh: '体育赛场 / 教练裁判与观众',
    nameEn: 'Sports Arena, Coaches & Fans',
    taglineZh: '球场教练、裁判员、队医、球场摄影师与热血观众',
    taglineEn: 'Coaches, referees, athletic trainers, sideline photographers & authentic sports fans',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic sports documentary sideline casting, athletic postures and practical training apparel',
    lightingSpec: 'clear daylight studio key light preserving natural athletic complexion on neutral light-gray backdrop',
    costumePalette: 'team navy, muted crimson, heather gray, matte black technical fabrics, bone white',
    pitfallsZh: [
      '球衣严禁印乱码号码与英文赞助商标，保持干净色块拼接运动服。',
      '皮肤出汗感切忌做成满脸反光油膜，保持健康哑光微汗质感。'
    ],
    pitfallsEn: [
      'Avoid garbled jersey numbers or fake sponsor text; stick to clean color-block athletic wear.',
      'Avoid glossy oily sweat coating; keep athletic skin naturally matte and textured.'
    ],
    seeds: [
      { roleZh: '资深主教练', roleEn: 'Head Coach', ageGender: '54yo East Asian man', facialTrait: '', wardrobe: 'navy half-zip training pullover, dark athletic pants, stopwatch lanyard' },
      { roleZh: '体能康复师', roleEn: 'Athletic Trainer', ageGender: '31yo East Asian woman', facialTrait: '', wardrobe: 'charcoal breathable polo, technical joggers, compact medical kit waist pack' },
      { roleZh: '场边主裁判', roleEn: 'Referee', ageGender: '42yo East Asian man', facialTrait: '', wardrobe: 'clean black and dark-gray collared referee jersey, athletic shorts, trainers' },
      { roleZh: '田径女队员', roleEn: 'Track Athlete', ageGender: '22yo East Asian woman', facialTrait: '', wardrobe: 'muted crimson zip warm-up jacket, dark running shorts, ponytail, athletic build' },
      { roleZh: '篮球替补中锋', roleEn: 'Basketball Forward', ageGender: '24yo Black man', facialTrait: '', wardrobe: 'heather-gray sleeveless warm-up top over white tee, dark basketball shorts' },
      { roleZh: '赛场摄影记者', roleEn: 'Sports Photographer', ageGender: '36yo East Asian man', facialTrait: '', wardrobe: 'olive utility vest over black tee, cargo pants, padded camera harness' },
      { roleZh: '热情看台大叔', roleEn: 'Dedicated Fan', ageGender: '48yo East Asian man', facialTrait: '', wardrobe: 'navy casual windbreaker, team-colored plain knit scarf, jeans' },
      { roleZh: '啦啦队编导', roleEn: 'Routine Coach', ageGender: '29yo East Asian woman', facialTrait: '', wardrobe: 'cream cropped athletic sweatshirt, dark leggings, clean sneakers' },
      { roleZh: '青训门将', roleEn: 'Youth Goalkeeper', ageGender: '20yo East Asian man', facialTrait: '', wardrobe: 'muted teal long-sleeve training jersey, athletic pants, agile stance' },
      { roleZh: '转播解说助理', roleEn: 'Broadcast Runner', ageGender: '25yo East Asian woman', facialTrait: '', wardrobe: 'slate-gray hoodie, dark utility trousers, headset draped around neck' },
      { roleZh: '球场安保队长', roleEn: 'Venue Security', ageGender: '45yo East Asian man', facialTrait: '', wardrobe: 'matte dark charcoal utility jacket, sturdy work trousers, composed alert stance' },
      { roleZh: '陪赛家长妈妈', roleEn: 'Sports Mom', ageGender: '43yo East Asian woman', facialTrait: '', wardrobe: 'light khaki windbreaker, striped tee, crossbody tote, warm supportive smile' }
    ]
  },
  {
    id: 'courtroom_legal_drama',
    category: 'lifelike',
    nameZh: '律政庭审 / 法庭群像',
    nameEn: 'Courtroom & Legal Ensemble',
    taglineZh: '庭审律师、书记员、法警、旁听家属、专家证人与记者',
    taglineEn: 'Trial attorneys, court clerks, bailiffs, expert witnesses, reporters & gallery onlookers',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'grounded legal courtroom drama casting, restrained formal tailoring and authentic human weight',
    lightingSpec: 'balanced neutral studio key light with crisp fabric modeling on clean light-gray seamless backdrop',
    costumePalette: 'deep charcoal, muted navy, ivory, taupe wool, understated earth tones',
    pitfallsZh: [
      '法庭法袍/同款黑西装多人同框极易混淆，优先用 V4 首帧锁定控辩审站位再进视频。',
      '旁听席与证人衣着务必回归普通市民日常材质，与专业法律人形成对比。'
    ],
    pitfallsEn: [
      'Identical robes and dark suits risk identity swaps; compose courtroom blocking via V4 first.',
      'Contrast formal counsel attire with grounded everyday clothes for witnesses and gallery observers.'
    ],
    seeds: [
      { roleZh: '资深审判长', roleEn: 'Presiding Judge', ageGender: '55yo East Asian man', facialTrait: '', wardrobe: 'structured dark charcoal formal robe-style coat over crisp white collar, calm gravity' },
      { roleZh: '公诉女检察官', roleEn: 'Prosecutor', ageGender: '36yo East Asian woman', facialTrait: '', wardrobe: 'tailored midnight-navy suit jacket, white collared blouse, dark trousers, neat bun' },
      { roleZh: '资深辩护律师', roleEn: 'Defense Attorney', ageGender: '47yo East Asian man', facialTrait: '', wardrobe: 'charcoal wool suit, pale blue shirt, slate silk tie, leather document folio' },
      { roleZh: '年轻书记员', roleEn: 'Court Clerk', ageGender: '25yo East Asian woman', facialTrait: '', wardrobe: 'neat dark blazer, ivory blouse, glasses, quiet attentive posture' },
      { roleZh: '医学专家证人', roleEn: 'Expert Witness', ageGender: '59yo East Asian man', facialTrait: '', wardrobe: 'brown herringbone tweed jacket, gray knit vest, white shirt, scholarly demeanor' },
      { roleZh: '当事人维权母亲', roleEn: 'Plaintiff Mother', ageGender: '49yo East Asian woman', facialTrait: '', wardrobe: 'washed slate zip jacket over muted knit top, dark trousers, resolute weary eyes' },
      { roleZh: '法警值勤员', roleEn: 'Court Bailiff', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'crisp dark navy plain service tunic without unreadable patches, upright stance' },
      { roleZh: '实习律助', roleEn: 'Junior Associate', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'slightly crisp dark blue suit, white shirt, narrow dark tie, carrying binder' },
      { roleZh: '法制频道女记者', roleEn: 'Court Reporter', ageGender: '31yo East Asian woman', facialTrait: '', wardrobe: 'camel wool coat over black turtleneck, slim shoulder bag' },
      { roleZh: '旁听退休老工友', roleEn: 'Gallery Supporter', ageGender: '64yo East Asian man', facialTrait: '', wardrobe: 'clean dark gray cotton mandarin jacket, dark slacks, honest weathered face' },
      { roleZh: '公司法务代表', roleEn: 'Corporate Counsel', ageGender: '40yo East Asian woman', facialTrait: '', wardrobe: 'taupe tailored blazer, ivory shell top, sharp composed gaze' },
      { roleZh: '速记陪审观察员', roleEn: 'Lay Assessor', ageGender: '51yo East Asian woman', facialTrait: '', wardrobe: 'muted burgundy knit cardigan, black trousers, thoughtful steady posture' }
    ]
  },
  {
    id: 'unfiltered_campus_life',
    category: 'lifelike',
    nameZh: '无滤镜真实校园 / 高中大学',
    nameEn: 'Unfiltered Real Campus',
    taglineZh: '素颜高中生、宿管阿姨、教导主任、食堂师傅，零偶像滤镜',
    taglineEn: 'Zero-filter real high school & college students, dorm aunties, teachers & canteen staff',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'documentary-grade unfiltered Chinese high school and university campus casting, natural unretouched faces',
    lightingSpec: 'honest overcast natural daylight on neutral light-gray seamless backdrop, zero beauty filter',
    costumePalette: 'loose athletic school tracksuits, practical hoodies, casual teacher knitwear',
    pitfallsZh: [
      '严禁给学生化浓妆或加磨皮高光，必须保留黑框眼镜、自然发际线、略宽松棉质校服。',
      '校服严禁印乱码校徽汉字。'
    ],
    pitfallsEn: [
      'Strictly zero heavy makeup or beauty smoothing; keep real glasses, loose cotton tracksuits, and natural hairlines.',
      'Keep school tracksuits free of garbled emblem text.'
    ],
    seeds: [
      { roleZh: '理科班眼镜男生', roleEn: 'Science Student', ageGender: '18yo East Asian man', facialTrait: '', wardrobe: 'loose navy-and-white cotton school tracksuit jacket, dark athletic pants, black glasses' },
      { roleZh: '马尾辫语文课代表', roleEn: 'Class Rep', ageGender: '18yo East Asian woman', facialTrait: '', wardrobe: 'relaxed light-blue and white cotton tracksuit, high practical ponytail, canvas sneakers' },
      { roleZh: '严厉数学班主任', roleEn: 'Math Teacher', ageGender: '46yo East Asian man', facialTrait: '', wardrobe: 'dark gray zip cardigan over plaid shirt, pleated trousers, chalk-free clean hands' },
      { roleZh: '宿舍宿管阿姨', roleEn: 'Dorm Supervisor', ageGender: '57yo East Asian woman', facialTrait: '', wardrobe: 'warm wine-red quilted vest over cotton sweater, key ring at waist' },
      { roleZh: '微胖搞笑同桌', roleEn: 'Classmate Buddy', ageGender: '18yo East Asian man', facialTrait: '', wardrobe: 'heather-gray hoodie under unzipped navy school jacket, sneakers' },
      { roleZh: '美术特长女生', roleEn: 'Art Track Student', ageGender: '19yo East Asian woman', facialTrait: '', wardrobe: 'oversized oatmeal knit sweater, dark straight jeans, charcoal tote' },
      { roleZh: '学校保安大叔', roleEn: 'Gate Guard', ageGender: '53yo East Asian man', facialTrait: '', wardrobe: 'plain dark blue guard jacket, practical trousers, calm friendly demeanor' },
      { roleZh: '年轻英语女老师', roleEn: 'English Teacher', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'soft sage trench coat, ivory blouse, dark ankle pants, warm smile' },
      { roleZh: '图书馆管理员', roleEn: 'School Librarian', ageGender: '50yo East Asian woman', facialTrait: '', wardrobe: 'muted brown cardigan, cream shirt, reading glasses on cord' },
      { roleZh: '体育生短跑男生', roleEn: 'Track Student', ageGender: '19yo East Asian man', facialTrait: '', wardrobe: 'dark green windbreaker, athletic joggers, buzz cut, sun-tanned skin' },
      { roleZh: '校门口文具店老板', roleEn: 'Stationery Owner', ageGender: '44yo East Asian man', facialTrait: '', wardrobe: 'faded khaki utility vest over striped long-sleeve tee, casual pants' },
      { roleZh: '大学研究生助教', roleEn: 'Grad TA', ageGender: '24yo East Asian man', facialTrait: '', wardrobe: 'washed black overshirt, white tee, dark jeans, carrying plain notebook' }
    ]
  },
  {
    id: 'rural_heritage_village',
    category: 'lifelike',
    nameZh: '乡土纪实 / 非遗乡村群像',
    nameEn: 'Rural Heritage & Village Folk',
    taglineZh: '种茶阿叔、竹编老伯、返乡农创青年、乡村女医生，泥土呼吸感',
    taglineEn: 'Tea farmers, bamboo weavers, returning rural youth & village doctors with earthy honesty',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic contemporary Chinese countryside documentary casting, sun-weathered real faces and practical garments',
    lightingSpec: 'warm natural overcast daylight showing true sun-tanned texture on neutral light-gray seamless backdrop',
    costumePalette: 'faded indigo, earthy khaki, sun-washed olive, coarse cotton, warm brown',
    pitfallsZh: [
      '严禁刻意丑化破烂衣衫，当代乡土应呈现干净朴素、带劳作痕迹的真实生活装束。',
      '避免高饱和影楼民族风，还原棉麻与褪色工装的自然质感。'
    ],
    pitfallsEn: [
      'Avoid exaggerated poverty caricatures; depict clean, honest contemporary working clothes with realistic wear.',
      'Skip oversaturated tourist costumes in favor of sun-washed cotton, indigo, and practical utility layers.'
    ],
    seeds: [
      { roleZh: '竹编非遗老师傅', roleEn: 'Bamboo Weaver', ageGender: '71yo East Asian man', facialTrait: '', wardrobe: 'faded indigo cotton button shirt, dark loose trousers, deeply weathered smiling eyes' },
      { roleZh: '采茶女农', roleEn: 'Tea Harvester', ageGender: '48yo East Asian woman', facialTrait: '', wardrobe: 'practical pale-blue long-sleeve cotton blouse, cloth sleeve protectors, neat headscarf' },
      { roleZh: '返乡电商青年', roleEn: 'Rural Entrepreneur', ageGender: '28yo East Asian man', facialTrait: '', wardrobe: 'khaki canvas work jacket over white tee, dark jeans, sturdy hiking shoes' },
      { roleZh: '乡村卫生所女医生', roleEn: 'Village Doctor', ageGender: '37yo East Asian woman', facialTrait: '', wardrobe: 'clean white coat over warm knitted cardigan, dark trousers, canvas medical bag' },
      { roleZh: '果园种植大叔', roleEn: 'Orchard Farmer', ageGender: '55yo East Asian man', facialTrait: '', wardrobe: 'sun-washed olive work shirt, dark durable pants, rubber-soled shoes' },
      { roleZh: '村口小卖部阿姨', roleEn: 'Village Grocer', ageGender: '53yo East Asian woman', facialTrait: '', wardrobe: 'muted plum cotton cardigan, dark apron, warm candid posture' },
      { roleZh: '农机维修师傅', roleEn: 'Tractor Mechanic', ageGender: '41yo East Asian man', facialTrait: '', wardrobe: 'charcoal canvas work overalls over gray tee, calloused hands' },
      { roleZh: '支教女大学生', roleEn: 'Volunteer Teacher', ageGender: '23yo East Asian woman', facialTrait: '', wardrobe: 'soft denim jacket, cream knit top, corduroy pants, canvas backpack' },
      { roleZh: '赶集养蜂老伯', roleEn: 'Beekeeper', ageGender: '64yo East Asian man', facialTrait: '', wardrobe: 'faded beige utility vest over plaid shirt, wide-brimmed straw hat held at side' },
      { roleZh: '农家乐女掌勺', roleEn: 'Farmhouse Cook', ageGender: '45yo East Asian woman', facialTrait: '', wardrobe: 'clean navy short-sleeve shirt, dark cotton apron, cheerful sturdy build' },
      { roleZh: '乡镇邮递员', roleEn: 'Rural Postman', ageGender: '34yo East Asian man', facialTrait: '', wardrobe: 'matte forest-green utility jacket without unreadable text, khaki trousers, satchel' },
      { roleZh: '刺绣老阿婆', roleEn: 'Elder Embroiderer', ageGender: '74yo East Asian woman', facialTrait: '', wardrobe: 'deep navy side-button cotton jacket, silver hair pinned neatly, gentle dignity' }
    ]
  },
  {
    id: 'international_airport_hub',
    category: 'lifelike',
    nameZh: '跨国机场 / 多族裔商旅人群',
    nameEn: 'International Airport & Travelers',
    taglineZh: '多族裔商旅、空乘地勤、留学家长、安检员与背包客',
    taglineEn: 'Multi-ethnic business travelers, flight crew, backpackers & airport ground staff',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic international airport terminal casting, diverse multi-ethnic travelers and aviation ground staff',
    lightingSpec: 'clean neutral architectural daylight on light-gray seamless backdrop, realistic multi-ethnic skin tones',
    costumePalette: 'travel navy, camel trench, heather knit, matte black luggage straps, crisp aviation slate',
    pitfallsZh: [
      '跨国多族裔同表务必逐格写清族裔与年龄，防止全表自动收敛成单一东亚脸。',
      '登机牌/行李条不写细小乱码文字。'
    ],
    pitfallsEn: [
      'Explicitly vary ethnicity and age per slot so the model does not collapse everyone into a single demographic.',
      'Avoid unreadable micro-text on boarding passes or luggage tags.'
    ],
    seeds: [
      { roleZh: '跨国商旅女高管', roleEn: 'Global Executive', ageGender: '41yo East Asian woman', facialTrait: '', wardrobe: 'camel wool wrap coat over charcoal knit, slim travel tote, poised relaxed stride' },
      { roleZh: '欧洲商务男旅客', roleEn: 'European Traveler', ageGender: '46yo Caucasian man', facialTrait: '', wardrobe: 'navy unstructured travel blazer, pale blue shirt, dark chinos, leather weekender strap' },
      { roleZh: '资深客舱乘务长', roleEn: 'Senior Flight Crew', ageGender: '34yo East Asian woman', facialTrait: '', wardrobe: 'crisp slate-navy tailored aviation jacket with subtle silk scarf, neat chignon' },
      { roleZh: '印度籍软件架构师', roleEn: 'Tech Consultant', ageGender: '35yo South Asian man', facialTrait: '', wardrobe: 'charcoal quarter-zip merino sweater, collared shirt, dark trousers, laptop backpack' },
      { roleZh: '北欧年轻背包客', roleEn: 'Backpacker', ageGender: '24yo Caucasian woman', facialTrait: '', wardrobe: 'olive lightweight packable jacket, heather tee, durable travel pants' },
      { roleZh: '非裔爵士乐手旅客', roleEn: 'Touring Musician', ageGender: '38yo Black man', facialTrait: '', wardrobe: 'warm tan suede-textured overshirt, black tee, relaxed trousers, knit cap' },
      { roleZh: '探亲银发夫妻(夫)', roleEn: 'Visiting Grandpa', ageGender: '68yo East Asian man', facialTrait: '', wardrobe: 'practical sand zip jacket, striped polo, comfortable walking shoes, neck-pouch hidden' },
      { roleZh: '探亲银发夫妻(妻)', roleEn: 'Visiting Grandma', ageGender: '65yo East Asian woman', facialTrait: '', wardrobe: 'soft mauve lightweight down vest over cream blouse, dark trousers' },
      { roleZh: '拉美裔空乘员', roleEn: 'Cabin Attendant', ageGender: '29yo Latina woman', facialTrait: '', wardrobe: 'clean burgundy tailored flight waistcoat over ivory shirt, dark skirt' },
      { roleZh: '机场机务地勤', roleEn: 'Ground Engineer', ageGender: '33yo East Asian man', facialTrait: '', wardrobe: 'matte charcoal technical work jacket, utility trousers, ear-defenders tucked at hip' },
      { roleZh: '留学生男生', roleEn: 'Exchange Student', ageGender: '21yo East Asian man', facialTrait: '', wardrobe: 'relaxed heather-gray hoodie, black puffer vest, wide jeans, sneakers' },
      { roleZh: '机场免税店顾问', roleEn: 'Duty-Free Advisor', ageGender: '27yo East Asian woman', facialTrait: '', wardrobe: 'minimalist black tailored sheath dress, understated pearl studs, polite smile' }
    ]
  },
  {
    id: 'livehouse_indie_night',
    category: 'lifelike',
    nameZh: 'Livehouse / 独立音乐夜场',
    nameEn: 'Livehouse & Indie Night Crowd',
    taglineZh: '调音师、酒保、独立乐迷、门卫大哥，有松弛酷感无油腻夜店味',
    taglineEn: 'Sound engineers, bartenders, indie music fans & venue staff with gritty effortless cool',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'authentic underground indie livehouse casting, real music lovers and venue staff without cheesy nightclub glam',
    lightingSpec: 'clean neutral studio key light showing natural complexion and matte denim/leather textures on light-gray backdrop',
    costumePalette: 'washed black, faded indigo, vintage olive, charcoal flannel, worn leather',
    pitfallsZh: [
      '母表保持中性棚拍光线，切勿把红蓝夜场霓虹直接打进角色卡里（会导致下游换场时人脸永久染色）。',
      '乐队 T 恤禁止印复杂人物头像或乱码英文团名。'
    ],
    pitfallsEn: [
      'Keep the casting sheet in neutral lighting—never bake red/blue club neon onto character cards.',
      'Keep band tees free of printed faces or garbled text.'
    ],
    seeds: [
      { roleZh: '现场调音师', roleEn: 'FOH Sound Tech', ageGender: '36yo East Asian man', facialTrait: '', wardrobe: 'washed black utility shirt, dark work trousers, studio headphones around neck' },
      { roleZh: '吧台调酒师', roleEn: 'Venue Bartender', ageGender: '30yo East Asian woman', facialTrait: '', wardrobe: 'matte black waxed-canvas apron over charcoal tee, rolled sleeves, silver ring' },
      { roleZh: '独立摇滚乐迷女', roleEn: 'Indie Rock Fan', ageGender: '24yo East Asian woman', facialTrait: '', wardrobe: 'worn matte-black leather jacket, plain off-white tee, dark straight jeans, boots' },
      { roleZh: '后朋克乐迷男', roleEn: 'Post-Punk Fan', ageGender: '26yo East Asian man', facialTrait: '', wardrobe: 'charcoal oversized wool cardigan, dark tee, wide black trousers, glasses' },
      { roleZh: '场馆检票大哥', roleEn: 'Door Staff', ageGender: '42yo East Asian man', facialTrait: '', wardrobe: 'heavy black zip hoodie, dark cargo pants, sturdy build, calm steady eyes' },
      { roleZh: '周边摊位女孩', roleEn: 'Merch Table Staff', ageGender: '22yo East Asian woman', facialTrait: '', wardrobe: 'faded olive corduroy overshirt, striped long-sleeve tee, corduroy skirt' },
      { roleZh: '巡演经纪人', roleEn: 'Tour Manager', ageGender: '38yo East Asian man', facialTrait: '', wardrobe: 'weathered canvas chore coat, gray hoodie, worn jeans, canvas tote' },
      { roleZh: '独立音乐摄影师', roleEn: 'Gig Photographer', ageGender: '29yo East Asian woman', facialTrait: '', wardrobe: 'dark denim jumpsuit, matte utility belt pouch, tucked hair' },
      { roleZh: '老牌唱片收藏家', roleEn: 'Vinyl Collector', ageGender: '51yo East Asian man', facialTrait: '', wardrobe: 'brown suede-finish jacket, charcoal turtleneck, salt-and-pepper beard' },
      { roleZh: '合成器发烧友', roleEn: 'Synth Enthusiast', ageGender: '27yo East Asian man', facialTrait: '', wardrobe: 'slate-blue work shirt, cream tee, relaxed khaki trousers, knit beanie' },
      { roleZh: '爵士女听众', roleEn: 'Jazz Regular', ageGender: '34yo East Asian woman', facialTrait: '', wardrobe: 'deep burgundy knit top, tailored charcoal wide pants, natural wavy hair' },
      { roleZh: '音响搬运技师', roleEn: 'Roadie Tech', ageGender: '32yo East Asian man', facialTrait: '', wardrobe: 'faded gray heavyweight tee, dark utility pants, sturdy work boots' }
    ]
  },
  {
    id: 'rescue_field_expedition',
    category: 'lifelike',
    nameZh: '应急救援 / 野外地质科考',
    nameEn: 'Rescue & Field Expedition Team',
    taglineZh: '蓝天风格救援队员、野外气象员、向导、医疗后勤，硬核写实',
    taglineEn: 'Search-and-rescue responders, field meteorologists, mountain guides & field medics',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'authentic outdoor search-and-rescue and geological expedition casting, rugged matte technical outerwear',
    lightingSpec: 'clear neutral studio daylight preserving weathered skin texture and technical fabric weave on light-gray backdrop',
    costumePalette: 'muted rescue orange, matte slate blue, field khaki, olive drab, charcoal fleece',
    pitfallsZh: [
      '多人穿同款橙色/藏蓝冲锋衣极易串脸，务必拉开抓绒、背心、软壳与配色层级，并按需走 V4 首帧。',
      '头盔与护目镜勿遮挡全脸，保持角色卡正面面部 100% 清晰可见。'
    ],
    pitfallsEn: [
      'Identical orange shells risk face confusion; vary fleece, vests, softshells, and muted earth/navy tones.',
      'Keep faces 100% unobstructed—no visors or full-face helmets on casting cards.'
    ],
    seeds: [
      { roleZh: '搜救队队长', roleEn: 'Rescue Lead', ageGender: '43yo East Asian man', facialTrait: '', wardrobe: 'muted burnt-orange matte hardshell jacket unbuttoned over charcoal fleece, rugged pants' },
      { roleZh: '野外气象女工程师', roleEn: 'Field Meteorologist', ageGender: '32yo East Asian woman', facialTrait: '', wardrobe: 'slate-blue technical softshell jacket, khaki trekking trousers, waterproof boots' },
      { roleZh: '高原向导大叔', roleEn: 'Mountain Guide', ageGender: '51yo East Asian man', facialTrait: '', wardrobe: 'weathered olive field parka, wool knit cap, sun-weathered calm complexion' },
      { roleZh: '战地/野外女医官', roleEn: 'Expedition Medic', ageGender: '35yo East Asian woman', facialTrait: '', wardrobe: 'matte charcoal utility vest over pale gray thermal top, sturdy cargo pants' },
      { roleZh: '无人机飞手', roleEn: 'Drone Operator', ageGender: '27yo East Asian man', facialTrait: '', wardrobe: 'sand multipocket field jacket, dark technical pants, baseball-style plain cap' },
      { roleZh: '地质钻探技师', roleEn: 'Drilling Tech', ageGender: '39yo East Asian man', facialTrait: '', wardrobe: 'dark navy heavy canvas work jacket, faded work trousers, rugged lace-up boots' },
      { roleZh: '通信中继保障员', roleEn: 'Comms Specialist', ageGender: '29yo East Asian woman', facialTrait: '', wardrobe: 'deep forest-green fleece jacket, dark outdoor pants, braided hair' },
      { roleZh: '后勤补给司机', roleEn: 'Supply Driver', ageGender: '47yo East Asian man', facialTrait: '', wardrobe: 'worn brown quilted canvas vest over flannel shirt, durable jeans' },
      { roleZh: '冰川科考博士', roleEn: 'Glaciologist', ageGender: '36yo East Asian man', facialTrait: '', wardrobe: 'muted burgundy insulated down jacket, charcoal trekking pants, thin glasses' },
      { roleZh: '野生动物生态员', roleEn: 'Field Ecologist', ageGender: '30yo East Asian woman', facialTrait: '', wardrobe: 'stone-khaki breathable field shirt, olive utility trousers, binoculars strap' },
      { roleZh: '老地质总工', roleEn: 'Chief Geologist', ageGender: '61yo East Asian man', facialTrait: '', wardrobe: 'faded tan field vest over slate collared shirt, silver-streaked hair' },
      { roleZh: '绳索救援年轻队员', roleEn: 'Rope Rescuer', ageGender: '24yo East Asian man', facialTrait: '', wardrobe: 'matte dark-blue technical pullover, reinforced climbing trousers, athletic build' }
    ]
  },
  {
    id: 'cantonese_kitchen_brigade',
    category: 'lifelike',
    nameZh: '粤菜酒楼后厨 / 烟火厨师班底',
    nameEn: 'Cantonese Kitchen Brigade',
    taglineZh: '行政总厨、炒锅大佬、切配砧板、点心阿姨、传菜小哥',
    taglineEn: 'Head chef, wok masters, prep cooks, dim-sum aunties & food runners in grounded kitchen whites',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v4_firstframe_i2va',
    sceneAnchor: 'authentic Cantonese restaurant kitchen brigade casting, realistic chefs and kitchen staff with natural posture',
    lightingSpec: 'clean neutral studio daylight preserving fabric creases and natural skin texture on light-gray backdrop',
    costumePalette: 'crisp kitchen white, dark slate aprons, subtle houndstooth trousers, navy prep tees',
    pitfallsZh: [
      '全员白厨师服极易触发同装串脸，必须通过围裙色差、领巾、帽型、年龄与体态拉开差异，多人同框优先 V4。',
      '厨房出汗感保持半哑光真实肤质，严禁满脸油亮反光。'
    ],
    pitfallsEn: [
      'Uniform white chef coats risk cross-bleed; differentiate via apron tones, caps, age, and build, and prefer V4.',
      'Avoid glossy oily sweat coating; keep skin semi-matte and natural.'
    ],
    seeds: [
      { roleZh: '行政总厨大佬', roleEn: 'Executive Chef', ageGender: '54yo East Asian man', facialTrait: '', wardrobe: 'crisp white double-breasted chef coat, subtle black trim, authoritative warm gaze' },
      { roleZh: '头锅爆炒师傅', roleEn: 'Lead Wok Chef', ageGender: '41yo East Asian man', facialTrait: '', wardrobe: 'short-sleeve white kitchen shirt, dark slate waist apron, towel tucked at belt' },
      { roleZh: '早茶点心阿姨', roleEn: 'Dim Sum Auntie', ageGender: '51yo East Asian woman', facialTrait: '', wardrobe: 'white cotton chef jacket, pale blue apron, neat hairnet-free cloth cap' },
      { roleZh: '砧板切配师傅', roleEn: 'Prep Butcher', ageGender: '35yo East Asian man', facialTrait: '', wardrobe: 'navy breathable kitchen tee, heavy charcoal bib apron, rolled sleeves' },
      { roleZh: '烧味明炉师傅', roleEn: 'Roast Master', ageGender: '47yo East Asian man', facialTrait: '', wardrobe: 'off-white collarless chef top, warm brown canvas apron, steady weathered build' },
      { roleZh: '海鲜池阿叔', roleEn: 'Seafood Keeper', ageGender: '59yo East Asian man', facialTrait: '', wardrobe: 'faded gray short-sleeve work shirt, dark waterproof apron, rubber boots' },
      { roleZh: '年轻学徒小伙', roleEn: 'Kitchen Apprentice', ageGender: '20yo East Asian man', facialTrait: '', wardrobe: 'plain white short-sleeve kitchen coat, black apron, eager attentive posture' },
      { roleZh: '甜品糖水女厨', roleEn: 'Pastry & Dessert Cook', ageGender: '28yo East Asian woman', facialTrait: '', wardrobe: 'cream linen-style chef jacket, olive waist apron, clean low bun' },
      { roleZh: '酒楼传菜领班', roleEn: 'Food Runner Lead', ageGender: '31yo East Asian man', facialTrait: '', wardrobe: 'neat dark maroon waistcoat over white shirt, black trousers' },
      { roleZh: '大厅点菜部长', roleEn: 'Floor Captain', ageGender: '39yo East Asian woman', facialTrait: '', wardrobe: 'tailored dark navy vest, ivory blouse, dark slacks, hospitable poised smile' },
      { roleZh: '洗碗后勤阿婆', roleEn: 'Dishwasher', ageGender: '62yo East Asian woman', facialTrait: '', wardrobe: 'practical slate-blue cotton shirt, dark waterproof apron, sturdy cloth shoes' },
      { roleZh: '采购验收经理', roleEn: 'Supply Buyer', ageGender: '44yo East Asian man', facialTrait: '', wardrobe: 'khaki utility jacket over polo shirt, carrying plain clipboard' }
    ]
  },
  {
    id: 'silver_generation_seniors',
    category: 'lifelike',
    nameZh: '65–85 岁银发群像 / 真实长辈',
    nameEn: 'Silver Generation Seniors (65–85)',
    taglineZh: '真实老年斑、法令纹、银发与从容眼神，彻底告别“嫩皮假白发”',
    taglineEn: 'Authentic 65-85 seniors with real wrinkles, silver hair & dignified poise—zero young-face wigs',
    recommendedLayout: 'grid_2x6',
    recommendedDispatch: 'v3_ref2va',
    sceneAnchor: 'dignified documentary-grade Chinese elderly community casting aged 65 to 85, authentic aging skin and graceful everyday attire',
    lightingSpec: 'soft flattering natural daylight honoring fine wrinkles, age spots and silver hair strands on neutral light-gray backdrop',
    costumePalette: 'warm oatmeal, soft burgundy, muted navy, classic linen beige, gentle sage',
    pitfallsZh: [
      'AI 最易画出“30 岁磨皮光滑脸 + 染白假发”的假老人：必须逐格锁定真实皱纹、松弛下颌与老年体态。',
      '保持从容温和的阳光气质，严禁无端苦情或病态暗沉打光。'
    ],
    pitfallsEn: [
      'Avoid the "30-year-old smooth face with white wig" trap: lock authentic wrinkles, neck creases, and natural senior posture.',
      'Maintain warm dignified daylight rather than bleak or overly dramatic shadows.'
    ],
    seeds: [
      { roleZh: '棋牌室儒雅爷爷', roleEn: 'Chess Grandpa', ageGender: '74yo East Asian man', facialTrait: 'deep laugh lines, soft jowls, thinning silver hair, gentle twinkling eyes', wardrobe: 'sand cotton Mandarin-collar jacket, cream knit vest, dark trousers' },
      { roleZh: '合唱团银发奶奶', roleEn: 'Choir Grandma', ageGender: '71yo East Asian woman', facialTrait: 'natural crow-feet wrinkles, soft cheeks, neat short silver-gray curls', wardrobe: 'soft burgundy wool cardigan, ivory silk scarf, comfortable dark slacks' },
      { roleZh: '老中医退休大夫', roleEn: 'Retired Physician', ageGender: '79yo East Asian man', facialTrait: 'refined gaunt features, age spots, white eyebrows, calm scholarly gaze', wardrobe: 'charcoal linen Tang-style buttoned coat, dark trousers, wireframe spectacles' },
      { roleZh: '公园跳舞阿姨', roleEn: 'Park Dancer', ageGender: '67yo East Asian woman', facialTrait: 'warm sun-kissed smile folds, lively eyes, salt-and-pepper bob', wardrobe: 'sage breathable knit zip jacket, off-white cotton tee, relaxed athletic pants' },
      { roleZh: '胡同修表老伯', roleEn: 'Veteran Craftsman', ageGender: '81yo East Asian man', facialTrait: 'deeply etched forehead creases, weathered tanned skin, steady observant eyes', wardrobe: 'faded navy wool vest over plaid flannel shirt, dark pleated trousers' },
      { roleZh: '慈祥外婆', roleEn: 'Warm Grandmother', ageGender: '77yo East Asian woman', facialTrait: 'soft natural wrinkles, silver hair pinned in low bun, gentle comforting smile', wardrobe: 'warm oatmeal quilted cotton jacket, muted floral-free blouse, cloth shoes' },
      { roleZh: '退休老火车司机', roleEn: 'Retired Railman', ageGender: '73yo East Asian man', facialTrait: 'broad weathered square jaw, thick silver-streaked brows, sturdy posture', wardrobe: 'classic dark navy cotton zip jacket, pale blue collared shirt, khakis' },
      { roleZh: '书法班女教授', roleEn: 'Retired Professor', ageGender: '69yo East Asian woman', facialTrait: 'graceful fine lines, oval face, sleek silver-streaked hair, thin glasses', wardrobe: 'muted camel cashmere shawl over charcoal knit dress, calm poise' },
      { roleZh: '花鸟市场老顽童', roleEn: 'Bird-Market Elder', ageGender: '76yo East Asian man', facialTrait: 'cheerful crinkled eyes, slight double chin, cropped white hair', wardrobe: 'olive lightweight multipocket utility vest over white polo, relaxed pants' },
      { roleZh: '社区图书室义工', roleEn: 'Library Volunteer', ageGender: '66yo East Asian woman', facialTrait: 'natural nasolabial folds, warm intelligent gaze, tidy shoulder-length gray hair', wardrobe: 'dusty-blue linen shirt, beige cardigan, dark ankle trousers' },
      { roleZh: '老海员爷爷', roleEn: 'Retired Mariner', ageGender: '83yo East Asian man', facialTrait: 'deeply tanned weathered lines, white trimmed mustache, quiet stoic warmth', wardrobe: 'heavy charcoal knit fisherman sweater, faded corduroy trousers' },
      { roleZh: '菜场精明阿婆', roleEn: 'Market Grandma', ageGender: '72yo East Asian woman', facialTrait: 'expressive sharp kind eyes, natural cheek creases, short neat gray hair', wardrobe: 'muted brown patterned-free cotton jacket, practical dark trousers, woven bag' }
    ]
  }
]

export const EXTRAS_GENRE_PRESETS: readonly ExtrasGenrePreset[] = COMPACT_PRESETS.map((spec) => ({
  id: spec.id,
  category: spec.category,
  nameZh: spec.nameZh,
  nameEn: spec.nameEn,
  taglineZh: spec.taglineZh,
  taglineEn: spec.taglineEn,
  recommendedLayout: spec.recommendedLayout,
  recommendedDispatch: spec.recommendedDispatch,
  recommendedModel: spec.recommendedModel ?? 'h3_image',
  sceneAnchor: spec.sceneAnchor,
  lightingSpec: spec.lightingSpec,
  costumePalette: spec.costumePalette,
  pitfallsZh: spec.pitfallsZh,
  pitfallsEn: spec.pitfallsEn,
  roster: expandRoster(spec.seeds, spec.recommendedLayout)
}))

export function getExtrasPresetById(id: string): ExtrasGenrePreset {
  return EXTRAS_GENRE_PRESETS.find((p) => p.id === id) || EXTRAS_GENRE_PRESETS[0]
}
