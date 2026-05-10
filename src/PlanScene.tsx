import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import {
  clamp,
  rotationRadius,
  seatDepth,
  sweepEnvelope,
  type SeatConfig,
  type SeatId,
  type VehicleLayout,
} from './model'

type PlanSceneProps = {
  layout: VehicleLayout
  selectedSeatId: SeatId | null
  onSeatAngleChange: (id: SeatId, angle: number) => void
  onSelectSeat: (id: SeatId) => void
}

export function PlanScene({ layout, selectedSeatId, onSeatAngleChange, onSelectSeat }: PlanSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null)
  const hitObjectsRef = useRef<THREE.Object3D[]>([])
  const layoutRef = useRef(layout)
  const selectedSeatIdRef = useRef(selectedSeatId)
  const dragSeatRef = useRef<SeatId | null>(null)
  const renderRef = useRef<() => void>(() => undefined)

  const rebuildScene = useCallback(() => {
    const scene = sceneRef.current
    if (!scene) {
      return
    }

    disposeScene(scene)
    hitObjectsRef.current = []
    const currentLayout = layoutRef.current

    scene.add(makeGrid(currentLayout))
    scene.add(makeVehicleShell(currentLayout))
    scene.add(makeTable(currentLayout))

    currentLayout.seats.forEach((seat) => {
      const sweep = makeSweep(currentLayout, seat)
      scene.add(sweep)
    })

    currentLayout.seats.forEach((seat) => {
      const seatGroup = makeSeat(currentLayout, seat, selectedSeatIdRef.current === seat.id)
      scene.add(seatGroup)
      seatGroup.traverse((object) => {
        if (object.userData.seatId) {
          hitObjectsRef.current.push(object)
        }
      })
    })

    renderRef.current()
  }, [])

  useEffect(() => {
    layoutRef.current = layout
    selectedSeatIdRef.current = selectedSeatId
    rebuildScene()
  }, [layout, selectedSeatId, rebuildScene])

  useEffect(() => {
    const host = hostRef.current
    if (!host) {
      return undefined
    }

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#f8fafc')
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10000)
    camera.position.set(0, 0, 5000)
    camera.up.set(0, 1, 0)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.domElement.className = 'h-full w-full rounded-md bg-slate-50'
    renderer.domElement.style.touchAction = 'none'
    host.appendChild(renderer.domElement)

    rendererRef.current = renderer
    sceneRef.current = scene
    cameraRef.current = camera

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0)
    const worldPoint = new THREE.Vector3()

    const resize = () => {
      const width = Math.max(1, host.clientWidth)
      const height = Math.max(1, host.clientHeight)
      renderer.setSize(width, height, false)
      updateCamera(camera, layoutRef.current, width, height)
      renderRef.current()
    }

    const pointerToWorld = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      raycaster.ray.intersectPlane(plane, worldPoint)
      return worldPoint
    }

    const pickSeat = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(hitObjectsRef.current, true)
      const hit = hits.find((item) => typeof item.object.userData.seatId === 'string')
      return hit?.object.userData.seatId as SeatId | undefined
    }

    const updateSeatFromPointer = (seatId: SeatId, event: PointerEvent) => {
      const seat = layoutRef.current.seats.find((item) => item.id === seatId)
      if (!seat) {
        return
      }

      const point = pointerToWorld(event)
      const dx = point.x - seat.x
      const dy = point.y - seat.y
      const nextAngle = clamp((Math.atan2(dx, dy) * 180) / Math.PI, seat.minAngle, seat.maxAngle)
      onSeatAngleChange(seatId, Math.round(nextAngle * 10) / 10)
    }

    const onPointerDown = (event: PointerEvent) => {
      const seatId = pickSeat(event)
      if (!seatId) {
        return
      }

      dragSeatRef.current = seatId
      onSelectSeat(seatId)
      renderer.domElement.setPointerCapture(event.pointerId)
      updateSeatFromPointer(seatId, event)
      renderer.domElement.style.cursor = 'grabbing'
    }

    const onPointerMove = (event: PointerEvent) => {
      const seatId = dragSeatRef.current
      if (!seatId) {
        renderer.domElement.style.cursor = pickSeat(event) ? 'grab' : 'default'
        return
      }
      updateSeatFromPointer(seatId, event)
    }

    const onPointerUp = (event: PointerEvent) => {
      dragSeatRef.current = null
      if (renderer.domElement.hasPointerCapture(event.pointerId)) {
        renderer.domElement.releasePointerCapture(event.pointerId)
      }
      renderer.domElement.style.cursor = 'default'
    }

    renderRef.current = () => {
      renderer.render(scene, camera)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(host)
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointercancel', onPointerUp)

    resize()
    rebuildScene()

    return () => {
      observer.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerUp)
      disposeScene(scene)
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [onSeatAngleChange, onSelectSeat, rebuildScene])

  return <div ref={hostRef} className="h-full min-h-[520px] w-full" />
}

