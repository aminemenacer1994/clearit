/** Synchronous lock so a second swipe cannot land before React re-renders. */
export function createCommitGate() {
  let held = false;
  return {
    hold(): boolean {
      if (held) {
        return false;
      }
      held = true;
      return true;
    },
    release(): void {
      held = false;
    },
    isHeld(): boolean {
      return held;
    },
  };
}
