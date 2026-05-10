import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { PlanScene } from './PlanScene'
import { SideView } from './SideView'
import { SpaceScene } from './SpaceScene'
import {
  clamp,
  defaultLayout,
  ergonomicBasis,
  presetTargets,
  rotationRadius,
  seatDepth,
  sweepEnvelope,
  type PresetName,
  type SeatId,
  type VehicleLayout,
} from './model'

type RouteKey = 'plan' | 'side' | 'space'
type LayoutNumberKey = Exclude<keyof VehicleLayout, 'seats'>

const routes: { key: RouteKey; path: string; label: string; description: string }[] = [
  {
    key: 'plan',
    path: '/',
    label: '路由1 顶视图',
    description: '座椅平面旋转、共享桌前后移动和旋转覆盖区。',
  },
  {
    key: 'side',
    path: '/side',
    label: '路由2 侧视图',
    description: '整车长宽高、座椅侧向人体工学角度和高度包络。',
  },
  {
    key: 'space',
    path: '/space',
    label: '路由3 3D空间',
    description: '半透明车体内展示座椅、桌板、导轨和旋转占用区。',
  },
]

const presetLabels: Record<PresetName, string> = {
  normal: '正常朝前',
  scenery: '后排观景',
  camp: 'Camp Mode',
  frontTable: '桌到前排',
  rearTable: '桌到后排',
}

