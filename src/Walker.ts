import { MathUtils } from "./MathUtils";
import { NODE_RADIUS } from "./NodeSprites";

const TAU = Math.PI * 2;
const BASE_SPEED = 0.06;
const SPEED_SPREAD = 0.35;
const SPEED_NOISE = 0.00003;
const MIN_SPEED = 0.02;
const MAX_SPEED = 0.11;
const TURN_NOISE = 0.00006;
const TURN_DAMP = 0.003;
const MAX_ANG_VEL = 0.0035;
const EDGE_MARGIN = NODE_RADIUS;

export class Walker {
  public x: number;
  public y: number;
  public frozen = false;

  #heading: number;
  #speed: number;
  #angVel = 0;

  public constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.#heading = Math.random() * TAU;
    this.#speed = BASE_SPEED * (1 + (Math.random() * 2 - 1) * SPEED_SPREAD);
  }

  public step(dt: number, width: number, height: number): void {
    if (this.frozen || dt <= 0) return;

    this.#angVel += MathUtils.normalSample(0, 1) * TURN_NOISE * dt;
    this.#angVel *= Math.exp(-TURN_DAMP * dt);
    this.#angVel = MathUtils.clamp(this.#angVel, -MAX_ANG_VEL, MAX_ANG_VEL);
    this.#heading += this.#angVel * dt;

    this.#speed += (Math.random() * 2 - 1) * SPEED_NOISE * dt;
    this.#speed = MathUtils.clamp(this.#speed, MIN_SPEED, MAX_SPEED);

    const distance = this.#speed * dt;
    let nx = this.x + Math.cos(this.#heading) * distance;
    let ny = this.y + Math.sin(this.#heading) * distance;

    const maxX = Math.max(EDGE_MARGIN, width - EDGE_MARGIN);
    const maxY = Math.max(EDGE_MARGIN, height - EDGE_MARGIN);
    if (nx < EDGE_MARGIN || nx > maxX) {
      this.#heading = Math.PI - this.#heading;
      nx = MathUtils.clamp(nx, EDGE_MARGIN, maxX);
    }
    if (ny < EDGE_MARGIN || ny > maxY) {
      this.#heading = -this.#heading;
      ny = MathUtils.clamp(ny, EDGE_MARGIN, maxY);
    }

    this.x = nx;
    this.y = ny;
  }
}
