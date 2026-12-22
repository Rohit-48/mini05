import { Component } from '../core/entity';
import { approach } from '../core/math';

/** Side-view movement with the forgiving details players expect. Needs an entity with a body. */
export class PlatformerController extends Component {
  speed = 7; accel = 70; airAccel = 48; jumpSpeed = 14.5; airJumps = 1; dashSpeed = 19; dashTime = 0.15; maxFall = 18;
  /** Late-jump and early-press forgiveness, in seconds. */
  coyote = 0.1; buffer = 0.12;
  facing = 1; dashing = 0;
  onJump?: (air: boolean) => void; onDash?: () => void; onLand?: (speed: number) => void;
  private air = 0; private sinceGround = 9; private canDash = true; private cool = 0; private fall = 0; private rising = false;
  /** Bounce upwards, for example off an enemy, and give back the air jump and dash. */
  bounce(v = this.jumpSpeed * 0.85) { this.entity.body!.vel.y = v; this.air = this.airJumps; this.canDash = true; this.rising = false; }
  override update(dt: number) {
    const b = this.entity.body!, { input } = this.game, x = input.move().x, wasAir = this.sinceGround > 0;
    this.cool -= dt;
    if (b.grounded) { if (wasAir && this.sinceGround > 0.08) this.onLand?.(-this.fall); this.sinceGround = 0; this.air = this.airJumps; this.canDash = true; } else this.sinceGround += dt;
    this.fall = b.vel.y;
    if (Math.abs(x) > 0.1) this.facing = Math.sign(x);
    if (this.canDash && this.cool <= 0 && input.buffered('dash', this.buffer)) { this.dashing = this.dashTime; this.canDash = false; this.cool = 0.35; this.onDash?.(); }
    if (this.dashing > 0) { this.dashing -= dt; b.gravity = 0; b.vel.x = this.facing * this.dashSpeed; b.vel.y = 0; if (this.dashing <= 0) { b.gravity = 1; b.vel.x = this.facing * this.speed; } }
    else {
      b.vel.x = approach(b.vel.x, Math.abs(x) > 0.1 ? x * this.speed : 0, (b.grounded ? this.accel : this.airAccel) * dt);
      if (this.rising && (!input.held('jump') || b.vel.y <= 0)) { if (b.vel.y > 0) b.vel.y *= 0.45; this.rising = false; } // short press, short jump
      b.gravity = b.vel.y < 0 ? 1.45 : Math.abs(b.vel.y) < 2 && input.held('jump') ? 0.6 : 1;
      b.vel.y = Math.max(b.vel.y, -this.maxFall);
    }
    if (b.grounded && b.ground?.oneWay && input.held('down') && input.buffered('jump', this.buffer)) { b.dropTimer = 0.25; return; }
    const ground = this.sinceGround < this.coyote;
    if ((ground || this.air > 0) && input.buffered('jump', this.buffer)) { if (!ground) this.air--; b.vel.y = this.jumpSpeed * (ground ? 1 : 0.9); this.dashing = 0; b.gravity = 1; this.sinceGround = 9; this.rising = true; this.onJump?.(!ground); }
  }
}
