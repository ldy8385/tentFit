// 텐트와 브랜드의 한글 이름(소유자 요청 2026-12-28). 목록 카드에 작게 보이고 검색에 씁니다.
// ⚠️ 한국 공식 몰·판매처·사용자 글에서 실제로 쓰는 표기만 넣습니다. 직역하거나 소리 나는 대로 지어 넣지 않습니다.
//    표기를 못 찾은 텐트는 여기에 넣지 않습니다(영어 이름으로만 보이고 검색됩니다).
// 첫째가 화면에 보이는 이름, 나머지는 검색에만 쓰는 다른 표기입니다. presets/ 파일은 소유자가 고치므로 따로 둡니다.
// 근거(2026-12-28 확인): 미니멀웍스·헬리녹스·코베아·스노우라인·네이처하이크·힐레베르그·몽벨·스노우피크 한국 공식 몰,
//   어썸홀리데이 jhoutdoor.co.kr, 스타루스 dkmountain.com, 백컨트리·코오롱스포츠·콜맨 코오롱몰,
//   헬스포츠·노르디스크·스노우피크 KREAM과 판매점(오캠프·캠핑리스트·산수유람·캠핑프리), 그 밖은 줄 끝에 적음.

type Names = readonly [string, ...string[]]

/** 브랜드(프리셋의 brand 그대로) → 한글 이름 */
export const BRAND_NAMES_KO: Readonly<Record<string, Names>> = {
  Aricxi: ['아릭시'],
  'Awesome Holiday': ['어썸홀리데이'],
  Backcountry: ['백컨트리'],
  Coleman: ['콜맨'],
  'Durston gear': ['더스턴기어'],
  Helinox: ['헬리녹스'],
  Helsport: ['헬스포츠'],
  Hilleberg: ['힐레베르그'],
  Hillman: ['힐맨'],
  Kolon: ['코오롱', '코오롱스포츠'],
  Kovea: ['코베아'],
  'Minimal Works': ['미니멀웍스'],
  Montbell: ['몽벨'],
  Naturehike: ['네이처하이크', '네이쳐하이크'],
  Nordisk: ['노르디스크'],
  'Snow Peak': ['스노우피크'],
  Snowline: ['스노우라인'],
  Starus: ['스타루스'],
  WIWO: ['위오'],
}

