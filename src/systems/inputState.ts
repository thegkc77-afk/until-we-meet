/** Shared input state so the touch UI scene and the chapter scene agree. */
export type ActionName = 'interact' | 'switch' | 'jump' | 'pause';

export const inputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  pending: new Set<ActionName>(),
  press(a: ActionName) {
    this.pending.add(a);
  },
  consume(a: ActionName): boolean {
    if (this.pending.has(a)) {
      this.pending.delete(a);
      return true;
    }
    return false;
  },
  clear() {
    this.left = this.right = this.up = this.down = this.jumpHeld = false;
    this.pending.clear();
  },
};
