let pending = 0;

/** A move or drop is being saved: ⌘Z waits until it is (so it never undoes the one before). Call the result when it settles. */
export function startMove(): () => void {
  pending++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    pending--;
  };
}

/** How many moves are still being saved in this tab. */
export const movesPending = () => pending;
