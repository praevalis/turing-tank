import * as THREE from 'three';

// Continuous glyph outlines preserve the mockup's shallow, curved Turing Tank wordmark.
const deskLetterOutlines: ReadonlyArray<readonly [number, number, number]> = [
    [30.873, -119.4961, 0],
    [30.873, -40.9922, 1],
    [2.8359, -40.9922, 1],
    [2.8359, -25.0078, 1],
    [77.9238, -25.0078, 1],
    [77.9238, -40.9922, 1],
    [49.9512, -40.9922, 1],
    [49.9512, -119.4961, 161],
    [90.1055, -25.0078, 0],
    [109.1836, -25.0078, 1],
    [109.1836, -76.1836, 1],
    [109.1836, -84.3047, 3],
    [109.4199, -89.5684, 3],
    [109.8926, -91.9746, 3],
    [110.709, -95.8418, 3],
    [112.6533, -98.9463, 3],
    [115.7256, -101.2881, 3],
    [118.7978, -103.6299, 3],
    [122.998, -104.8008, 3],
    [128.3262, -104.8008, 3],
    [133.7402, -104.8008, 3],
    [137.8223, -103.6943, 3],
    [140.5723, -101.4814, 3],
    [143.3223, -99.2686, 3],
    [144.9765, -96.5508, 3],
    [145.5352, -93.3281, 3],
    [146.0937, -90.1055, 3],
    [146.373, -84.7559, 3],
    [146.373, -77.2793, 3],
    [146.373, -25.0078, 1],
    [165.4512, -25.0078, 1],
    [165.4512, -74.6367, 1],
    [165.4512, -85.9805, 3],
    [164.9355, -93.9941, 3],
    [163.9043, -98.6777, 3],
    [162.873, -103.3613, 3],
    [160.9717, -107.3145, 3],
    [158.2002, -110.5371, 3],
    [155.4287, -113.7598, 3],
    [151.7227, -116.3271, 3],
    [147.082, -118.2393, 3],
    [142.4414, -120.1514, 3],
    [136.3828, -121.1074, 3],
    [128.9062, -121.1074, 3],
    [119.8828, -121.1074, 3],
    [113.04, -120.0654, 3],
    [108.3779, -117.9814, 3],
    [103.7158, -115.8975, 3],
    [100.0312, -113.1903, 3],
    [97.3242, -109.8604, 3],
    [94.6172, -106.5303, 3],
    [92.834, -103.0391, 3],
    [91.9746, -99.3867, 3],
    [90.7285, -93.9727, 3],
    [90.1055, -85.9805, 3],
    [90.1055, -75.4102, 163],
    [185.625, -119.4961, 0],
    [185.625, -25.0078, 1],
    [225.7793, -25.0078, 1],
    [235.8769, -25.0078, 3],
    [243.2139, -25.8564, 3],
    [247.79, -27.5537, 3],
    [252.3662, -29.251, 3],
    [256.0293, -32.2695, 3],
    [258.7793, -36.6094, 3],
    [261.5293, -40.9492, 3],
    [262.9043, -45.9121, 3],
    [262.9043, -51.498, 3],
    [262.9043, -58.5879, 3],
    [260.8203, -64.4424, 3],
    [256.6523, -69.0615, 3],
    [252.4844, -73.6807, 3],
    [246.2539, -76.5918, 3],
    [237.9609, -77.7949, 3],
    [242.0859, -80.2012, 3],
    [245.4912, -82.8438, 3],
    [248.1768, -85.7227, 3],
    [250.8623, -88.6016, 3],
    [254.4824, -93.7148, 3],
    [259.0371, -101.0625, 3],
    [270.5742, -119.4961, 1],
    [247.7578, -119.4961, 1],
    [233.9648, -98.9355, 1],
    [229.0664, -91.5879, 3],
    [225.7148, -86.958, 3],
    [223.9102, -85.0459, 3],
    [222.1055, -83.1338, 3],
    [220.1933, -81.8232, 3],
    [218.1738, -81.1143, 3],
    [216.1543, -80.4053, 3],
    [212.9531, -80.0508, 3],
    [208.5703, -80.0508, 3],
    [204.7031, -80.0508, 1],
    [204.7031, -119.4961, 129],
    [204.7031, -64.9688, 0],
    [218.8184, -64.9688, 1],
    [227.9707, -64.9688, 3],
    [233.6855, -64.582, 3],
    [235.9629, -63.8086, 3],
    [238.2402, -63.0352, 3],
    [240.0234, -61.7031, 3],
    [241.3125, -59.8125, 3],
    [242.6016, -57.9219, 3],
    [243.2461, -55.5586, 3],
    [243.2461, -52.7227, 3],
    [243.2461, -49.543, 3],
    [242.3974, -46.9756, 3],
    [240.7002, -45.0205, 3],
    [239.0029, -43.0654, 3],
    [236.6074, -41.8301, 3],
    [233.5137, -41.3145, 3],
    [231.9668, -41.0996, 3],
    [227.3262, -40.9922, 3],
    [219.5918, -40.9922, 3],
    [204.7031, -40.9922, 161],
    [280.3066, -119.4961, 0],
    [280.3066, -25.0078, 1],
    [299.3848, -25.0078, 1],
    [299.3848, -119.4961, 161],
    [317.7539, -119.4961, 0],
    [317.7539, -25.0078, 1],
    [336.3164, -25.0078, 1],
    [374.9883, -88.1074, 1],
    [374.9883, -25.0078, 1],
    [392.7129, -25.0078, 1],
    [392.7129, -119.4961, 1],
    [373.5703, -119.4961, 1],
    [335.4785, -57.8789, 1],
    [335.4785, -119.4961, 161],
    [456.8438, -84.7559, 0],
    [456.8438, -68.8359, 1],
    [497.9648, -68.8359, 1],
    [497.9648, -106.4766, 3],
    [493.9688, -110.3438, 3],
    [488.1787, -113.749, 3],
    [480.5947, -116.6924, 3],
    [473.0107, -119.6357, 3],
    [465.33, -121.1074, 3],
    [457.5527, -121.1074, 3],
    [447.6699, -121.1074, 3],
    [439.0547, -119.0342, 3],
    [431.707, -114.8877, 3],
    [424.3594, -110.7412, 3],
    [418.8379, -104.8115, 3],
    [415.1426, -97.0986, 3],
    [411.4472, -89.3857, 3],
    [409.5996, -80.9961, 3],
    [409.5996, -71.9297, 3],
    [409.5996, -62.0898, 3],
    [411.6621, -53.3457, 3],
    [415.7871, -45.6973, 3],
    [419.9121, -38.0488, 3],
    [425.9492, -32.1836, 3],
    [433.8984, -28.1016, 3],
    [439.957, -24.9648, 3],
    [447.498, -23.3965, 3],
    [456.5215, -23.3965, 3],
    [468.252, -23.3965, 3],
    [477.415, -25.8564, 3],
    [484.0107, -30.7764, 3],
    [490.6064, -35.6963, 3],
    [494.8496, -42.4961, 3],
    [496.7402, -51.1758, 3],
    [477.791, -54.7207, 1],
    [476.459, -50.0801, 3],
    [473.9561, -46.417, 3],
    [470.2822, -43.7314, 3],
    [466.6084, -41.0459, 3],
    [462.0215, -39.7031, 3],
    [456.5215, -39.7031, 3],
    [448.1855, -39.7031, 3],
    [441.5576, -42.3457, 3],
    [436.6377, -47.6309, 3],
    [431.7177, -52.916, 3],
    [429.2578, -60.7578, 3],
    [429.2578, -71.1562, 3],
    [429.2578, -82.3711, 3],
    [431.75, -90.7822, 3],
    [436.7344, -96.3896, 3],
    [441.7187, -101.9971, 3],
    [448.25, -104.8008, 3],
    [456.3281, -104.8008, 3],
    [460.3242, -104.8008, 3],
    [464.331, -104.0166, 3],
    [468.3486, -102.4482, 3],
    [472.3662, -100.8799, 3],
    [475.8144, -98.9785, 3],
    [478.6934, -96.7441, 3],
    [478.6934, -84.7559, 161],
    [573.5039, -119.4961, 0],
    [573.5039, -40.9922, 1],
    [545.4668, -40.9922, 1],
    [545.4668, -25.0078, 1],
    [620.5547, -25.0078, 1],
    [620.5547, -40.9922, 1],
    [592.582, -40.9922, 1],
    [592.582, -119.4961, 161],
    [708.2754, -119.4961, 0],
    [687.5215, -119.4961, 1],
    [679.2715, -98.0332, 1],
    [641.502, -98.0332, 1],
    [633.7031, -119.4961, 1],
    [613.4648, -119.4961, 1],
    [650.2676, -25.0078, 1],
    [670.4414, -25.0078, 129],
    [673.1484, -82.1133, 0],
    [660.1289, -47.0508, 1],
    [647.3672, -82.1133, 161],
    [718.5879, -119.4961, 0],
    [718.5879, -25.0078, 1],
    [737.1504, -25.0078, 1],
    [775.8223, -88.1074, 1],
    [775.8223, -25.0078, 1],
    [793.5469, -25.0078, 1],
    [793.5469, -119.4961, 1],
    [774.4043, -119.4961, 1],
    [736.3125, -57.8789, 1],
    [736.3125, -119.4961, 161],
    [813.9785, -119.4961, 0],
    [813.9785, -25.0078, 1],
    [833.0566, -25.0078, 1],
    [833.0566, -66.9668, 1],
    [871.5996, -25.0078, 1],
    [897.252, -25.0078, 1],
    [861.6738, -61.8105, 1],
    [899.1855, -119.4961, 1],
    [874.5, -119.4961, 1],
    [848.5254, -75.1523, 1],
    [833.0566, -90.9434, 1],
    [833.0566, -119.4961, 161],
];

