import { z } from 'zod'

// ── 상수 ───────────────────────────────────────────────────────────────
export type Pt = [number, number]

/** 2: 텐트 폴대, 3: 물건 높이(2026-12-21), 4: 폴대 기울기, 5: 사람 모형, 6: 의자 앉는 면 높이·사람 받침, 7: 물건 분류 야전침대·난로(2026-12-22). 옛 버전 앱이 모르는 칸을 지운 채 다시 저장하지 않게 올렸습니다. */
export const SCHEMA_VERSION = 7

export const COLOR_KEYS = ['blue', 'teal', 'green', 'purple', 'pink', 'gray', 'sky', 'brown'] as const
/** 라이브러리 칩과 카테고리 목록의 순서. 야전침대·난로는 소유자 요청 2026-12-22 */
export const ITEM_CATEGORIES = ['MAT', 'COT', 'CHAIR', 'TABLE', 'FURNITURE', 'STOVE', 'RUG', 'ETC', 'PERSON'] as const
/** 사람 모형 자세(소유자 요청 2026-12-22): 누움·앉음(가부좌)·일어섬 */
export const PERSON_POSES = ['lie', 'sit', 'stand'] as const

export const LIMITS = {
  length: [1, 5000],
  offset: [-5000, 5000],
  coord: [-10000, 10000],
  ngonN: [5, 12],
  /** 플라이와 이너 사이 간격(cm, 이너텐트 연결점, 2026-12-21) */
  innerGap: [0, 200],
  /** 사람 모형의 키(cm, 2026-12-22) */
  stature: [50, 250],
} as const

/** 넓이 판정에서 무시하는 잔여 넓이(cm²) */
export const EPS_AREA = 0.01
/** 경고·겹침 허용 거리(cm). 5mm */
export const TOL_CM = 0.5
/** 전실 조각으로 이름·라벨을 붙이는 최소 넓이(cm²) */
export const MIN_PIECE_AREA = 100

// ── 기본 스키마 조각 ───────────────────────────────────────────────────
const LengthSchema = z.number().min(LIMITS.length[0]).max(LIMITS.length[1])
const OffsetSchema = z.number().min(LIMITS.offset[0]).max(LIMITS.offset[1])
const CoordSchema = z.number().min(LIMITS.coord[0]).max(LIMITS.coord[1])
/** 회전은 아무 실수나 받습니다. [0,360) 정규화는 반영 시점(ops)에서 normAngle로 합니다. */
const RotationSchema = z.number()
const NgonNSchema = z.number().int().min(LIMITS.ngonN[0]).max(LIMITS.ngonN[1])
const IdSchema = z.string().min(1)
const IsoDateTimeSchema = z.iso.datetime({ offset: true })

export const PtSchema = z.tuple([CoordSchema, CoordSchema])

/**
 * 모서리 반지름(cm, 소유자 요청 2026-10-14). 꼭짓점 순서(사각형은 왼쪽 위부터 시계 방향, 다각형은 points 순서)와 같은 길이,
 * 0은 뾰족. 변 길이보다 크면 그리는 쪽(geom.effectiveRadii)이 줄여 씁니다. 없으면 모두 0.
 */
const RadiiSchema = z.array(z.number().min(0).max(LIMITS.length[1]))
const RectShapeSchema = z.object({ kind: z.literal('rect'), w: LengthSchema, h: LengthSchema, radii: RadiiSchema.optional() })
const CircleShapeSchema = z.object({ kind: z.literal('circle'), d: LengthSchema })
/** 꼭짓점 수·자기교차·넓이 규칙(§5.3-3)은 validate.ts가 검사합니다. */
const PolygonShapeSchema = z.object({ kind: z.literal('polygon'), points: z.array(PtSchema), radii: RadiiSchema.optional() })

export const ShapeSchema = z.discriminatedUnion('kind', [RectShapeSchema, CircleShapeSchema, PolygonShapeSchema])

