import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from 'cannon-es';

export const DICE_ROLL_MS = 1800;
export type DiceFrame = { position: [number, number, number]; rotation: [number, number, number, number] };
export const FACE_NORMALS: [number, number, number][] = [[0,1,0], [1,0,0], [0,0,1], [0,0,-1], [-1,0,0], [0,-1,0]];

// The shape's physical trajectory is independent of the authoritative face value.
export function simulateDice(seed: number): DiceFrame[] {
  let randomState = seed >>> 0;
  const random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  const world = new World({ gravity: new Vec3(0, -25, 0), allowSleep: true });
  const material = new Material();
  world.addContactMaterial(new ContactMaterial(material, material, { friction: .55, restitution: .32 }));
  const floor = new Body({ mass: 0, shape: new Plane(), material });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  const die = new Body({ mass: 1, shape: new Box(new Vec3(.5,.5,.5)), material, linearDamping: .25, angularDamping: .3, allowSleep: true, sleepSpeedLimit: .15, sleepTimeLimit: .25 });
  die.position.set(-.65, 2.8, 0);
  die.velocity.set(1.1, -1, .3);
  die.angularVelocity.set(8 + random()*4, 6 + random()*4, 7 + random()*3);
  die.quaternion.setFromEuler(random()*Math.PI, random()*Math.PI, random()*Math.PI);
  world.addBody(die);
  const frames: DiceFrame[] = [];
  for (let step = 0; step < 720; step++) {
    world.step(1 / 120);
    frames.push({ position: [die.position.x,die.position.y,die.position.z], rotation: [die.quaternion.x,die.quaternion.y,die.quaternion.z,die.quaternion.w] });
    if (die.sleepState === Body.SLEEPING) break;
  }
  return frames;
}