function updateCamera(camera: THREE.OrthographicCamera, layout: VehicleLayout, width: number, height: number) {
  const aspect = width / height
  const targetWidth = layout.vehicleWidth + 350
  const targetHeight = layout.vehicleLength + 350
  const viewHeight = Math.max(targetHeight, targetWidth / aspect)
  const viewWidth = viewHeight * aspect
  camera.left = -viewWidth / 2
  camera.right = viewWidth / 2
  camera.top = viewHeight / 2
  camera.bottom = -viewHeight / 2
  camera.updateProjectionMatrix()
}

function makeGrid(layout: VehicleLayout) {
  const group = new THREE.Group()
  const material = new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.8 })
  const halfWidth = layout.vehicleWidth / 2
  const halfLength = layout.vehicleLength / 2

  for (let x = -Math.floor(halfWidth / 500) * 500; x <= halfWidth; x += 500) {
    group.add(makeLine([{ x, y: -halfLength }, { x, y: halfLength }], material, 1))
  }

  for (let y = -Math.floor(halfLength / 500) * 500; y <= halfLength; y += 500) {
    group.add(makeLine([{ x: -halfWidth, y }, { x: halfWidth, y }], material, 1))
  }

  return group
}

function makeVehicleShell(layout: VehicleLayout) {
  const group = new THREE.Group()
  const halfWidth = layout.vehicleWidth / 2
  const halfLength = layout.vehicleLength / 2
  const outline = new THREE.LineBasicMaterial({ color: '#334155', linewidth: 2 })
  const muted = new THREE.MeshBasicMaterial({ color: '#dbe2ea', transparent: true, opacity: 0.82 })
  const glass = new THREE.MeshBasicMaterial({ color: '#b9dff6', transparent: true, opacity: 0.55 })

  group.add(
    makePolyline(
      [
        { x: -halfWidth, y: -halfLength },
        { x: halfWidth, y: -halfLength },
        { x: halfWidth, y: halfLength },
        { x: -halfWidth, y: halfLength },
        { x: -halfWidth, y: -halfLength },
      ],
      outline,
      6,
    ),
  )

  const hud = makeBox(layout.vehicleWidth - 220, layout.hudDepth, glass, 2)
  hud.position.set(0, halfLength - layout.hudDepth / 2 - 80, 2)
  group.add(hud)
  group.add(makeTextSprite('车窗 HUD', 112, '#0f172a', 0, halfLength - 170, 16))

  const trunk = makeBox(layout.vehicleWidth - 320, layout.trunkDepth, muted, 2)
  trunk.position.set(0, -halfLength + layout.trunkDepth / 2 + 70, 2)
  group.add(trunk)
  group.add(makeTextSprite('行李区/后备箱', 96, '#334155', 0, -halfLength + layout.trunkDepth / 2 + 70, 18))

  const railMaterial = new THREE.LineBasicMaterial({ color: '#94a3b8' })
  group.add(makeLine([{ x: 0, y: layout.tableMinY - 240 }, { x: 0, y: layout.tableMaxY + 240 }], railMaterial, 8))
  group.add(makeTextSprite('共享桌导轨', 58, '#64748b', 145, layout.tableMaxY + 330, 16))
  group.add(makeTextSprite('无 B 柱侧窗开口', 58, '#64748b', 0, -halfLength - 160, 16))

  return group
}

function makeTable(layout: VehicleLayout) {
  const group = new THREE.Group()
  group.position.set(0, layout.tableY, 0)

  const fill = new THREE.MeshBasicMaterial({ color: '#f8d37a', transparent: true, opacity: 0.78 })
  const table = makeBox(layout.tableWidth, layout.tableLength, fill, 22)
  table.position.z = 22
  group.add(table)

  const border = new THREE.LineBasicMaterial({ color: '#111827' })
  group.add(makeRectOutline(layout.tableWidth, layout.tableLength, border, 32))
  group.add(makeTextSprite('共享桌', 78, '#111827', 0, 0, 42))
  group.add(makeTextSprite(`${layout.tableWidth} x ${layout.tableLength} x ${layout.tableHeight} mm`, 42, '#7c2d12', 0, -layout.tableLength / 2 - 90, 42))

  return group
}

