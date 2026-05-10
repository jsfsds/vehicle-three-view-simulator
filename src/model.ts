export type SeatId = 'frontLeft' | 'frontRight' | 'rearLeft' | 'rearRight'

export type SeatConfig = {
  id: SeatId
  label: string
  x: number
  y: number
  angle: number
  minAngle: number
  maxAngle: number
  color: string
}

export type VehicleLayout = {
  vehicleWidth: number
  vehicleLength: number
  vehicleHeight: number
  hudDepth: number
  trunkDepth: number
  seatWidth: number
  seatFrontReach: number
  seatRearReach: number
  seatHeight: number
  tableWidth: number
  tableLength: number
  tableHeight: number
  tableMinY: number
  tableMaxY: number
  tableY: number
  seats: SeatConfig[]
}

export type Point2 = {
  x: number
  y: number
}

export type PresetName = 'normal' | 'scenery' | 'camp' | 'frontTable' | 'rearTable'

export const defaultLayout: VehicleLayout = {
  vehicleWidth: 2400,
  vehicleLength: 4500,
  vehicleHeight: 1900,
  hudDepth: 260,
  trunkDepth: 650,
  seatWidth: 620,
  seatFrontReach: 560,
  seatRearReach: 360,
  seatHeight: 1250,
  tableWidth: 620,
  tableLength: 700,
  tableHeight: 700,
  tableMinY: -850,
  tableMaxY: 950,
  tableY: 100,
  seats: [
    {
      id: 'frontLeft',
      label: '前左',
      x: -720,
      y: 1080,
      angle: 0,
      minAngle: 0,
      maxAngle: 180,
      color: '#98a4b3',
    },
    {
      id: 'frontRight',
      label: '前右',
      x: 720,
      y: 1080,
      angle: 0,
      minAngle: -180,
      maxAngle: 0,
      color: '#98a4b3',
    },
    {
      id: 'rearLeft',
      label: '后左',
      x: -720,
      y: -900,
      angle: 0,
      minAngle: -15,
      maxAngle: 90,
      color: '#a7b1bf',
    },
    {
      id: 'rearRight',
      label: '后右',
      x: 720,
      y: -900,
      angle: 0,
      minAngle: -90,
      maxAngle: 15,
      color: '#a7b1bf',
    },
  ],
}

export const presetTargets: Record<PresetName, Partial<Record<SeatId, number>> & { tableY: number }> = {
  normal: {
    frontLeft: 0,
    frontRight: 0,
    rearLeft: 0,
    rearRight: 0,
    tableY: 100,
  },
  scenery: {
    frontLeft: 0,
    frontRight: 0,
    rearLeft: -15,
    rearRight: 15,
    tableY: 100,
  },
  camp: {
    frontLeft: 135,
    frontRight: -135,
    rearLeft: 45,
    rearRight: -45,
    tableY: 100,
  },
  frontTable: {
    frontLeft: 12,
    frontRight: -12,
    rearLeft: 0,
    rearRight: 0,
    tableY: 900,
  },
  rearTable: {
    frontLeft: 0,
    frontRight: 0,
    rearLeft: 15,
    rearRight: -15,
    tableY: -800,
  },
}

export const ergonomicBasis = [
  '目标人群：20-35岁，设计边界按 P5 女到 P95 男。',
  '围坐姿态：靠背 100-112°，坐垫长度 430-480 mm，坐垫前缘高度 380-430 mm。',
  '半躺姿态：靠背 121-135°，腰部角 128°±7°，腿部角 133°±8°。',
  '坐垫有效宽度：不小于 480 mm；P95 坐姿臀宽约 386-391 mm。',
  '头枕高度：从 SRP 量 750-900 mm；扶手高度：从坐垫面 200-280 mm。',
]

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

export function seatDepth(layout: VehicleLayout) {
  return layout.seatFrontReach + layout.seatRearReach
}

export function rotationRadius(layout: VehicleLayout) {
  const halfWidth = layout.seatWidth / 2
  const front = Math.hypot(halfWidth, layout.seatFrontReach)
  const rear = Math.hypot(halfWidth, layout.seatRearReach)
  return Math.max(front, rear)
}

export function seatLocalCorners(layout: VehicleLayout): Point2[] {
  const halfWidth = layout.seatWidth / 2
  return [
    { x: -halfWidth, y: -layout.seatRearReach },
    { x: halfWidth, y: -layout.seatRearReach },
    { x: halfWidth, y: layout.seatFrontReach },
    { x: -halfWidth, y: layout.seatFrontReach },
  ]
}

export function rotateByUserAngle(point: Point2, angle: number): Point2 {
  const radians = (-angle * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return {
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  }
}

export function sweepEnvelope(layout: VehicleLayout, seat: SeatConfig) {
  const points: Point2[] = []
  const start = Math.min(seat.minAngle, seat.maxAngle)
  const end = Math.max(seat.minAngle, seat.maxAngle)
  const step = Math.max(2, Math.abs(end - start) / 48)
  const corners = seatLocalCorners(layout)

  for (let angle = start; angle <= end + 0.001; angle += step) {
    corners.forEach((corner) => {
      points.push(rotateByUserAngle(corner, angle))
    })
  }

  const hull = convexHull(points)
  const bounds = hull.reduce(
    (acc, point) => ({
      minX: Math.min(acc.minX, point.x),
      maxX: Math.max(acc.maxX, point.x),
      minY: Math.min(acc.minY, point.y),
      maxY: Math.max(acc.maxY, point.y),
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY,
    },
  )

  return {
    hull,
    width: bounds.maxX - bounds.minX,
    depth: bounds.maxY - bounds.minY,
    area: Math.abs(polygonArea(hull)),
  }
}

function convexHull(points: Point2[]) {
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x))
  const lower: Point2[] = []
  const upper: Point2[] = []

  sorted.forEach((point) => {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop()
    }
    lower.push(point)
  })

  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop()
    }
    upper.push(point)
  }

  upper.pop()
  lower.pop()
  return lower.concat(upper)
}

function cross(origin: Point2, a: Point2, b: Point2) {
  return (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x)
}

function polygonArea(points: Point2[]) {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]
    return sum + point.x * next.y - next.x * point.y
  }, 0) / 2
}