export const ShapeTemplateSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('rect'), w: LengthSchema, h: LengthSchema, square: z.boolean().optional() }),
  z.object({
    kind: z.literal('trapezoid'),
    front: LengthSchema,
    back: LengthSchema,
    depth: LengthSchema,
    offset: OffsetSchema,
  }),
  z.object({
    kind: z.literal('ngon'),
    n: NgonNSchema,
    sizeBy: z.enum(['diameter', 'side']),
    size: LengthSchema,
  }),
  z.object({ kind: z.literal('circle'), d: LengthSchema }),
  /** 육각형(업체 도면식): 가로 = 좌우 꼭짓점 끝↔끝, 세로 = 윗변↔아랫변, edge = 윗·아랫변 길이(Plan 4.1 소유자 피드백) */
  z.object({ kind: z.literal('hexagon'), w: LengthSchema, h: LengthSchema, edge: LengthSchema }),
  /**
   * 오각형(전실형, 소유자 요청 2026-10-15): 사각형 몸통 + 한쪽만 뾰족한 전실. 가로·세로 = 바깥 상자, tip = 전실 깊이(어깨선 → 뾰족한 끝),
   * dir = 뾰족한 쪽(앞 = 아래 y+, 뒤 = 위, 왼쪽, 오른쪽). 뾰족한 끝은 늘 그 변의 가운데입니다.
   */
  z.object({
    kind: z.literal('pentagon'),
    w: LengthSchema,
    h: LengthSchema,
    tip: LengthSchema,
    dir: z.enum(['front', 'back', 'left', 'right']),
  }),
])

export const PlacedSchema = z.object({
  id: IdSchema,
  name: z.string(),
  shape: ShapeSchema,
  x: CoordSchema,
  y: CoordSchema,
  rotation: RotationSchema,
})

export const ColorKeySchema = z.enum(COLOR_KEYS)
/** 색상 선택기로 고른 색(소유자 요청 2026-10-15). '#RRGGBB' */
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
/** 색 = 8색 키 또는 '#RRGGBB' */
export const ColorSchema = z.union([ColorKeySchema, z.string().regex(HEX_COLOR_RE)])

/** 플라이와 이너 사이 간격(cm) */
const InnerGapSchema = z.number().min(LIMITS.innerGap[0]).max(LIMITS.innerGap[1])

/**
 * 이너 높이 칸(소유자 요청 2026-12-21, core/innerHeight). links = 이너텐트 연결점(이너가 플라이·폴대에 걸리는 자리, 이너 기준 좌표라
 * 이너를 옮기거나 돌리면 같이 움직임), gap = 플라이와 이너 사이 간격(없으면 10cm). 연결점이 없으면 자동 계산.
 */
const InnerHeightFields = {
  links: z.array(PtSchema).optional(),
  gap: InnerGapSchema.optional(),
}

export const InnerSchema = PlacedSchema.extend({
  template: ShapeTemplateSchema.optional(),
  /** 이너 색(없으면 기본 이너 색) */
  color: ColorSchema.optional(),
  ...InnerHeightFields,
})

/**
 * 폴대(소유자 요청 2026-12-21). 자리는 텐트 좌표(외곽과 같은 좌표, cm), h는 cm.
 * 스킨은 폴대와 외곽 꼭짓점(팩 지점)을 팽팽하게 감싼 모양으로 계산합니다(core/canopy).
 */
export const PoleSchema = z.discriminatedUnion('kind', [
  /**
   * 가로지르는 폴대(돔·터널): 두 발 a·b가 바닥에 꽂히고 가운데가 h까지 휩니다.
   * lean = 기울기(소유자 요청 2026-12-22): 위에서 볼 때 꼭대기가 두 발을 잇는 선에서 옆으로 벗어난 거리(cm). +는 a→b 방향 (dx, dy)의 (−dy, dx) 쪽, 없으면 똑바로 선 폴대.
   */
  z.object({ id: IdSchema, kind: z.literal('arch'), a: PtSchema, b: PtSchema, h: LengthSchema, lean: CoordSchema.optional() }),
  /** 꽂는 폴대(기둥: 티피·X-Mid): at에 서서 높이 h */
  z.object({ id: IdSchema, kind: z.literal('post'), at: PtSchema, h: LengthSchema }),
  /** 릿지폴: 두 끝 a·b가 공중 높이 h에 있고 주 폴대 위에 얹힙니다. */
  z.object({ id: IdSchema, kind: z.literal('ridge'), a: PtSchema, b: PtSchema, h: LengthSchema }),
])

export const TentSchema = z.object({
  name: z.string(),
  outer: ShapeSchema,
  outerTemplate: ShapeTemplateSchema.optional(),
  inners: z.array(InnerSchema),
  /** 외곽(전실 바닥) 색(없으면 기본 전실 색) */
  color: ColorSchema.optional(),
  /** 폴대(없으면 높이를 계산하지 않음) */
  poles: z.array(PoleSchema).optional(),
})

export const ItemCategorySchema = z.enum(ITEM_CATEGORIES)

/**
 * 사람 모형(소유자 요청 2026-12-22): 자세와 키(cm). 도형과 높이는 여기서 만듭니다(core/person).
 * lift·cot·seat = 지금 무엇 위에 있는지. 사용자가 넣는 값이 아니라 배치가 바뀔 때마다 다시 정합니다(core/ops/people).
 */