function App() {
  const [route, setRoute] = useState<RouteKey>(() => routeFromPath(window.location.pathname))
  const [layout, setLayout] = useState<VehicleLayout>(defaultLayout)
  const [selectedSeatId, setSelectedSeatId] = useState<SeatId | null>('frontLeft')
  const animationRef = useRef<number | null>(null)

  const selectedSeat = layout.seats.find((seat) => seat.id === selectedSeatId) ?? layout.seats[0]
  const sweepRows = useMemo(
    () =>
      layout.seats.map((seat) => ({
        seat,
        envelope: sweepEnvelope(layout, seat),
      })),
    [layout],
  )
  const activeRoute = routes.find((item) => item.key === route) ?? routes[0]

  useEffect(() => {
    const onPopState = () => setRoute(routeFromPath(window.location.pathname))
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = (nextRoute: RouteKey) => {
    const target = routes.find((item) => item.key === nextRoute) ?? routes[0]
    window.history.pushState({}, '', target.path)
    setRoute(nextRoute)
  }

  const updateLayoutNumber = (key: LayoutNumberKey, value: number) => {
    setLayout((current) => {
      const next = { ...current, [key]: value }
      if (key === 'tableMinY' || key === 'tableMaxY') {
        next.tableY = clamp(next.tableY, Math.min(next.tableMinY, next.tableMaxY), Math.max(next.tableMinY, next.tableMaxY))
      }
      if (key === 'tableY') {
        next.tableY = clamp(value, Math.min(current.tableMinY, current.tableMaxY), Math.max(current.tableMinY, current.tableMaxY))
      }
      return next
    })
  }

  const updateSeat = (id: SeatId, patch: Partial<Omit<typeof selectedSeat, 'id' | 'label' | 'color'>>) => {
    setLayout((current) => ({
      ...current,
      seats: current.seats.map((seat) => {
        if (seat.id !== id) {
          return seat
        }
        const next = { ...seat, ...patch }
        next.angle = clamp(next.angle, Math.min(next.minAngle, next.maxAngle), Math.max(next.minAngle, next.maxAngle))
        return next
      }),
    }))
  }

  const setSeatAngle = (id: SeatId, angle: number) => {
    setLayout((current) => ({
      ...current,
      seats: current.seats.map((seat) =>
        seat.id === id
          ? {
              ...seat,
              angle: clamp(angle, Math.min(seat.minAngle, seat.maxAngle), Math.max(seat.minAngle, seat.maxAngle)),
            }
          : seat,
      ),
    }))
  }

  const animateToPreset = (preset: PresetName) => {
    if (animationRef.current) {
      window.cancelAnimationFrame(animationRef.current)
    }

    const start = layout
    const target = presetTargets[preset]
    let startTime: number | null = null
    const duration = 760

    const tick = (time: number) => {
      startTime ??= time
      const progress = clamp((time - startTime) / duration, 0, 1)
      const eased = 1 - Math.pow(1 - progress, 3)

      setLayout({
        ...start,
        tableY: start.tableY + (target.tableY - start.tableY) * eased,
        seats: start.seats.map((seat) => {
          const targetAngle = target[seat.id] ?? seat.angle
          return {
            ...seat,
            angle: seat.angle + (targetAngle - seat.angle) * eased,
          }
        }),
      })

      if (progress < 1) {
        animationRef.current = window.requestAnimationFrame(tick)
      }
    }

    animationRef.current = window.requestAnimationFrame(tick)
  }

  const seatTotalDepth = seatDepth(layout)
  const seatRadius = rotationRadius(layout)
  const tableStroke = Math.abs(layout.tableMaxY - layout.tableMinY)

  return (
    <main className="min-h-screen bg-slate-100 text-slate-950">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-4 px-4 py-4">
        <header className="flex flex-col gap-4 border-b border-slate-300 pb-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-normal">车辆三视图尺寸模拟</h1>
              <p className="mt-1 max-w-4xl text-sm leading-6 text-slate-600">{activeRoute.description}</p>
            </div>
            <nav className="flex flex-wrap gap-2" aria-label="视图路由">
              {routes.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={route === item.key ? 'route-button route-button-active' : 'route-button'}
                  onClick={() => navigate(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap justify-between gap-3">
            <div className="text-sm leading-6 text-slate-600">
              顶视坐标以车辆中心线为 X=0，前方为 Y 正方向；旋转角按你的定义：顺时针为正，逆时针为负。
            </div>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(presetLabels) as PresetName[]).map((preset) => (
                <button key={preset} className="control-button" type="button" onClick={() => animateToPreset(preset)}>
                  {presetLabels[preset]}
                </button>
              ))}
            </div>
          </div>
        </header>

        {route === 'plan' && (
          <PlanRoute
            layout={layout}
            selectedSeat={selectedSeat}
            selectedSeatId={selectedSeatId}
            seatRadius={seatRadius}
            seatTotalDepth={seatTotalDepth}
            tableStroke={tableStroke}
            sweepRows={sweepRows}
            setSelectedSeatId={setSelectedSeatId}
            setSeatAngle={setSeatAngle}
            updateLayoutNumber={updateLayoutNumber}
            updateSeat={updateSeat}
          />
        )}

        {route === 'side' && <SideView layout={layout} />}

        {route === 'space' && (
          <SpaceRoute
            layout={layout}
            seatRadius={seatRadius}
            seatTotalDepth={seatTotalDepth}
          />
        )}
      </div>
    </main>
  )
}

function PlanRoute({
  layout,
  selectedSeat,
  selectedSeatId,
  seatRadius,
  seatTotalDepth,
  tableStroke,
  sweepRows,
  setSelectedSeatId,
  setSeatAngle,
  updateLayoutNumber,
  updateSeat,
}: {
  layout: VehicleLayout
  selectedSeat: VehicleLayout['seats'][number]
  selectedSeatId: SeatId | null
  seatRadius: number
  seatTotalDepth: number
  tableStroke: number
  sweepRows: { seat: VehicleLayout['seats'][number]; envelope: ReturnType<typeof sweepEnvelope> }[]
  setSelectedSeatId: (id: SeatId | null) => void
  setSeatAngle: (id: SeatId, angle: number) => void
  updateLayoutNumber: (key: LayoutNumberKey, value: number) => void
  updateSeat: (id: SeatId, patch: Partial<Omit<VehicleLayout['seats'][number], 'id' | 'label' | 'color'>>) => void
}) {
  return (
    <section className="grid h-[calc(100vh-168px)] min-h-[620px] grid-cols-1 gap-4 xl:grid-cols-[minmax(720px,1fr)_440px]">
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
        <PlanScene
          layout={layout}
          selectedSeatId={selectedSeatId}
          onSeatAngleChange={setSeatAngle}
          onSelectSeat={setSelectedSeatId}
        />
      </div>

      <aside className="flex flex-col gap-4 overflow-y-auto rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
        <section>
          <h2 className="panel-title">当前尺寸基准</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <Metric label="整车长宽高" value={`${layout.vehicleLength} x ${layout.vehicleWidth} x ${layout.vehicleHeight}`} />
            <Metric label="座椅宽" value={`${layout.seatWidth} mm`} />
            <Metric label="座椅深" value={`${seatTotalDepth} mm`} />
            <Metric label="座椅高" value={`${layout.seatHeight} mm`} />
            <Metric label="旋转半径" value={`${Math.round(seatRadius)} mm`} />
            <Metric label="共享桌" value={`${layout.tableWidth} x ${layout.tableLength} mm`} />
            <Metric label="桌高" value={`${layout.tableHeight} mm`} />
            <Metric label="桌板行程" value={`${Math.round(tableStroke)} mm`} />
          </div>
        </section>

        <section>
          <h2 className="panel-title">人体工学依据</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-slate-600">
            {ergonomicBasis.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="panel-title">整车与座椅尺寸</h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <NumberField label="整车长" value={layout.vehicleLength} min={3800} max={5400} onChange={(value) => updateLayoutNumber('vehicleLength', value)} />
            <NumberField label="整车宽" value={layout.vehicleWidth} min={1900} max={2700} onChange={(value) => updateLayoutNumber('vehicleWidth', value)} />
            <NumberField label="整车高" value={layout.vehicleHeight} min={1600} max={2300} onChange={(value) => updateLayoutNumber('vehicleHeight', value)} />
            <NumberField label="座椅宽 W" value={layout.seatWidth} min={480} max={760} onChange={(value) => updateLayoutNumber('seatWidth', value)} />
            <NumberField label="座椅前伸" value={layout.seatFrontReach} min={430} max={760} onChange={(value) => updateLayoutNumber('seatFrontReach', value)} />
            <NumberField label="座椅后伸" value={layout.seatRearReach} min={220} max={520} onChange={(value) => updateLayoutNumber('seatRearReach', value)} />
            <NumberField label="座椅高度 H" value={layout.seatHeight} min={1000} max={1450} onChange={(value) => updateLayoutNumber('seatHeight', value)} />
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            SRP/旋转中心位于座椅中线，距后缘 {layout.seatRearReach} mm，距前缘 {layout.seatFrontReach} mm。
          </p>
        </section>

        <section>
          <h2 className="panel-title">选中座椅</h2>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {layout.seats.map((seat) => (
              <button
                key={seat.id}
                type="button"
                className={seat.id === selectedSeat.id ? 'seat-tab seat-tab-active' : 'seat-tab'}
                onClick={() => setSelectedSeatId(seat.id)}
              >
                {seat.label}
              </button>
            ))}
          </div>

          <div className="mt-4 space-y-3">
            <RangeField
              label={`${selectedSeat.label} 角度`}
              value={selectedSeat.angle}
              min={Math.min(selectedSeat.minAngle, selectedSeat.maxAngle)}
              max={Math.max(selectedSeat.minAngle, selectedSeat.maxAngle)}
              step={1}
              unit="°"
              onChange={(value) => setSeatAngle(selectedSeat.id, value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="X" value={selectedSeat.x} min={-1100} max={1100} onChange={(value) => updateSeat(selectedSeat.id, { x: value })} />
              <NumberField label="Y" value={selectedSeat.y} min={-1700} max={1700} onChange={(value) => updateSeat(selectedSeat.id, { y: value })} />
              <NumberField label="最小角" value={selectedSeat.minAngle} min={-180} max={180} onChange={(value) => updateSeat(selectedSeat.id, { minAngle: value })} />
              <NumberField label="最大角" value={selectedSeat.maxAngle} min={-180} max={180} onChange={(value) => updateSeat(selectedSeat.id, { maxAngle: value })} />
            </div>
          </div>
        </section>

        <section>
          <h2 className="panel-title">共享桌</h2>
          <div className="mt-3 space-y-3">
            <RangeField
              label="前后位置 Y"
              value={layout.tableY}
              min={Math.min(layout.tableMinY, layout.tableMaxY)}
              max={Math.max(layout.tableMinY, layout.tableMaxY)}
              step={10}
              unit="mm"
              onChange={(value) => updateLayoutNumber('tableY', value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="桌宽" value={layout.tableWidth} min={420} max={900} onChange={(value) => updateLayoutNumber('tableWidth', value)} />
              <NumberField label="桌长" value={layout.tableLength} min={420} max={950} onChange={(value) => updateLayoutNumber('tableLength', value)} />
              <NumberField label="桌高" value={layout.tableHeight} min={560} max={820} onChange={(value) => updateLayoutNumber('tableHeight', value)} />
              <NumberField label="最前 Y" value={layout.tableMaxY} min={0} max={1400} onChange={(value) => updateLayoutNumber('tableMaxY', value)} />
              <NumberField label="最后 Y" value={layout.tableMinY} min={-1400} max={0} onChange={(value) => updateLayoutNumber('tableMinY', value)} />
            </div>
          </div>
        </section>

        <section>
          <h2 className="panel-title">旋转覆盖区</h2>
          <div className="mt-3 overflow-hidden rounded-md border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-2 py-2">座椅</th>
                  <th className="px-2 py-2">范围</th>
                  <th className="px-2 py-2">包络 W x D</th>
                  <th className="px-2 py-2">面积</th>
                </tr>
              </thead>
              <tbody>
                {sweepRows.map(({ seat, envelope }) => (
                  <tr key={seat.id} className="border-t border-slate-200">
                    <td className="px-2 py-2 font-medium">{seat.label}</td>
                    <td className="px-2 py-2">
                      {seat.minAngle}°~{seat.maxAngle}°
                    </td>
                    <td className="px-2 py-2">
                      {Math.round(envelope.width)} x {Math.round(envelope.depth)}
                    </td>
                    <td className="px-2 py-2">{(envelope.area / 1_000_000).toFixed(2)} m²</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </aside>
    </section>
  )
}

function SpaceRoute({ layout, seatRadius, seatTotalDepth }: { layout: VehicleLayout; seatRadius: number; seatTotalDepth: number }) {
  return (
    <section className="grid h-[calc(100vh-168px)] min-h-[620px] grid-cols-1 gap-4 xl:grid-cols-[minmax(720px,1fr)_380px]">
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
        <SpaceScene layout={layout} />
      </div>
      <aside className="flex flex-col gap-4 overflow-y-auto rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
        <section>
          <h2 className="panel-title">3D抽象体块</h2>
          <div className="mt-3 grid grid-cols-1 gap-2 text-sm">
            <Metric label="半透明车体" value={`${layout.vehicleLength} x ${layout.vehicleWidth} x ${layout.vehicleHeight} mm`} />
            <Metric label="座椅体块" value={`${layout.seatWidth} x ${seatTotalDepth} x ${layout.seatHeight} mm`} />
            <Metric label="旋转占用半径" value={`${Math.round(seatRadius)} mm`} />
            <Metric label="共享桌体块" value={`${layout.tableWidth} x ${layout.tableLength} x ${layout.tableHeight} mm`} />
          </div>
        </section>
        <section>
          <h2 className="panel-title">操作</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            鼠标按住 3D 画布拖动可以旋转整体视角。半透明车体代表外部包络，紫/蓝色圆盘代表座椅旋转占用范围，黄色体块代表共享桌。
          </p>
        </section>
        <section>
          <h2 className="panel-title">当前座椅角度</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            {layout.seats.map((seat) => (
              <Metric key={seat.id} label={seat.label} value={`${Math.round(seat.angle)}°`} />
            ))}
          </div>
        </section>
      </aside>
    </section>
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

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <label className="field-label">
      <span>{label}</span>
      <input
        type="number"
        value={Math.round(value)}
        min={min}
        max={max}
        onChange={(event) => onChange(clamp(Number(event.target.value), min, max))}
      />
    </label>
  )
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit: string
  onChange: (value: number) => void
}) {
  return (
    <label className="block">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="tabular-nums text-slate-500">
          {Math.round(value)} {unit}
        </span>
      </div>
      <input
        className="w-full"
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

function routeFromPath(pathname: string): RouteKey {
  if (pathname.startsWith('/side')) {
    return 'side'
  }
  if (pathname.startsWith('/space')) {
    return 'space'
  }
  return 'plan'
}

export default App