function makeSweep(layout: VehicleLayout, seat: SeatConfig) {
  const envelope = sweepEnvelope(layout, seat)
  const shape = new THREE.Shape()
  envelope.hull.forEach((point, index) => {
    if (index === 0) {
      shape.moveTo(point.x, point.y)
    } else {
      shape.lineTo(point.x, point.y)
    }
  })
  shape.closePath()

  const geometry = new THREE.ShapeGeometry(shape)
  const material = new THREE.MeshBasicMaterial({
    color: seat.id.includes('front') ? '#bfdbfe' : '#d8b4fe',
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(seat.x, seat.y, 4)
  return mesh
}

function makeSeat(layout: VehicleLayout, seat: SeatConfig, selected: boolean) {
  const group = new THREE.Group()
  group.position.set(seat.x, seat.y, 20)
  group.rotation.z = (-seat.angle * Math.PI) / 180

  const body = new THREE.MeshBasicMaterial({ color: selected ? '#64748b' : seat.color })
  const bolster = new THREE.MeshBasicMaterial({ color: selected ? '#475569' : '#cbd5e1' })
  const accent = new THREE.MeshBasicMaterial({ color: selected ? '#ef4444' : '#0f172a' })
  const transparent = new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.6 })
  const depth = seatDepth(layout)

  const base = makeBox(layout.seatWidth, depth, body, 30)
  base.position.set(0, (layout.seatFrontReach - layout.seatRearReach) / 2, 20)
  base.userData.seatId = seat.id
  group.add(base)

  const back = makeBox(layout.seatWidth, 150, bolster, 34)
  back.position.set(0, -layout.seatRearReach + 75, 26)
  back.userData.seatId = seat.id
  group.add(back)

  const wingHeight = Math.min(390, layout.seatFrontReach - 90)
  ;[-1, 1].forEach((side) => {
    const wing = makeBox(92, wingHeight, bolster, 38)
    wing.position.set(side * (layout.seatWidth / 2 - 46), layout.seatFrontReach - wingHeight / 2, 30)
    wing.userData.seatId = seat.id
    group.add(wing)
  })

  const cutout = makeBox(layout.seatWidth * 0.34, 220, transparent, 42)
  cutout.position.set(0, layout.seatFrontReach - 110, 42)
  group.add(cutout)

  const pivot = new THREE.Mesh(new THREE.CircleGeometry(38, 32), accent)
  pivot.position.set(0, 0, 48)
  pivot.userData.seatId = seat.id
  group.add(pivot)

  const handle = new THREE.Mesh(new THREE.CircleGeometry(54, 32), accent)
  handle.position.set(0, layout.seatFrontReach + 95, 48)
  handle.userData.seatId = seat.id
  group.add(handle)

  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 35, 54), 280, selected ? 0xef4444 : 0x111827, 70, 38)
  group.add(arrow)
  group.add(makeTextSprite(seat.label, 78, '#111827', 0, 115, 60))
  group.add(makeTextSprite(`${seat.angle.toFixed(0)}°`, 46, selected ? '#dc2626' : '#334155', 0, -160, 60))

  const radius = rotationRadius(layout)
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius - 3, radius, 96),
    new THREE.MeshBasicMaterial({ color: selected ? '#ef4444' : '#94a3b8', transparent: true, opacity: selected ? 0.5 : 0.25 }),
  )
  ring.position.z = 8
  group.add(ring)

  return group
}

function makeBox(width: number, height: number, material: THREE.Material, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, 24), material)
  mesh.position.z = z
  return mesh
}

function makeLine(points: { x: number; y: number }[], material: THREE.LineBasicMaterial, z: number) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map((point) => new THREE.Vector3(point.x, point.y, z)))
  return new THREE.Line(geometry, material)
}

function makePolyline(points: { x: number; y: number }[], material: THREE.LineBasicMaterial, z: number) {
  return makeLine(points, material, z)
}

function makeRectOutline(width: number, height: number, material: THREE.LineBasicMaterial, z: number) {
  const halfWidth = width / 2
  const halfHeight = height / 2
  return makePolyline(
    [
      { x: -halfWidth, y: -halfHeight },
      { x: halfWidth, y: -halfHeight },
      { x: halfWidth, y: halfHeight },
      { x: -halfWidth, y: halfHeight },
      { x: -halfWidth, y: -halfHeight },
    ],
    material,
    z,
  )
}

function makeTextSprite(text: string, size: number, color: string, x: number, y: number, z: number) {
  const fontSize = 72
  const padding = 24
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) {
    return new THREE.Sprite()
  }

  context.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`
  const metrics = context.measureText(text)
  canvas.width = Math.ceil(metrics.width + padding * 2)
  canvas.height = fontSize + padding * 2

  context.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", Arial, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = color
  context.fillText(text, canvas.width / 2, canvas.height / 2)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true })
  const sprite = new THREE.Sprite(material)
  sprite.position.set(x, y, z)
  sprite.scale.set(size * (canvas.width / canvas.height), size, 1)
  return sprite
}

function disposeScene(scene: THREE.Scene) {
  const children = [...scene.children]
  children.forEach((child) => {
    scene.remove(child)
    child.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Sprite) {
        object.geometry?.dispose()
        disposeMaterial(object.material)
      }
    })
  })
}

function disposeMaterial(material: THREE.Material | THREE.Material[] | undefined) {
  if (!material) {
    return
  }
  const materials = Array.isArray(material) ? material : [material]
  materials.forEach((item) => {
    if ('map' in item && item.map instanceof THREE.Texture) {
      item.map.dispose()
    }
    item.dispose()
  })
}
