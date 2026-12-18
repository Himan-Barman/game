import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { FACE_NORMALS, simulateDice } from './dice-physics';

describe('physical dice result alignment', () => {
  for (let seed=1;seed<=12;seed++) {
    it('lands each authoritative face upright for trajectory '+seed, () => {
      const frames=simulateDice(seed);
      const last=frames.at(-1)!;
      const rotation=new Quaternion(...last.rotation);
      const top=FACE_NORMALS.reduce((best,normal,index)=>{
        const y=new Vector3(...normal).applyQuaternion(rotation).y;
        return y>best.y ? {index,y} : best;
      },{index:0,y:-Infinity});
      expect(top.y).toBeGreaterThan(.99);
      for(const normal of FACE_NORMALS) {
        const offset=new Quaternion().setFromUnitVectors(new Vector3(...normal),new Vector3(...FACE_NORMALS[top.index]));
        expect(new Vector3(...normal).applyQuaternion(offset).applyQuaternion(rotation).y).toBeGreaterThan(.99);
      }
      expect(last.position[1]).toBeCloseTo(.5,1);
    });
  }
});