/** 텐트 프리셋 id → 한글 이름 */
export const TENT_NAMES_KO: Readonly<Record<string, Names>> = {
  'awesome-holiday/swift-ul-2': ['스위프트 UL 2'],
  'awesome-holiday/oasix': ['오아식스'],
  'awesome-holiday/radiance-2p-ul': ['래디언스 2P UL'],
  'awesome-holiday/rito': ['리토 / 리토-D'],
  'awesome-holiday/ethos': ['에토스'],
  'awesome-holiday/nimbus-ul': ['님버스 UL'],
  'awesome-holiday/moon-halo': ['문헤일로'],

  'backcountry/320-shelter': ['320쉘터'],
  'backcountry/240-shelter': ['240쉘터'],
  'backcountry/xanadu-1-5': ['재너두 1.5', '제너두 1.5'],
  'backcountry/xanadu-2': ['재너두 2', '제너두 2'],
  'backcountry/xanadu-2-5': ['재너두 2.5', '제너두 2.5'],

  'starus/optima-dome-1-5-pro': ['1.5P 옵티마돔 프로', '옵티마돔 1.5P'],
  'hillman/bunker-dome': ['벙커돔'], // ssg.com 1000057044526, G마켓 4733381729

  'durston-gear/x-dome-1': ['엑스돔 1'], // 유튜브 「더스턴기어 엑스돔 리뷰」
  'durston-gear/x-dome-2': ['엑스돔 2'],
  'durston-gear/x-mid-1': ['엑스미드 1'], // 디시 유루캠프 갤러리
  'durston-gear/x-mid-2': ['엑스미드 2'],

  'kolon/aerolite-x2': ['에어로라이트 X2'],

  'montbell/mighty-dome-2': ['마이티 돔 2'],
  'montbell/mighty-dome-1': ['마이티 돔 1'],
  'montbell/ul-dome-2': ['U.L. 돔 쉘터 2'],
  'montbell/ul-dome-1': ['U.L. 돔 쉘터 1'],

  'wiwo/jeunesse-mini-shelter': ['제네스 미니쉘터'], // 11번가 7864043763, 다나와 14228309

  'minimal-works/shelter-g-air': ['쉘터G 에어'],
  'minimal-works/paprika': ['파프리카'],
  'minimal-works/shelter-g': ['쉘터G'],
  'minimal-works/agora': ['아고라'],
  'minimal-works/shelter-ge': ['쉘터GE'],
  'minimal-works/shelter-gm': ['쉘터GM'],
  'minimal-works/albergue': ['알베르게'],
  'minimal-works/boniato': ['보니아또'],
  'minimal-works/dp-1-5': ['디피1.5'],
  'minimal-works/dp-2': ['디피2'],
  'minimal-works/gold-kiwi': ['골드키위'],
  'minimal-works/guava-3': ['구아바3'],
  'minimal-works/jack-shelter-mini': ['잭 쉘터 미니'],
  'minimal-works/jack-shelter-plus': ['잭 쉘터 플러스'],
  'minimal-works/landmark': ['랜드마크'],
  'minimal-works/mango-station-plus': ['망고스테이션 플러스'],
  'minimal-works/superposition': ['슈퍼포지션'],
  'minimal-works/superposition-solo': ['슈퍼포지션 솔로'],
  'minimal-works/paprika-magnum': ['파프리카 매그넘'],
  'minimal-works/pomme': ['폼므'],
  'minimal-works/tutti': ['투띠'],
  'minimal-works/v-house-m': ['브이하우스 M'],
  'minimal-works/v-house-l': ['브이하우스 L'],

  'helinox/nona-dome-4': ['노나돔 4.0'],
  'helinox/alpine-dome-1-5p': ['알파인돔 1.5P'],
  'helinox/dome-4p': ['4P 돔'],
  'helinox/tactical-field-tunnel-4-35': ['택티컬 필드 터널 4.35'],
  'helinox/h-shack-3-5p': ['에이치쉑 3.5P'],

  'kovea/base-dome-420': ['베이스 돔 420'],
  'kovea/ghost-phantom-air': ['고스트 팬텀 에어'],
  'kovea/field-640': ['필드640'],
  'kovea/base-tunnel-510': ['베이스 터널 510'],
  'kovea/ghost-plus': ['고스트 플러스'],
  'kovea/wild-foxtrot-2': ['와일드 폭스트롯 II', '와일드 폭스트롯 2'],
  'kovea/ghost-shelter': ['고스트 쉘터'],
  'kovea/wild-delta': ['와일드 델타'],
  'kovea/base-hub-dome-2p-ex': ['베이스 허브 돔 2P EX'],
  'kovea/core-light-1-5': ['코어 라이트 1.5'],
  'kovea/core-light-tp2': ['코어 라이트 TP2'],
  'kovea/pop-hub': ['팝 허브'],

  'snowline/prime-deluxe': ['프라임 디럭스'],
  'snowline/saturn-air': ['새턴 에어텐트'],
  'snowline/shelter-dome-2p': ['쉘터돔2P'],
  'snowline/alpine-lite-2': ['알파인라이트2'],
  'snowline/zero-one': ['제로원'],
  'snowline/zero-x': ['제로X'],
  'snowline/cross-dome-shelter': ['크로스돔쉘터'],
  'snowline/cross-big-shelter': ['크로스빅쉘터'],
  'snowline/deck-shelter': ['데크쉘터'],
  'snowline/vista-living-shelter': ['비스타리빙쉘터'],
  'snowline/twin-hexadome-mini': ['트윈헥사돔미니'],
  'snowline/saturn-shelter': ['새턴쉘터'],
  'snowline/saturn-2room-pro': ['새턴2룸(프로)'],
  'snowline/saturn-2room-dx': ['새턴2룸(DX)'],
  'snowline/saturn-family': ['새턴패밀리'],
  'snowline/endurance': ['인듀어런스'],
  'snowline/endurance-2': ['인듀어런스2.0'],
  'snowline/huitte-air-2-5': ['휘떼에어텐트 2.5'],
  'snowline/huitte-air-4-8': ['휘떼에어텐트 4.8'],
  'snowline/huitte-air-pro': ['휘떼에어프로'],
  'snowline/astra-dome': ['아스트라돔'],

  'snow-peak/amenity-dome-m': ['어메니티돔 M', '어매니티돔 M'],
  'snow-peak/amenity-dome-2': ['어메니티돔 2', '어매니티돔 2'],
  'snow-peak/amenity-dome-3': ['어메니티돔 3', '어매니티돔 3'],
  'snow-peak/amenity-dome-l': ['어메니티돔 L', '어매니티돔 L'],
  'snow-peak/amenity-dome-s': ['어메니티돔 S'],
  'snow-peak/land-lock': ['랜드록', '랜드락'],
  'snow-peak/land-lock-x': ['랜드록 X', '랜드락 X'],
  'snow-peak/land-breeze-pro-1': ['랜드브리즈 Pro.1'],
  'snow-peak/land-breeze-pro-3': ['랜드브리즈 Pro.3'],
  'snow-peak/land-breeze-pro-4': ['랜드브리즈 Pro.4'],
  'snow-peak/minute-dome-pro-air-1': ['미닛돔 Pro.air 1'],
  'snow-peak/dock-dome-pro-6': ['도크돔 Pro.6'],
  'snow-peak/fal-pro-air-2': ['팔 Pro.air 2'],
  'snow-peak/fal-pro-air-3': ['팔 Pro.air 3'],
  'snow-peak/living-shell': ['리빙쉘'],
  'snow-peak/living-shell-long-pro': ['리빙쉘 롱 프로'],
  'snow-peak/land-nest-dome-m': ['랜드네스트 돔M'],
  'snow-peak/land-nest-dome-s': ['랜드네스트 돔S'],
  'snow-peak/land-nest-shelter': ['랜드네스트 쉘터'],
  'snow-peak/rigel-pro': ['리겔 Pro.'],
  'snow-peak/tuga': ['투가'], // G마켓 「스노우피크 투가 … TP-690SR」
  'snow-peak/trail-tripper-pro-1': ['트레일트리퍼 Pro.1'],
  'snow-peak/vault': ['볼트'],
  'snow-peak/merak-pro': ['메락 Pro.'],
  'snow-peak/zeiz-pro': ['제이즈 PRO'],

  // 사렉 4·3·2와 비다 3은 한글 표기를 찾지 못해 비워 둠
  'helsport/varanger-dome-4-6': ['바랑에르 돔 4-6'],
  'helsport/varanger-dome-8-10': ['바랑에르 돔 8-10'],
  'helsport/valhall': ['발할'],
  'helsport/seeker-gimle-4-plus': ['시커 김레 4+'],
  'helsport/varanger-4-6': ['바랑에르 4-6'],
  'helsport/varanger-8-10': ['바랑에르 8-10'],
  'helsport/varanger-12-14': ['바랑에르 12-14'],
  'helsport/pasvik-4-6': ['패스빅 4-6'],
  'helsport/pasvik-6-8': ['패스빅 6-8'],
  'helsport/pasvik-10-12': ['패스빅 10-12'],
  'helsport/finnmark-6-8': ['핀마르크 6-8'],
  'helsport/svalbard-6-camp': ['스발바드 6 캠프'], // K.VILLAGE 「스발바드 하이 3 캠프」
  'helsport/spitsbergen-x-trem-3-camp': ['스피츠베르겐 익스트림 3 캠프'],
  'helsport/superlight-fjellheimen-4': ['피엘하이멘 슈퍼라이트 4'],
  'helsport/adventure-reinsfjell-3': ['어드벤처 라인스피엘 3'],
  'helsport/adventure-reinsfjell-2': ['어드벤처 라인스피엘 2'],

  'hilleberg/keron-4-gt': ['케론 4GT'],
  'hilleberg/nammatj-3-gt': ['나마츠 3GT'],
  'hilleberg/nallo-3-gt': ['날로 3GT'],
  'hilleberg/allak-2': ['알락 2'],
  'hilleberg/allak-3': ['알락 3'],
  'hilleberg/staika': ['스타이카'],
  'hilleberg/soulo': ['솔로'],
  'hilleberg/akto': ['악토'],
  'hilleberg/atlas-basic': ['아틀라스'],

  'nordisk/asgard-12-6': ['아스가르드 12.6'],
  'nordisk/asgard-7-1': ['아스가르드 7.1'],
  'nordisk/asgard-tech-mini': ['아스가르드 테크 미니'],
  'nordisk/asgard-19-6': ['아스가르드 19.6'],
  'nordisk/alfheim-12-6': ['알페임 12.6'],
  'nordisk/alfheim-19-6': ['알페임 19.6'],
  'nordisk/utgard-13-2': ['우트가르드 13.2'],
  'nordisk/vimur-5-6': ['비무르 5.6'],
  'nordisk/ydun-5-5': ['이든 5.5'],
  'nordisk/reisa-6': ['레이사 6'],
  'nordisk/oppland-3-pu': ['오프랜드 3 PU'],

  'coleman/weathermaster-4s-wide-2-room-cocoon-iii': ['웨더마스터 4S 와이드 2룸 코쿤3'],
  'coleman/weathermaster-cocoon-s': ['웨더마스터 코쿤 S'],
  'coleman/tough-screen-2-room-air-mdx-plus': ['터프 스크린 2룸 에어/MDX+'], // 신세계몰·11번가
  'coleman/tough-screen-2-room-house-ldx-plus': ['터프 스크린 2룸 하우스/LDX 플러스'],
  'coleman/tough-2-room-dx-3025': ['터프 2룸 DX/3025'], // 다나와 「터프2룸 3025」
  'coleman/tough-dome-air-3025-plus': ['터프 돔 에어/3025+'], // 에누리, 오캠프 「터프돔 3025 플러스」
  'coleman/touring-dome-lx': ['투어링 돔 LX'],
  'coleman/instant-swagger-3p': ['인스턴트 스웨거 3P', '인스턴트 업 3P 스웨거', '인스턴트업 스웨거 3P'],

  'naturehike/village-13': ['빌리지 13'],
  'naturehike/village-6-0': ['빌리지 6.0'],
  'naturehike/air-12-0': ['에어텐트 12.0'],
  'naturehike/air-12y': ['에어텐트 12Y'],
  'naturehike/ango-air': ['앙고 에어텐트'],
  'naturehike/air-6-3': ['에어텐트 6.3'],
  'naturehike/cloud-up-2': ['클라우드업2'],
  'naturehike/mongar-2': ['몽가2'],
  'naturehike/cloud-peak-2': ['클라우드 피크2'],
}

/** 화면에 보일 한글 이름. 없으면 null */
export function tentNameKo(presetId: string): string | null {
  return TENT_NAMES_KO[presetId]?.[0] ?? null
}