export const PersonSchema = z.object({
  pose: z.enum(PERSON_POSES),
  stature: z.number().min(LIMITS.stature[0]).max(LIMITS.stature[1]),
  /** 매트·야전침대 위: 올라간 높이(매트 두께·침대 높이, cm) */
  lift: LengthSchema.optional(),
  /** lift가 매트가 아니라 야전침대일 때만 true(속성 칸 문구) */
  cot: z.literal(true).optional(),
  /** 의자에 앉음: 앉는 면 높이(cm). pose가 'sit'일 때만 */
  seat: LengthSchema.optional(),
})

export const ItemSchema = PlacedSchema.extend({
  color: ColorSchema,
  category: ItemCategorySchema,
  countsArea: z.boolean(),
  /** 높이(cm, 옆면 보기·소유자 요청 2026-12-21). 없으면 분류 기본값(CATEGORY_HEIGHTS) */
  height: LengthSchema.optional(),
  /** 의자의 앉는 면 높이(cm, 2026-12-22). 없으면 seatHeightOf가 정함 */
  seatHeight: LengthSchema.optional(),
  /** 사람 모형이면 자세와 키(2026-12-22). shape·height는 여기서 만든 값 */
  person: PersonSchema.optional(),
  groupId: IdSchema.optional(),
  presetId: z.string().optional(),
})

export const GroupSchema = z.object({ id: IdSchema })

export const LayoutSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: IdSchema,
  name: z.string(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  tent: TentSchema,
  sourcePresetId: z.string().optional(),
  items: z.array(ItemSchema),
  groups: z.array(GroupSchema),
})

export const TentPresetSchema = z.object({
  id: IdSchema,
  brand: z.string().min(1).optional(),
  model: z.string().min(1),
  tent: TentSchema,
  source: z.string().optional(),
  checkedAt: z.iso.date().optional(),
  note: z.string().optional(),
})

export const ItemPresetSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  /** 제조사(라이브러리 제조사 필터, 소유자가 입력). 없어도 됨 */
  brand: z.string().min(1).optional(),
  category: ItemCategorySchema,
  shape: ShapeSchema,
  color: ColorSchema,
  countsArea: z.boolean(),
  /** 높이(cm). 없으면 분류 기본값 */
  height: LengthSchema.optional(),
  /** 의자의 앉는 면 높이(cm, 바닥에서 엉덩이가 닿는 곳까지, 소유자 요청 2026-12-22). 조사한 값만 적음 */
  seatHeight: LengthSchema.optional(),
  /** 사람 모형이면 자세와 키(「내 도형」에 저장한 사람) */
  person: PersonSchema.optional(),
})

export const ExportFileSchema = z.object({
  format: z.literal('tentfit'),
  schemaVersion: z.literal(SCHEMA_VERSION),
  exportedAt: IsoDateTimeSchema,
  layouts: z.array(LayoutSchema),
  myTents: z.array(TentPresetSchema),
  myItems: z.array(ItemPresetSchema),
})

// ── 파일용 스키마(저장소 presets/) ─────────────────────────────────────
// 템플릿이 있으면 outer(이너는 shape)를 생략할 수 있습니다(§5.4).
const TentFileInnerSchema = PlacedSchema.extend({
  shape: ShapeSchema.optional(),
  template: ShapeTemplateSchema.optional(),
  color: ColorSchema.optional(),
  ...InnerHeightFields,
}).refine((v) => v.shape !== undefined || v.template !== undefined, {
  message: 'shape나 template 중 하나는 있어야 해요',
  path: ['shape'],
})

const TentFileTentSchema = z
  .object({
    name: z.string(),
    outer: ShapeSchema.optional(),
    outerTemplate: ShapeTemplateSchema.optional(),
    inners: z.array(TentFileInnerSchema),
    color: ColorSchema.optional(),
    poles: z.array(PoleSchema).optional(),
  })
  .refine((v) => v.outer !== undefined || v.outerTemplate !== undefined, {
    message: 'outer나 outerTemplate 중 하나는 있어야 해요',
    path: ['outer'],
  })

export const TentFileEntrySchema = TentPresetSchema.extend({
  tent: TentFileTentSchema,
})

export const TentPresetFileSchema = z.object({
  $schema: z.string().optional(),
  presets: z.array(TentFileEntrySchema),
})

export const ItemPresetFileSchema = z.object({
  $schema: z.string().optional(),
  items: z.array(ItemPresetSchema),
})

