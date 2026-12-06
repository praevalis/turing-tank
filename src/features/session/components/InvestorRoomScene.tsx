'use client';

import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

import { createDeskLettering } from '../scene/desk-lettering';

interface InvestorRoomSceneProps {
    clockRef: RefObject<HTMLDivElement | null>;
    dialogueRef: RefObject<HTMLElement | null>;
    onReady: () => void;
    panelRef: RefObject<HTMLElement | null>;
    speakerIndex: number;
}

const sceneColors = {
    accent: '#785a72',
    accentLight: '#b59ab4',
    canvas: '#10141b',
    desk: '#1b1e25',
    darkMetal: '#151820',
    wall: '#141720',
    upholstery: '#1b1c21',
};

export function InvestorRoomScene({
    clockRef,
    dialogueRef,
    onReady,
    panelRef,
    speakerIndex,
}: InvestorRoomSceneProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const onReadyRef = useRef(onReady);
    const speakerIndexRef = useRef(speakerIndex);
    const [sceneUnavailable, setSceneUnavailable] = useState(false);

    useEffect(() => {
        onReadyRef.current = onReady;
    }, [onReady]);

    useEffect(() => {
        speakerIndexRef.current = speakerIndex;
    }, [speakerIndex]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (canvas === null) {
            return undefined;
        }
        const roomElement = canvas.parentElement;
        if (roomElement === null) return undefined;
        const room = roomElement;

        const renderer = new THREE.WebGLRenderer({ antialias: true, canvas });
        renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio, 1.5), 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(sceneColors.canvas);
        scene.fog = new THREE.Fog(sceneColors.canvas, 13, 38);
        const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);
        const chairs: THREE.Group[] = [];
        const seatLights: THREE.PointLight[] = [];
        const wallWashes: THREE.SpotLight[] = [];
        const disposableMaterials: THREE.Material[] = [];
        const disposableGeometries: THREE.BufferGeometry[] = [];
        const disposableTextures: THREE.Texture[] = [];
        let animationFrame = 0;
        let disposed = false;

        const upholstery = material(
            new THREE.MeshStandardMaterial({
                color: sceneColors.upholstery,
                roughness: 0.72,
                metalness: 0.02,
            }),
        );
        const metal = material(
            new THREE.MeshStandardMaterial({
                color: sceneColors.darkMetal,
                roughness: 0.6,
                metalness: 0.35,
            }),
        );
        const desktop = material(
            new THREE.MeshStandardMaterial({
                color: sceneColors.desk,
                roughness: 0.48,
                metalness: 0.12,
            }),
        );
        const deskFront = material(
            new THREE.MeshStandardMaterial({
                color: '#10131a',
                roughness: 0.8,
                side: THREE.DoubleSide,
            }),
        );
        const wallMaterial = material(
            new THREE.MeshStandardMaterial({ color: sceneColors.wall, roughness: 1 }),
        );

        function material<T extends THREE.Material>(value: T): T {
            disposableMaterials.push(value);
            return value;
        }

        function geometry<T extends THREE.BufferGeometry>(value: T): T {
            disposableGeometries.push(value);
            return value;
        }

        function texture<T extends THREE.Texture>(value: T): T {
            disposableTextures.push(value);
            return value;
        }

        function roundedBox(width: number, height: number, depth: number, radius = 0.08) {
            const shape = new THREE.Shape();
            const x = -width / 2;
            const y = -height / 2;
            shape.moveTo(x + radius, y);
            shape.lineTo(x + width - radius, y);
            shape.quadraticCurveTo(x + width, y, x + width, y + radius);
            shape.lineTo(x + width, y + height - radius);
            shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
            shape.lineTo(x + radius, y + height);
            shape.quadraticCurveTo(x, y + height, x, y + height - radius);
            shape.lineTo(x, y + radius);
            shape.quadraticCurveTo(x, y, x + radius, y);
            const bevel = Math.min(radius / 2, depth / 4);
            return geometry(
                new THREE.ExtrudeGeometry(shape, {
                    bevelEnabled: true,
                    bevelSegments: 8,
                    bevelSize: bevel,
                    bevelThickness: bevel,
                    curveSegments: 12,
                    depth: depth - bevel * 2,
                    steps: 1,
                }).translate(0, 0, -(depth - bevel * 2) / 2),
            );
        }

        function part<T extends THREE.Object3D>(
            parent: THREE.Object3D,
            value: T,
            x: number,
            y: number,
            z: number,
        ): T {
            value.position.set(x, y, z);
            if (value instanceof THREE.Mesh) {
                value.castShadow = true;
                value.receiveShadow = true;
            }
            parent.add(value);
            return value;
        }

        function mesh(
            parent: THREE.Object3D,
            value: THREE.BufferGeometry,
            surface: THREE.Material,
            x: number,
            y: number,
            z: number,
        ) {
            return part(parent, new THREE.Mesh(value, surface), x, y, z);
        }

        function createChair() {
            const chair = new THREE.Group();
            const back = mesh(chair, roundedBox(1.48, 1.64, 0.34, 0.22), upholstery, 0, 1.53, -0.3);
            back.rotation.x = -0.1;
            mesh(chair, roundedBox(1.3, 0.22, 1.12, 0.15), upholstery, 0, 0.74, 0.16);
            for (const side of [-1, 1]) {
                const arm = mesh(
                    chair,
                    roundedBox(0.34, 0.42, 1.02, 0.15),
                    upholstery,
                    side * 0.77,
                    0.95,
                    0.12,
                );
                arm.rotation.z = -side * 0.04;
                for (const z of [-0.25, 0.5]) {
                    const leg = mesh(
                        chair,
                        geometry(new THREE.CylinderGeometry(0.03, 0.04, 0.62, 8)),
                        metal,
                        side * 0.58,
                        0.34,
                        z,
                    );
                    leg.rotation.z = side * 0.14;
                    leg.rotation.x = z > 0 ? -0.14 : 0.14;
                }
            }
            scene.add(chair);
            chairs.push(chair);
        }

        const arcCenter = 6.5;
        const arcAngle = 0.68;
        const deskInnerRadius = 5.05;
        const deskOuterRadius = 6.15;
        const panelForwardOffset = 1.2;

        function deskFootprint(innerRadius: number, outerRadius: number, limit: number) {
            const shape = new THREE.Shape();
            const arcSegments = 64;
            for (let index = 0; index <= arcSegments; index += 1) {
                const angle = -limit + (index / arcSegments) * limit * 2;
                const x = Math.sin(angle) * innerRadius;
                const z = arcCenter - Math.cos(angle) * innerRadius;
                if (index === 0) shape.moveTo(x, z);
                else shape.lineTo(x, z);
            }
            const endDepth = (outerRadius - innerRadius) * 0.5;
            const sin = Math.sin(limit);
            const cos = Math.cos(limit);
            shape.bezierCurveTo(
                sin * innerRadius + cos * endDepth,
                arcCenter - cos * innerRadius + sin * endDepth,
                sin * outerRadius + cos * endDepth,
                arcCenter - cos * outerRadius + sin * endDepth,
                sin * outerRadius,
                arcCenter - cos * outerRadius,
            );
            for (let index = arcSegments - 1; index >= 0; index -= 1) {
                const angle = -limit + (index / arcSegments) * limit * 2;
                shape.lineTo(
                    Math.sin(angle) * outerRadius,
                    arcCenter - Math.cos(angle) * outerRadius,
                );
            }
            shape.bezierCurveTo(
                -sin * outerRadius - cos * endDepth,
                arcCenter - cos * outerRadius + sin * endDepth,
                -sin * innerRadius - cos * endDepth,
                arcCenter - cos * innerRadius + sin * endDepth,
                -sin * innerRadius,
                arcCenter - cos * innerRadius,
            );
            shape.closePath();
            return shape;
        }

        createChair();
        createChair();
        createChair();

        const desk = new THREE.Group();
        const deskShape = deskFootprint(deskInnerRadius, deskOuterRadius, arcAngle);
        const top = mesh(
            desk,
            geometry(
                new THREE.ExtrudeGeometry(deskShape, {
                    bevelEnabled: true,
                    bevelSegments: 2,
                    bevelSize: 0.018,
                    bevelThickness: 0.018,
                    depth: 0.09,
                    steps: 1,
                }),
            ),
            desktop,
            0,
            1.23,
            0,
        );
        top.rotation.x = Math.PI / 2;
        const body = mesh(
            desk,
            geometry(
                new THREE.ExtrudeGeometry(
                    deskFootprint(
                        deskInnerRadius + 0.045,
                        deskOuterRadius - 0.045,
                        arcAngle - 0.008,
                    ),
                    {
                        bevelEnabled: true,
                        bevelSegments: 4,
                        bevelSize: 0.025,
                        bevelThickness: 0.025,
                        curveSegments: 16,
                        depth: 1.15,
                        steps: 1,
                    },
                ),
            ),
            deskFront,
            0,
            1.175,
            0,
        );
        body.rotation.x = Math.PI / 2;
        const deskLettering = createDeskLettering(deskInnerRadius, arcCenter);
        desk.add(deskLettering);
        scene.add(desk);

        const floor = mesh(
            scene,
            geometry(new THREE.PlaneGeometry(60, 60)),
            material(
                new THREE.MeshStandardMaterial({
                    color: '#171a23',
                    metalness: 0.15,
                    roughness: 0.66,
                }),
            ),
            0,
            0,
            0,
        );
        floor.rotation.x = -Math.PI / 2;

        const backdrop = new THREE.Group();
        const wallZ = -7.8;
        const stoneCanvas = document.createElement('canvas');
        stoneCanvas.width = 1024;
        stoneCanvas.height = 1024;
        const stoneContext = stoneCanvas.getContext('2d');
        const reliefCanvas = document.createElement('canvas');
        reliefCanvas.width = 1024;
        reliefCanvas.height = 1024;
        const reliefContext = reliefCanvas.getContext('2d');
        if (stoneContext !== null && reliefContext !== null) {
            const stonePixels = stoneContext.createImageData(1024, 1024);
            const reliefPixels = reliefContext.createImageData(1024, 1024);
            for (let y = 0; y < 1024; y += 1) {
                for (let x = 0; x < 1024; x += 1) {
                    const grain = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
                    const fine = (grain - Math.floor(grain) - 0.5) * 6;
                    const value = 129 + fine;
                    const relief = 128 + fine;
                    const pixel = (y * 1024 + x) * 4;
                    stonePixels.data.set([value, value - 4, value + 2, 255], pixel);
                    reliefPixels.data.set([relief, relief, relief, 255], pixel);
                }
            }
            stoneContext.putImageData(stonePixels, 0, 0);
            reliefContext.putImageData(reliefPixels, 0, 0);
        }
        const stoneTexture = texture(new THREE.CanvasTexture(stoneCanvas));
        stoneTexture.colorSpace = THREE.SRGBColorSpace;
        stoneTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        const stoneRelief = texture(new THREE.CanvasTexture(reliefCanvas));
        const pierSurface = material(
            new THREE.MeshStandardMaterial({ color: '#302a33', metalness: 0.15, roughness: 0.65 }),
        );
        const revealSurface = material(
            new THREE.MeshStandardMaterial({ color: '#15141c', roughness: 0.9 }),
        );
        const bronzeSurface = material(
            new THREE.MeshStandardMaterial({ color: '#625b62', metalness: 0.55, roughness: 0.42 }),
        );
        const recessedLight = material(
            new THREE.MeshStandardMaterial({
                color: '#9b7991',
                emissive: '#9b7991',
                emissiveIntensity: 0.4,
                roughness: 0.6,
            }),
        );
        const stoneSurface = material(
            new THREE.MeshStandardMaterial({
                bumpMap: stoneRelief,
                bumpScale: 0.025,
                color: '#92868f',
                map: stoneTexture,
                metalness: 0.025,
                roughness: 0.84,
            }),
        );
        part(
            backdrop,
            new THREE.Mesh(geometry(new THREE.BoxGeometry(120, 10, 0.4)), wallMaterial),
            0,
            5,
            wallZ,
        );
        const bayWidth = 19.2;
        for (let bay = -3; bay <= 3; bay += 1) {
            const center = bay * bayWidth;
            mesh(
                backdrop,
                geometry(new THREE.BoxGeometry(bayWidth - 0.7, 3.65, 0.12)),
                revealSurface,
                center,
                2.05,
                wallZ + 0.28,
            );
            const slabGeometry = roundedBox(bayWidth - 1.25, 3.12, 0.24, 0.045);
            const slabPositions = slabGeometry.getAttribute('position');
            const slabUvs = slabGeometry.getAttribute('uv');
            for (let index = 0; index < slabPositions.count; index += 1) {
                slabUvs.setXY(
                    index,
                    slabPositions.getX(index) / (bayWidth - 1.25) + 0.5,
                    slabPositions.getY(index) / 3.12 + 0.5,
                );
            }
            const slab = mesh(backdrop, slabGeometry, stoneSurface, center, 2.05, wallZ + 0.43);
            slab.castShadow = false;
            for (const side of [-1, 1]) {
                const edgeX = center + side * (bayWidth / 2 - 0.51);
                mesh(
                    backdrop,
                    geometry(new THREE.BoxGeometry(0.06, 3.3, 0.32)),
                    bronzeSurface,
                    edgeX,
                    2.05,
                    wallZ + 0.44,
                );
                mesh(
                    backdrop,
                    geometry(new THREE.BoxGeometry(0.12, 3.18, 0.1)),
                    revealSurface,
                    edgeX - side * 0.12,
                    2.05,
                    wallZ + 0.34,
                );
                mesh(
                    backdrop,
                    geometry(new THREE.BoxGeometry(0.018, 3.1, 0.015)),
                    recessedLight,
                    edgeX - side * 0.12,
                    2.05,
                    wallZ + 0.395,
                );
            }
            const pierX = center + bayWidth / 2;
            const pier = mesh(
                backdrop,
                geometry(new THREE.BoxGeometry(0.72, 4.15, 0.62)),
                pierSurface,
                pierX,
                2.075,
                wallZ + 0.48,
            );
            pier.castShadow = false;
            for (let flute = -3; flute <= 3; flute += 1) {
                const fin = mesh(
                    backdrop,
                    geometry(new THREE.BoxGeometry(0.035, 4.05, 0.09)),
                    bronzeSurface,
                    pierX + flute * 0.085,
                    2.075,
                    wallZ + 0.83,
                );
                fin.castShadow = false;
            }
            if (Math.abs(bay) <= 1) {
                const wallWash = new THREE.SpotLight('#b59ab4', 48, 14, 1.05, 1, 2);
                wallWash.position.set(center, 5, wallZ + 4);
                wallWash.target.position.set(center, 1.8, wallZ + 0.4);
                backdrop.add(wallWash, wallWash.target);
                wallWashes.push(wallWash);
            }
        }
        mesh(
            backdrop,
            geometry(new THREE.BoxGeometry(120, 0.36, 0.85)),
            pierSurface,
            0,
            0.18,
            wallZ + 0.45,
        );
        mesh(
            backdrop,
            geometry(new THREE.BoxGeometry(120, 0.08, 0.35)),
            revealSurface,
            0,
            0.4,
            wallZ + 0.35,
        );
        mesh(
            backdrop,
            geometry(new THREE.BoxGeometry(120, 0.24, 0.85)),
            pierSurface,
            0,
            4.05,
            wallZ + 0.45,
        );
        mesh(
            backdrop,
            geometry(new THREE.BoxGeometry(120, 0.018, 0.035)),
            recessedLight,
            0,
            3.91,
            wallZ + 0.4,
        );
        backdrop.traverse((object) => {
            if (object instanceof THREE.Mesh && object !== undefined) {
                object.castShadow = false;
            }
        });
        scene.add(backdrop);

        const ceiling = mesh(
            scene,
            geometry(new THREE.BoxGeometry(24, 0.15, 28)),
            wallMaterial,
            0,
            6.5,
            2,
        );
        ceiling.castShadow = false;
        ceiling.receiveShadow = false;

        scene.add(new THREE.HemisphereLight('#a9adb8', '#10141b', 0.7));
        const key = new THREE.DirectionalLight('#d3d4df', 1.7);
        key.position.set(-4, 7, 6);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.left = -8;
        key.shadow.camera.right = 8;
        key.shadow.camera.top = 6;
        key.shadow.camera.bottom = -5;
        key.shadow.normalBias = 0.04;
        scene.add(key);
        const rim = new THREE.DirectionalLight('#b5a8b5', 3.3);
        rim.position.set(1, 5, -3);
        scene.add(rim);
        const fill = new THREE.DirectionalLight('#aeb6c7', 0.9);
        fill.position.set(5, 3, 5);
        scene.add(fill);
        const fasciaFill = new THREE.SpotLight('#d3d4df', 20, 9, 1, 0.85, 2);
        fasciaFill.position.set(-2, 1.4, 6);
        fasciaFill.target.position.set(0, 0.64, panelForwardOffset + 1.4);
        scene.add(fasciaFill, fasciaFill.target);
        const wash = new THREE.PointLight(sceneColors.accent, 16, 16, 2);
        wash.position.set(0, 3.5, -2);
        scene.add(wash);
        for (const chair of chairs) {
            const light = new THREE.PointLight(sceneColors.accentLight, 4, 5, 2);
            scene.add(light);
            seatLights.push(light);
            light.position.set(chair.position.x, 2.7, chair.position.z + 1);
        }

        function resize(target: HTMLElement) {
            const width = target.clientWidth;
            const height = target.clientHeight;
            const mobile = width < 768;
            const dialogue = dialogueRef.current;
            const panelTop = panelRef.current?.getBoundingClientRect().top ?? height * 0.45;
            const sceneHeight = mobile
                ? Math.max(64, panelTop - (dialogue?.offsetHeight ?? 0) - 84)
                : Math.max(100, panelTop - 88);
            const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            const span = 11.4;
            const distance = Math.max(
                8.5,
                (mobile ? panelForwardOffset : 0) + span / (2 * halfFov * (width / height)),
                (mobile ? panelForwardOffset : 0) + (3.2 * height) / (2 * halfFov * sceneHeight),
            );
            chairs.forEach((chair, index) => {
                const angle = (index - 1) * 0.46;
                const chairRadius = 7.2;
                chair.position.set(
                    Math.sin(angle) * chairRadius,
                    0.04,
                    arcCenter - Math.cos(angle) * chairRadius + panelForwardOffset,
                );
                chair.rotation.y = -angle;
                seatLights[index]?.position.set(chair.position.x, 2.7, chair.position.z + 1);
            });
            desk.position.z = panelForwardOffset;
            backdrop.scale.set(1, 1, 1);
            backdrop.position.set(0, 0, 0);
            wallWashes.forEach((light, index) => {
                light.visible = !mobile || index === 1;
                light.intensity = mobile ? 72 : 48;
            });
            if (scene.fog instanceof THREE.Fog) {
                scene.fog.near = mobile ? distance - 3 : 13;
                scene.fog.far = mobile ? distance + 28 : 38;
            }
            camera.aspect = width / height;
            camera.position.set(0, 1.75, distance);
            camera.lookAt(0, 1.3, 0);
            camera.clearViewOffset();
            camera.updateProjectionMatrix();
            const deskBottom = new THREE.Vector3(
                0,
                0,
                arcCenter - Math.cos(arcAngle) * deskInnerRadius + panelForwardOffset,
            ).project(camera);
            const targetBottom = panelTop - 16;
            const offset = ((1 - deskBottom.y) * height) / 2 - targetBottom;
            camera.setViewOffset(width, height, 0, offset, width, height);
            camera.updateProjectionMatrix();
            renderer.setSize(width, height, false);
        }

        function render() {
            if (disposed) return;
            const dialogue = dialogueRef.current;
            const clock = clockRef.current;
            if (dialogue !== null) {
                const width = room.clientWidth;
                const height = room.clientHeight;
                const mobile = width < 768;
                const activeChair = chairs[speakerIndexRef.current] ?? chairs[0];
                if (activeChair === undefined) return;
                const point = new THREE.Vector3(
                    activeChair.position.x,
                    2.55,
                    activeChair.position.z,
                ).project(camera);
                const anchorX = ((point.x + 1) * width) / 2;
                if (!mobile) {
                    const bubbleWidth = dialogue.offsetWidth;
                    const clockLeft = clock?.getBoundingClientRect().left ?? width;
                    const left = Math.max(
                        24,
                        Math.min(
                            width - bubbleWidth - 24,
                            anchorX - bubbleWidth / 2,
                            clockLeft - bubbleWidth - 16,
                        ),
                    );
                    dialogue.style.left = `${left}px`;
                    dialogue.style.right = 'auto';
                    dialogue.style.top = `${Math.max(
                        48,
                        ((1 - point.y) * height) / 2 - dialogue.offsetHeight - 12,
                    )}px`;
                    dialogue.style.setProperty(
                        '--dialogue-tail-x',
                        `${Math.max(24, Math.min(bubbleWidth - 32, anchorX - left))}px`,
                    );
                } else {
                    dialogue.style.left = '';
                    dialogue.style.right = '';
                    dialogue.style.top = `${height <= 560 ? 60 : 72}px`;
                    dialogue.style.setProperty(
                        '--dialogue-tail-x',
                        `${Math.max(24, Math.min(dialogue.offsetWidth - 32, anchorX - 16))}px`,
                    );
                }
            }
            seatLights.forEach((light, index) => {
                light.intensity = index === speakerIndexRef.current ? 10 : 4;
            });
            renderer.render(scene, camera);
            animationFrame = window.requestAnimationFrame(render);
        }

        const resizeObserver = new ResizeObserver(() => resize(roomElement));
        resizeObserver.observe(roomElement);
        const mutationObserver = new MutationObserver(() => resize(roomElement));
        mutationObserver.observe(roomElement, { childList: true });
        const handleContextLost = (event: Event) => {
            event.preventDefault();
            setSceneUnavailable(true);
            roomElement.dataset.scene = 'unavailable';
        };
        const handleContextRestored = () => {
            setSceneUnavailable(false);
            roomElement.dataset.scene = 'ready';
            resize(roomElement);
            onReadyRef.current();
        };
        canvas.addEventListener('webglcontextlost', handleContextLost);
        canvas.addEventListener('webglcontextrestored', handleContextRestored);
        seatLights.forEach((light, index) => {
            light.intensity = index === speakerIndexRef.current ? 10 : 4;
        });
        roomElement.dataset.scene = 'ready';
        resize(roomElement);
        onReadyRef.current();
        render();
        const firstLayoutFrame = window.requestAnimationFrame(() => resize(roomElement));
        const secondLayoutFrame = window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => resize(roomElement));
        });
        void document.fonts.ready.then(() => {
            if (!disposed) resize(roomElement);
        });

        return () => {
            disposed = true;
            window.cancelAnimationFrame(animationFrame);
            window.cancelAnimationFrame(firstLayoutFrame);
            window.cancelAnimationFrame(secondLayoutFrame);
            resizeObserver.disconnect();
            mutationObserver.disconnect();
            canvas.removeEventListener('webglcontextlost', handleContextLost);
            canvas.removeEventListener('webglcontextrestored', handleContextRestored);
            renderer.dispose();
            disposableGeometries.forEach((value) => value.dispose());
            disposableTextures.forEach((value) => value.dispose());
            disposableMaterials.forEach((value) => {
                if ('map' in value && value.map instanceof THREE.Texture) {
                    value.map.dispose();
                }
                value.dispose();
            });
            deskLettering.traverse((object) => {
                if (!(object instanceof THREE.Mesh)) return;
                object.geometry.dispose();
                const materials = Array.isArray(object.material)
                    ? object.material
                    : [object.material];
                materials.forEach((value) => value.dispose());
            });
        };
    }, [clockRef, dialogueRef, panelRef]);

    return (
        <>
            <canvas
                aria-label="A three-dimensional investor room with three chairs across a desk, viewed from the founder's position"
                className="absolute inset-0 size-full"
                ref={canvasRef}
                role="img"
            />
            {sceneUnavailable && (
                <div className="absolute inset-x-4 top-1/2 z-10 mx-auto max-w-md -translate-y-1/2 rounded-md border border-accent-light-muted bg-surface-raised/95 px-5 py-4 text-center text-sm shadow-surface">
                    The room graphics were interrupted. Refresh the page to try again.
                </div>
            )}
        </>
    );
}
