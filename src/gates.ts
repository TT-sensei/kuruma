import * as THREE from 'three';
import { MathProblem } from './types';
import { LANE_OFFSET, RaceTrack, TRACK_WIDTH } from './track';

export interface GateInstance {
  index: number;
  questionNumber: number;
  distance: number;
  problem: MathProblem;
  passed: boolean;
  slowMoCancelled: boolean;
  group: THREE.Group;
  signMats: THREE.MeshBasicMaterial[];
  signTextures: THREE.CanvasTexture[];
  panelMeshes: THREE.Mesh[];
}

// Brisk 2-lap race with 5 questions total: 3 gates on Lap 1, 2 gates on Lap 2
export const TOTAL_QUESTIONS = 5;
export const LAP_GATE_FRACS: Record<number, number[]> = {
  1: [0.22, 0.54, 0.85],
  2: [0.28, 0.68],
};

const LANE_COLORS: [string, string] = ['#1e90ff', '#ff7a18'];
const LANE_LABELS: [string, string] = ['ひだり', 'みぎ'];

function drawAnswerText(
  ctx: CanvasRenderingContext2D,
  text: string
): void {
  // 選択肢は数字とは限らない（漢字の読み・言葉など、最長12文字）。
  // 1行に収まる大きさまで縮め、収まらなければ2行に分ける。
  const maxWidth = 272;
  let size = 124;
  ctx.font = `900 ${size}px "ArcadeUI", sans-serif`;
  while (size > 30 && ctx.measureText(text).width > maxWidth) {
    size -= 6;
    ctx.font = `900 ${size}px "ArcadeUI", sans-serif`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 6;
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, 160, 168);
    return;
  }
  // 2行に分ける（文字数の半分で区切る）
  const half = Math.ceil(text.length / 2);
  const lines = [text.slice(0, half), text.slice(half)];
  ctx.font = '900 40px "ArcadeUI", sans-serif';
  ctx.fillText(lines[0], 160, 138);
  ctx.fillText(lines[1], 160, 192);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