// ── 타입 ───────────────────────────────────────────────────────────────
export type Shape = z.infer<typeof ShapeSchema>
export type ShapeTemplate = z.infer<typeof ShapeTemplateSchema>
export type Placed = z.infer<typeof PlacedSchema>
export type Inner = z.infer<typeof InnerSchema>
export type Tent = z.infer<typeof TentSchema>
export type ItemCategory = z.infer<typeof ItemCategorySchema>
export type Person = z.infer<typeof PersonSchema>
export type PersonPose = Person['pose']
export type ColorKey = z.infer<typeof ColorKeySchema>
export type Color = z.infer<typeof ColorSchema>
export type Item = z.infer<typeof ItemSchema>
export type Group = z.infer<typeof GroupSchema>
export type Layout = z.infer<typeof LayoutSchema>
export type Pole = z.infer<typeof PoleSchema>
export type TentPreset = z.infer<typeof TentPresetSchema>
export type ItemPreset = z.infer<typeof ItemPresetSchema>
export type ExportFile = z.infer<typeof ExportFileSchema>
export type TentFileEntry = z.infer<typeof TentFileEntrySchema>

/** 높이가 없는 물건의 분류별 높이(cm, 소유자 결정 2026-12-21: 매트 9·의자 50·테이블 30·가구 40·기타 30, 깔개는 1로 둠. 야전침대 16.5 = 헬리녹스 코트원, 난로 50은 Claude가 정함. 사람은 모형이 높이를 늘 적음) */
export const CATEGORY_HEIGHTS: Readonly<Record<ItemCategory, number>> = { MAT: 9, COT: 16.5, CHAIR: 50, TABLE: 30, FURNITURE: 40, STOVE: 50, RUG: 1, ETC: 30, PERSON: 170 }

/** 물건 높이(cm): 값이 있으면 그 값, 없으면 분류 기본값 */
export function itemHeight(it: { category: ItemCategory; height?: number | undefined }): number {
  return it.height ?? CATEGORY_HEIGHTS[it.category]
}

/** 앉는 면 높이를 모르는 의자(cm, 소유자 승인 2026-12-22: Chair One과 같은 값) */
export const DEFAULT_SEAT = 22.5

/** 의자의 앉는 면 높이(cm): 값이 있으면 그 값, 없으면 22.5(의자가 그보다 낮으면 의자 높이) */
export function seatHeightOf(it: { category: ItemCategory; height?: number | undefined; seatHeight?: number | undefined }): number {
  return it.seatHeight ?? Math.min(DEFAULT_SEAT, itemHeight(it))
}

export const CATEGORY_LABELS: Record<ItemCategory, string> = {
  MAT: '매트',
  COT: '야전침대',
  CHAIR: '의자',
  TABLE: '테이블',
  FURNITURE: '수납·가구',
  STOVE: '난로',
  RUG: '깔개',
  ETC: '기타',
  PERSON: '사람',
}

/** 사람이 올라서거나 눕는 물건(그 높이만큼 올라감). 의자는 앉는 면 높이를 따로 봅니다. */
export const BED_CATEGORIES: readonly ItemCategory[] = ['MAT', 'COT']

/** 물건에 고를 수 있는 카테고리. 「사람」은 사람 모형에만 붙습니다(2026-12-22). */
export const SHAPE_CATEGORIES: readonly ItemCategory[] = ITEM_CATEGORIES.filter((c) => c !== 'PERSON')

// ── 함수 ───────────────────────────────────────────────────────────────
/** 0.1 단위 반올림. -0을 남기지 않습니다. */
export function round1(v: number): number {
  const r = Math.round(v * 10) / 10
  return r === 0 ? 0 : r
}

/** [0,360)로 정규화하고 0.01° 단위로 반올림합니다. 359.996 → 0, -90 → 270. -0을 남기지 않습니다. */
export function normAngle(deg: number): number {
  const r = Math.round(deg * 100) / 100
  let m = r % 360
  if (m < 0) m += 360
  m = Math.round(m * 100) / 100
  if (m >= 360) m -= 360
  return m === 0 ? 0 : m
}

export function newId(): string {
  return crypto.randomUUID()
}

/** 텐트의 복사본(D10)을 가진 빈 배치를 만듭니다. */
export function createLayout(
  tent: Tent,
  opts: { name: string; sourcePresetId?: string; id?: string; now?: string },
): Layout {
  const now = opts.now ?? new Date().toISOString()
  const layout: Layout = {
    schemaVersion: SCHEMA_VERSION,
    id: opts.id ?? newId(),
    name: opts.name,
    createdAt: now,
    updatedAt: now,
    tent: structuredClone(tent),
    items: [],
    groups: [],
  }
  if (opts.sourcePresetId !== undefined) layout.sourcePresetId = opts.sourcePresetId
  return layout
}
