import { THREE } from 'kaze';

// The scene is laid out like a painting, on a 1000 x 563 canvas seen by a fixed camera.
export const EYE = 2.47, DIST = 16.7, FOV = 22;
const UNIT = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) / 563;
/** World position of a point on the picture, at depth z (0 is the robot, positive is closer). */
export const at = (px: number, py: number, z = 0) => { const k = (UNIT * (DIST - z)) / DIST; return new THREE.Vector3((px - 500) * k, EYE + (281.5 - py) * k, z); };
/** World size of a length on the picture at depth z. */
export const len = (px: number, z = 0) => (px * UNIT * (DIST - z)) / DIST;
export const SUN = new THREE.Vector3(-0.42, 0.8, 0.45).normalize();