function makeAnswerTexture(
  text: string,
  laneLabel: string,
  bgHex: string,
  state: 'normal' | 'correct' | 'wrong' = 'normal'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 280;
  const ctx = c.getContext('2d')!;

  const pad = 12;
  const r = 36;
  ctx.clearRect(0, 0, 320, 280);

  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(320 - pad - r, pad);
  ctx.quadraticCurveTo(320 - pad, pad, 320 - pad, pad + r);
  ctx.lineTo(320 - pad, 280 - pad - r);
  ctx.quadraticCurveTo(320 - pad, 280 - pad, 320 - pad - r, 280 - pad);
  ctx.lineTo(pad + r, 280 - pad);
  ctx.quadraticCurveTo(pad, 280 - pad, pad, 280 - pad - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();

  const fill = state === 'correct' ? '#1fd168' : state === 'wrong' ? '#ff3b4e' : '#0f214a';
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.lineWidth = 15;
  ctx.strokeStyle = state === 'normal' ? bgHex : '#ffffff';
  ctx.stroke();

  // Top colored accent bar with lane hint
  ctx.fillStyle = state === 'normal' ? bgHex : 'rgba(255,255,255,0.28)';
  ctx.fillRect(pad + 14, pad + 14, 320 - (pad + 14) * 2, 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px "ArcadeUI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(laneLabel, 160, pad + 36);

  // 選択肢の文字（数字・言葉どちらも）
  drawAnswerText(ctx, text);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class GateManager {
  readonly group = new THREE.Group();
  gates: GateInstance[] = [];
  private track: RaceTrack;

  private pillarGeo = new THREE.BoxGeometry(0.7, 7.2, 0.7);
  private beamGeo = new THREE.BoxGeometry(TRACK_WIDTH + 1.5, 0.75, 0.75);
  private signGeo = new THREE.PlaneGeometry(4.8, 4.2);
  private floorStripGeo: THREE.PlaneGeometry;
  private dividerGeo: THREE.PlaneGeometry;
  private frameMat = new THREE.MeshStandardMaterial({ color: 0xffd426, roughness: 0.35, metalness: 0.2 });
  private dividerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });

  constructor(track: RaceTrack) {
    this.track = track;
    this.floorStripGeo = new THREE.PlaneGeometry(5.6, 3.4);
    this.floorStripGeo.rotateX(-Math.PI / 2);
    this.dividerGeo = new THREE.PlaneGeometry(0.45, 5.0);
    this.dividerGeo.rotateX(-Math.PI / 2);
  }

  private clearGates(): void {
    for (const g of this.gates) {
      for (const tex of g.signTextures) tex.dispose();
      for (const mat of g.signMats) mat.dispose();
    }
    this.gates = [];
    this.group.clear();
  }

  setupForLap(lap: number, questionOffset: number, raceQuestions: MathProblem[]): void {
    this.clearGates();
    const fracs = LAP_GATE_FRACS[lap] ?? [0.3, 0.7];

    for (let i = 0; i < fracs.length; i++) {
      const qIdx = questionOffset + i;
      const problem = raceQuestions[qIdx];
      if (!problem) continue;
      const dist = this.track.length * fracs[i];
      const s = this.track.sample(dist);

      const gateGroup = new THREE.Group();
      gateGroup.position.copy(s.position);
      const target = s.position.clone().add(s.tangent);
      gateGroup.lookAt(target);

      const leftP = new THREE.Mesh(this.pillarGeo, this.frameMat);
      leftP.position.set(-TRACK_WIDTH * 0.5 - 0.35, 3.6, 0);
      leftP.castShadow = true;
      const rightP = leftP.clone();
      rightP.position.x = TRACK_WIDTH * 0.5 + 0.35;
      const beam = new THREE.Mesh(this.beamGeo, this.frameMat);
      beam.position.set(0, 6.95, 0);
      beam.castShadow = true;
      gateGroup.add(leftP, rightP, beam);

      const divider = new THREE.Mesh(this.dividerGeo, this.dividerMat);
      divider.position.set(0, 0.09, -1.0);
      gateGroup.add(divider);

      const signMats: THREE.MeshBasicMaterial[] = [];
      const signTextures: THREE.CanvasTexture[] = [];
      const panelMeshes: THREE.Mesh[] = [];

      for (let lane = 0; lane < 2; lane++) {
        const worldLaneX = lane === 0 ? -LANE_OFFSET : LANE_OFFSET;
        const localX = -worldLaneX;

        const tex = makeAnswerTexture(
          String(problem.choices[lane]),
          LANE_LABELS[lane],
          LANE_COLORS[lane],
          'normal'
        );
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          side: THREE.DoubleSide,
        });
        const sign = new THREE.Mesh(this.signGeo, mat);
        sign.position.set(localX, 4.15, 0);
        sign.rotation.y = Math.PI;
        gateGroup.add(sign);

        const padMat = new THREE.MeshBasicMaterial({
          color: LANE_COLORS[lane],
          transparent: true,
          opacity: 0.42,
        });
        const pad = new THREE.Mesh(this.floorStripGeo, padMat);
        pad.position.set(localX, 0.08, -0.8);
        gateGroup.add(pad);

        signMats.push(mat);
        signTextures.push(tex);
        panelMeshes.push(sign);
      }

      this.group.add(gateGroup);
      this.gates.push({
        index: i,
        questionNumber: qIdx + 1,
        distance: dist,
        problem,
        passed: false,
        slowMoCancelled: false,
        group: gateGroup,
        signMats,
        signTextures,
        panelMeshes,
      });
    }
  }

  getNextGate(): GateInstance | null {
    for (const g of this.gates) {
      if (!g.passed) return g;
    }
    return null;
  }

  markGateResult(gate: GateInstance, chosenLane: 0 | 1, isCorrect: boolean): void {
    gate.passed = true;
    for (let lane = 0; lane < 2; lane++) {
      let state: 'normal' | 'correct' | 'wrong' = 'normal';
      let label = String(gate.problem.choices[lane]);
      if (lane === gate.problem.correctLane) {
        state = 'correct';
        // 長い選択肢は◯を付けるとあふれるので、緑色だけで正解を示す
        label = label.length <= 6 ? `◯ ${gate.problem.choices[lane]}` : label;
      } else if (lane === chosenLane && !isCorrect) {
        state = 'wrong';
        label = '✕';
      }
      gate.signTextures[lane].dispose();
      const tex = makeAnswerTexture(label, LANE_LABELS[lane], LANE_COLORS[lane], state);
      gate.signTextures[lane] = tex;
      gate.signMats[lane].map = tex;
      gate.signMats[lane].needsUpdate = true;
    }
  }

  updateHover(timeSec: number): void {
    for (const g of this.gates) {
      for (let lane = 0; lane < 2; lane++) {
        g.panelMeshes[lane].position.y = 4.15 + Math.sin(timeSec * 3.0 + g.index + lane * 1.1) * 0.14;
      }
    }
  }
}
