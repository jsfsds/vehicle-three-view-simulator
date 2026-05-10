import { seatDepth, type VehicleLayout } from './model'

type SideViewProps = {
  layout: VehicleLayout
}

export function SideView({ layout }: SideViewProps) {
  const frontSeats = layout.seats.filter((seat) => seat.id.startsWith('front'))
  const rearSeats = layout.seats.filter((seat) => seat.id.startsWith('rear'))
  const frontAngleText = frontSeats.map((seat) => `${seat.label} ${Math.round(seat.angle)}°`).join(' / ')
  const rearAngleText = rearSeats.map((seat) => `${seat.label} ${Math.round(seat.angle)}°`).join(' / ')
  const depth = seatDepth(layout)

  return (
    <div className="grid h-full grid-cols-1 gap-4 xl:grid-cols-[minmax(720px,1fr)_380px]">
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
        <svg className="h-full min-h-[620px] w-full" viewBox="0 0 1120 700" role="img" aria-label="车辆侧视图尺寸标注">
          <defs>
            <marker id="arrow" markerHeight="8" markerWidth="8" orient="auto" refX="4" refY="4">
              <path d="M0,0 L8,4 L0,8 z" fill="#0f172a" />
            </marker>
            <marker id="arrow-muted" markerHeight="8" markerWidth="8" orient="auto" refX="4" refY="4">
              <path d="M0,0 L8,4 L0,8 z" fill="#64748b" />
            </marker>
            <linearGradient id="bodyGlass" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stopColor="#dbeafe" stopOpacity="0.7" />
              <stop offset="1" stopColor="#e2e8f0" stopOpacity="0.55" />
            </linearGradient>
          </defs>

          <rect width="1120" height="700" fill="#f8fafc" />
          <g stroke="#e2e8f0" strokeWidth="1">
            {Array.from({ length: 10 }, (_, index) => (
              <line key={`v-${index}`} x1={120 + index * 90} x2={120 + index * 90} y1="70" y2="615" />
            ))}
            {Array.from({ length: 6 }, (_, index) => (
              <line key={`h-${index}`} x1="95" x2="1015" y1={130 + index * 80} y2={130 + index * 80} />
            ))}
          </g>

          <g>
            <path
              d="M100 455 L155 265 C195 155 300 100 455 100 L720 100 C855 100 948 165 1002 288 L1030 455 Z"
              fill="url(#bodyGlass)"
              stroke="#334155"
              strokeWidth="3"
            />
            <path
              d="M190 280 C245 178 335 135 460 135 L720 135 C823 138 892 185 943 282 L900 282 C845 220 790 198 700 198 L455 198 C340 198 270 222 228 280 Z"
              fill="#bfdbfe"
              opacity="0.65"
              stroke="#64748b"
              strokeWidth="2"
            />
            <rect x="172" y="456" width="770" height="48" fill="#cbd5e1" opacity="0.82" />
            <line x1="95" x2="1035" y1="505" y2="505" stroke="#334155" strokeWidth="2" />
            <text x="174" y="250" className="svg-small">车窗 HUD / 前挡风玻璃一体屏</text>
            <text x="720" y="250" className="svg-small">无 B 柱连续侧窗</text>
            <text x="450" y="488" className="svg-small">低地台 + 中央导轨</text>
          </g>

          <SeatSideProfile
            x={370}
            y={430}
            title="前排座椅"
            angleText={frontAngleText}
            depth={depth}
            height={layout.seatHeight}
            color="#64748b"
          />
          <SeatSideProfile
            x={700}
            y={430}
            title="后排座椅"
            angleText={rearAngleText}
            depth={depth}
            height={layout.seatHeight}
            color="#7c8da3"
          />

          <DimensionLine x1={100} y1={555} x2={1030} y2={555} label={`整车长 ${layout.vehicleLength} mm`} />
          <DimensionLine x1={1050} y1={100} x2={1050} y2={505} label={`整车高 ${layout.vehicleHeight} mm`} vertical />
          <DimensionLine x1={370 - 92} y1={610} x2={370 + 92} y2={610} label={`座椅深 ${depth} mm`} />
          <DimensionLine x1={700 + 120} y1={430} x2={700 + 120} y2={180} label={`座椅高 ${layout.seatHeight} mm`} vertical />

          <g>
            <rect x="120" y="575" width="290" height="82" rx="6" fill="#ffffff" stroke="#cbd5e1" />
            <text x="140" y="602" className="svg-label">侧视坐姿角度</text>
            <text x="140" y="626" className="svg-small">围坐：靠背 100-112°，膝弯 90-105°</text>
            <text x="140" y="648" className="svg-small">半躺：靠背 121-135°，腿部 133°±8°</text>
          </g>
          <g>
            <rect x="450" y="575" width="330" height="82" rx="6" fill="#ffffff" stroke="#cbd5e1" />
            <text x="470" y="602" className="svg-label">当前座椅体块</text>
            <text x="470" y="626" className="svg-small">W {layout.seatWidth} / D {depth} / H {layout.seatHeight} mm</text>
            <text x="470" y="648" className="svg-small">SRP：距后缘 {layout.seatRearReach}，距前缘 {layout.seatFrontReach} mm</text>
          </g>
        </svg>
      </div>

      <aside className="flex flex-col gap-4 overflow-y-auto rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
        <section>
          <h2 className="panel-title">整车尺寸建议</h2>
          <div className="mt-3 grid grid-cols-1 gap-2 text-sm">
            <Metric label="整车长 L" value={`${layout.vehicleLength} mm`} />
            <Metric label="整车宽 W" value={`${layout.vehicleWidth} mm`} />
            <Metric label="整车高 H" value={`${layout.vehicleHeight} mm`} />
            <Metric label="车内有效布置长度" value={`${layout.vehicleLength - layout.hudDepth - layout.trunkDepth} mm`} />
          </div>
        </section>

        <section>
          <h2 className="panel-title">侧视设计解释</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            整车按概念 SUV 取 `4500 x 2400 x 1900 mm`。高度给到 1900 mm 是为了容纳 1250 mm 座椅体块、P95/P99 头部净空和半躺靠背包络，同时保留自动驾驶无仪表台的前舱空间。
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            侧视图显示的是座椅纵向姿态和人体工学角度，平面旋转角保留为文字标注，因为左右座椅在侧视中会重叠。
          </p>
        </section>

        <section>
          <h2 className="panel-title">共享桌侧视</h2>
          <div className="mt-3 grid grid-cols-1 gap-2 text-sm">
            <Metric label="桌板长宽高" value={`${layout.tableWidth} x ${layout.tableLength} x ${layout.tableHeight} mm`} />
            <Metric label="当前前后位置" value={`Y ${Math.round(layout.tableY)} mm`} />
            <Metric label="前后移动范围" value={`${layout.tableMinY} 到 ${layout.tableMaxY} mm`} />
          </div>
        </section>
      </aside>
    </div>
  )
}