/** Creates the mockup's raised wordmark and wraps it around the curved desk face. */
export function createDeskLettering(innerRadius: number, arcCenter: number): THREE.Group {
    const path = new THREE.ShapePath();
    for (let index = 0; index < deskLetterOutlines.length; index += 1) {
        const outline = deskLetterOutlines[index];
        if (outline === undefined) continue;
        const [x, y, type] = outline;
        const command = type & 7;
        let closesPath = (type & 128) !== 0;
        if (command === 0) path.moveTo(x / 1000, y / 1000);
        else if (command === 1) path.lineTo(x / 1000, y / 1000);
        else if (command === 3) {
            const control = deskLetterOutlines[index + 1];
            const end = deskLetterOutlines[index + 2];
            if (control === undefined || end === undefined) break;
            path.bezierCurveTo(
                x / 1000,
                y / 1000,
                control[0] / 1000,
                control[1] / 1000,
                end[0] / 1000,
                end[1] / 1000,
            );
            index += 2;
            closesPath = ((deskLetterOutlines[index]?.[2] ?? 0) & 128) !== 0;
        }
        if (closesPath) path.currentPath?.closePath();
    }

    const shapes = path.toShapes();
    const boundsGeometry = new THREE.ShapeGeometry(shapes, 32);
    boundsGeometry.computeBoundingBox();
    const bounds = boundsGeometry.boundingBox;
    if (bounds === null) {
        boundsGeometry.dispose();
        return new THREE.Group();
    }

    const scale = 0.42 / (bounds.max.y - bounds.min.y);
    const horizontalScale = 4.2 / (bounds.max.x - bounds.min.x);
    const centerX = (bounds.min.x + bounds.max.x) / 2;
    const centerY = (bounds.min.y + bounds.max.y) / 2;
    const sourceGeometry = new THREE.ExtrudeGeometry(shapes, {
        bevelEnabled: true,
        bevelSegments: 5,
        bevelSize: 0.008 / scale,
        bevelThickness: 0.006,
        curveSegments: 32,
        depth: 0.08,
        steps: 1,
    });
    sourceGeometry.applyMatrix4(new THREE.Matrix4().makeScale(horizontalScale, scale, 1));

    const sourcePositions = sourceGeometry.getAttribute('position');
    const sourceNormals = sourceGeometry.getAttribute('normal');
    const averagedNormals = new Map<string, THREE.Vector3>();
    const normalKeys: string[] = [];
    for (const group of sourceGeometry.groups) {
        for (let index = group.start; index < group.start + group.count; index += 1) {
            const key = `${group.materialIndex}:${sourcePositions.getX(index).toFixed(6)},${sourcePositions.getY(index).toFixed(6)},${sourcePositions.getZ(index).toFixed(6)}`;
            const normal = averagedNormals.get(key) ?? new THREE.Vector3();
            normal.add(new THREE.Vector3().fromBufferAttribute(sourceNormals, index));
            averagedNormals.set(key, normal);
            normalKeys[index] = key;
        }
    }

    const positions: number[] = [];
    const normals: number[] = [];
    const curved = new THREE.BufferGeometry();

    function triangle(
        first: THREE.Vector3,
        second: THREE.Vector3,
        third: THREE.Vector3,
        firstNormal: THREE.Vector3,
        secondNormal: THREE.Vector3,
        thirdNormal: THREE.Vector3,
        depth = 0,
    ) {
        const edges = [
            first.distanceToSquared(second),
            second.distanceToSquared(third),
            third.distanceToSquared(first),
        ];
        const longest = Math.max(...edges);
        if (longest > 0.05 * 0.05 && depth < 12) {
            if (longest === edges[0]) {
                const midpoint = first.clone().add(second).multiplyScalar(0.5);
                const normal = firstNormal.clone().add(secondNormal).normalize();
                triangle(first, midpoint, third, firstNormal, normal, thirdNormal, depth + 1);
                triangle(midpoint, second, third, normal, secondNormal, thirdNormal, depth + 1);
            } else if (longest === edges[1]) {
                const midpoint = second.clone().add(third).multiplyScalar(0.5);
                const normal = secondNormal.clone().add(thirdNormal).normalize();
                triangle(first, second, midpoint, firstNormal, secondNormal, normal, depth + 1);
                triangle(first, midpoint, third, firstNormal, normal, thirdNormal, depth + 1);
            } else {
                const midpoint = third.clone().add(first).multiplyScalar(0.5);
                const normal = thirdNormal.clone().add(firstNormal).normalize();
                triangle(first, second, midpoint, firstNormal, secondNormal, normal, depth + 1);
                triangle(midpoint, second, third, normal, secondNormal, thirdNormal, depth + 1);
            }
            return;
        }

        for (const [point, normal] of [
            [first, firstNormal],
            [second, secondNormal],
            [third, thirdNormal],
        ] as const) {
            const baseRadius = innerRadius + 0.023;
            const angle = (point.x - centerX * horizontalScale) / baseRadius;
            const radius = baseRadius - point.z;
            positions.push(
                Math.sin(angle) * radius,
                point.y - centerY * scale + 0.64,
                arcCenter - Math.cos(angle) * radius,
            );
            const nx = (normal.x * baseRadius) / radius;
            const transformed = new THREE.Vector3(
                nx * Math.cos(angle) - normal.z * Math.sin(angle),
                normal.y,
                nx * Math.sin(angle) + normal.z * Math.cos(angle),
            ).normalize();
            normals.push(transformed.x, transformed.y, transformed.z);
        }
    }

    for (const group of sourceGeometry.groups) {
        const first = positions.length / 3;
        for (let index = group.start; index < group.start + group.count; index += 3) {
            const firstVertex = new THREE.Vector3().fromBufferAttribute(sourcePositions, index);
            const secondVertex = new THREE.Vector3().fromBufferAttribute(
                sourcePositions,
                index + 1,
            );
            const thirdVertex = new THREE.Vector3().fromBufferAttribute(sourcePositions, index + 2);
            const firstNormal =
                averagedNormals
                    .get(normalKeys[index] ?? '')
                    ?.clone()
                    .normalize() ?? new THREE.Vector3(0, 1, 0);
            const secondNormal =
                averagedNormals
                    .get(normalKeys[index + 1] ?? '')
                    ?.clone()
                    .normalize() ?? new THREE.Vector3(0, 1, 0);
            const thirdNormal =
                averagedNormals
                    .get(normalKeys[index + 2] ?? '')
                    ?.clone()
                    .normalize() ?? new THREE.Vector3(0, 1, 0);
            triangle(
                firstVertex,
                secondVertex,
                thirdVertex,
                firstNormal,
                secondNormal,
                thirdNormal,
            );
        }
        curved.addGroup(first, positions.length / 3 - first, group.materialIndex);
    }
    curved.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    curved.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    curved.computeBoundingSphere();

    const lettering = new THREE.Mesh(curved, [
        new THREE.MeshPhysicalMaterial({
            clearcoat: 0.7,
            clearcoatRoughness: 0.2,
            color: '#958896',
            metalness: 0.55,
            roughness: 0.28,
        }),
        new THREE.MeshPhysicalMaterial({
            clearcoat: 0.45,
            clearcoatRoughness: 0.24,
            color: '#1b1821',
            metalness: 0.7,
            roughness: 0.38,
        }),
    ]);
    lettering.castShadow = true;
    lettering.receiveShadow = true;

    const coreGeometry = curved.clone();
    const corePositions = coreGeometry.getAttribute('position');
    for (let index = 0; index < corePositions.count; index += 1) {
        const x = corePositions.getX(index);
        const z = corePositions.getZ(index) - arcCenter;
        const radius = Math.hypot(x, z);
        corePositions.setXYZ(
            index,
            (x * (radius + 0.006)) / radius,
            corePositions.getY(index),
            arcCenter + (z * (radius + 0.006)) / radius,
        );
    }
    coreGeometry.computeBoundingSphere();
    const core = new THREE.Mesh(coreGeometry, [
        new THREE.MeshStandardMaterial({
            color: '#111018',
            roughness: 0.92,
        }),
        new THREE.MeshBasicMaterial({ visible: false }),
    ]);

    const wordmark = new THREE.Group();
    wordmark.add(core, lettering);
    sourceGeometry.dispose();
    boundsGeometry.dispose();
    return wordmark;
}
