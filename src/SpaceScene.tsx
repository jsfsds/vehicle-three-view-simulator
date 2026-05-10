import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { rotationRadius, seatDepth, type SeatConfig, type VehicleLayout } from './model'

type SpaceSceneProps = {
  layout: VehicleLayout
}

export function SpaceScene({ layout }: SpaceSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const worldRef = useRef<THREE.Group | null>(null)
  const layoutRef = useRef(layout)
  const renderRef = useRef<() => void>(() => undefined)
  const dragRef = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null)

  const rebuildScene = useCallback(() => {
    const scene = sceneRef.current
    if (!scene) {
      return
    }

    disposeScene(scene)
    const world = new THREE.Group()
    world.rotation.x = -0.42
    world.rotation.y = 0.62
    worldRef.current = world
    scene.add(world)

    const currentLayout = layoutRef.current
    world.add(makeVehicleBody(currentLayout))
    world.add(makeFloorGrid(currentLayout))
    world.add(makeTable(currentLayout))
    currentLayout.seats.forEach((seat) => world.add(makeSeat(currentLayout, seat)))

    const light = new THREE.DirectionalLight(0xffffff, 2.8)
    light.position.set(-2600, 3600, 3200)
    scene.add(light)
    scene.add(new THREE.AmbientLight(0xffffff, 1.4))
    renderRef.current()
  }, [])

  useEffect(() => {
    layoutRef.current = layout
    rebuildScene()
  }, [layout, rebuildScene])

  useEffect(() => {
    const host = hostRef.current
    if (!host) {
      return undefined
    }

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#f8fafc')
    const camera = new THREE.PerspectiveCamera(42, 1, 1, 12000)
    camera.position.set(3100, 2600, 5000)
    camera.lookAt(0, 650, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.domElement.className = 'h-full w-full rounded-md bg-slate-50'
    renderer.domElement.style.touchAction = 'none'
    host.appendChild(renderer.domElement)

    rendererRef.current = renderer
    sceneRef.current = scene
    cameraRef.current = camera

    const resize = () => {
      const width = Math.max(1, host.clientWidth)
      const height = Math.max(1, host.clientHeight)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderRef.current()
    }

    const onPointerDown = (event: PointerEvent) => {
      const world = worldRef.current
      if (!world) {
        return
      }
      dragRef.current = { x: event.clientX, y: event.clientY, rx: world.rotation.x, ry: world.rotation.y }
      renderer.domElement.setPointerCapture(event.pointerId)
      renderer.domElement.style.cursor = 'grabbing'
    }

    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current
      const world = worldRef.current
      if (!drag || !world) {
        renderer.domElement.style.cursor = 'grab'
        return
      }
      world.rotation.y = drag.ry + (event.clientX - drag.x) * 0.008
      world.rotation.x = Math.max(-1.05, Math.min(0.08, drag.rx + (event.clientY - drag.y) * 0.006))
      renderRef.current()
    }

    const onPointerUp = (event: PointerEvent) => {
      dragRef.current = null
      if (renderer.domElement.hasPointerCapture(event.pointerId)) {
        renderer.domElement.releasePointerCapture(event.pointerId)
      }
      renderer.domElement.style.cursor = 'grab'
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
  }, [rebuildScene])

  return <div ref={hostRef} className="h-full min-h-[620px] w-full" />
}

function makeVehicleBody(layout: VehicleLayout) {
  const group = new THREE.Group()
  const shellMaterial = new THREE.MeshPhongMaterial({
    color: 0x8ec5ff,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const shell = new THREE.Mesh(new THREE.BoxGeometry(layout.vehicleWidth, layout.vehicleHeight, layout.vehicleLength), shellMaterial)
  shell.position.y = layout.vehicleHeight / 2
  group.add(shell)

  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(shell.geometry),
    new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.62 }),
  )
  edges.position.copy(shell.position)
  group.add(edges)

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(layout.vehicleWidth - 260, layout.vehicleHeight * 0.55, layout.vehicleLength - 650),
    new THREE.MeshPhongMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.13, depthWrite: false }),
  )
  cabin.position.set(0, layout.vehicleHeight * 0.62, 160)
  group.add(cabin)

  return group
}

function makeFloorGrid(layout: VehicleLayout) {
  const group = new THREE.Group()
  const material = new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.85 })
  const halfW = layout.vehicleWidth / 2
  const halfL = layout.vehicleLength / 2

  for (let x = -halfW; x <= halfW; x += 500) {
    group.add(makeLine(new THREE.Vector3(x, 2, -halfL), new THREE.Vector3(x, 2, halfL), material))
  }
  for (let z = -halfL; z <= halfL; z += 500) {
    group.add(makeLine(new THREE.Vector3(-halfW, 2, z), new THREE.Vector3(halfW, 2, z), material))
  }

  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(50, 36, layout.tableMaxY - layout.tableMinY + 520),
    new THREE.MeshPhongMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.72 }),
  )
  rail.position.set(0, 18, (layout.tableMaxY + layout.tableMinY) / 2)
  group.add(rail)
  return group
}

function makeSeat(layout: VehicleLayout, seat: SeatConfig) {
  const group = new THREE.Group()
  group.position.set(seat.x, 0, seat.y)
  group.rotation.y = (-seat.angle * Math.PI) / 180

  const depth = seatDepth(layout)
  const cushion = new THREE.Mesh(
    new THREE.BoxGeometry(layout.seatWidth, 150, depth),
    new THREE.MeshPhongMaterial({ color: seat.id.includes('front') ? 0x64748b : 0x7c8da3, transparent: true, opacity: 0.9 }),
  )
  cushion.position.set(0, 330, (layout.seatFrontReach - layout.seatRearReach) / 2)
  group.add(cushion)

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(layout.seatWidth, layout.seatHeight * 0.72, 130),
    new THREE.MeshPhongMaterial({ color: 0x475569, transparent: true, opacity: 0.82 }),
  )
  back.position.set(0, 720, -layout.seatRearReach + 70)
  back.rotation.x = -0.22
  group.add(back)

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(layout.seatWidth * 0.7, 170, 90),
    new THREE.MeshPhongMaterial({ color: 0x1e293b, transparent: true, opacity: 0.86 }),
  )
  head.position.set(0, layout.seatHeight + 220, -layout.seatRearReach + 20)
  group.add(head)

  const radius = rotationRadius(layout)
  const footprint = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 8, 80),
    new THREE.MeshBasicMaterial({
      color: seat.id.includes('front') ? 0x93c5fd : 0xd8b4fe,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  )
  footprint.position.y = 12
  group.add(footprint)

  return group
}

function makeTable(layout: VehicleLayout) {
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(layout.tableWidth, layout.tableHeight, layout.tableLength),
    new THREE.MeshPhongMaterial({ color: 0xf8d37a, transparent: true, opacity: 0.82 }),
  )
  table.position.set(0, layout.tableHeight / 2, layout.tableY)
  return table
}

function makeLine(start: THREE.Vector3, end: THREE.Vector3, material: THREE.LineBasicMaterial) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), material)
}

function disposeScene(scene: THREE.Scene) {
  const children = [...scene.children]
  children.forEach((child) => {
    scene.remove(child)
    child.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.LineSegments) {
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
  materials.forEach((item) => item.dispose())
}