function SeatSideProfile({
  x,
  y,
  title,
  angleText,
  depth,
  height,
  color,
}: {
  x: number
  y: number
  title: string
  angleText: string
  depth: number
  height: number
  color: string
}) {
  return (
    <g>
      <rect x={x - 96} y={y - 35} width="184" height="44" rx="8" fill={color} opacity="0.75" />
      <rect x={x + 38} y={y - 238} width="48" height="230" rx="8" fill={color} opacity="0.78" transform={`rotate(-24 ${x + 62} ${y - 8})`} />
      <rect x={x - 96} y={y - 66} width="62" height="38" rx="6" fill="#cbd5e1" />
      <rect x={x - 105} y={y - 18} width="56" height="44" rx="5" fill="#dbeafe" opacity="0.75" />
      <circle cx={x + 43} cy={y - 8} r="8" fill="#0f172a" />
      <path d={`M ${x + 42} ${y - 10} A 70 70 0 0 1 ${x + 112} ${y - 86}`} fill="none" stroke="#ef4444" strokeWidth="2" markerEnd="url(#arrow)" />
      <path d={`M ${x + 45} ${y - 8} A 112 112 0 0 1 ${x + 160} ${y - 52}`} fill="none" stroke="#64748b" strokeDasharray="5 5" strokeWidth="2" markerEnd="url(#arrow-muted)" />
      <text x={x - 92} y={y - 88} className="svg-label">{title}</text>
      <text x={x - 92} y={y - 65} className="svg-small">{angleText}</text>
      <text x={x - 92} y={y + 52} className="svg-small">座椅 D {depth} / H {height} mm</text>
      <text x={x + 98} y={y - 105} className="svg-small">靠背 100-135°</text>
      <text x={x + 102} y={y - 44} className="svg-small">半躺包络</text>
    </g>
  )
}

function DimensionLine({
  x1,
  y1,
  x2,
  y2,
  label,
  vertical = false,
}: {
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
  vertical?: boolean
}) {
  const textX = vertical ? x1 + 18 : (x1 + x2) / 2
  const textY = vertical ? (y1 + y2) / 2 : y1 - 12

  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0f172a" strokeWidth="2" markerStart="url(#arrow)" markerEnd="url(#arrow)" />
      <text x={textX} y={textY} className="svg-label" transform={vertical ? `rotate(-90 ${textX} ${textY})` : undefined}>
        {label}
      </text>
    </g>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 font-semibold text-slate-900">{value}</div>
    </div>
  )
}
