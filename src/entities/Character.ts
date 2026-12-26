import Phaser from 'phaser';
import type { WorldId } from '../levels/types';

export type CharKey = 'asha' | 'noor';

export class Character extends Phaser.Physics.Arcade.Sprite {
  readonly world: WorldId;
  readonly charKey: CharKey;
  facing: 1 | -1 = 1;
  private lastStepAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, key: CharKey, world: WorldId) {
    super(scene, x, y, `${key}_0`);
    this.charKey = key;
    this.world = world;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setScale(2.8);
    this.setOrigin(0.5, 1);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(13, 24);
    body.setOffset(2.5, 2);
    body.setCollideWorldBounds(false);
    body.setMaxVelocity(320, 900);
    this.setDepth(20);
  }

  get bodyRef(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  get onGround(): boolean {
    return this.bodyRef.blocked.down || this.bodyRef.touching.down;
  }

  /** horizontal drive + jump, called every frame by the chapter scene */
  drive(dirX: number, wantJump: boolean, speed = 190) {
    const body = this.bodyRef;
    if (dirX !== 0) {
      body.setVelocityX(dirX * speed);
      this.facing = dirX > 0 ? 1 : -1;
      this.setFlipX(this.facing === -1);
      if (this.onGround) {
        if (this.anims.currentAnim?.key !== `${this.charKey}_walk`) this.play(`${this.charKey}_walk`);
        const now = this.scene.time.now;
        if (now - this.lastStepAt > 320) {
          this.lastStepAt = now;
          this.scene.events.emit('char-step', this);
        }
      }
    } else {
      body.setVelocityX(0);
      this.stop();
      this.setTexture(`${this.charKey}_0`);
    }

    if (wantJump && this.onGround) {
      body.setVelocityY(-430);
      this.scene.events.emit('char-jump', this);
    }
  }

  idle() {
    this.bodyRef.setVelocityX(0);
    this.stop();
    this.setTexture(`${this.charKey}_0`);
  }

  respawn(x: number, y: number) {
    this.setPosition(x, y);
    this.bodyRef.setVelocity(0, 0);
    this.bodyRef.reset(x, y);
  }
}
