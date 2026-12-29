// Decides when someone has finished talking. Levels are 0 to 1, about 20 readings a second.
export function silenceWatcher(quietMs = 2500) {
  let room = 1, loud = 0, last = 0;
  return {
    heard: false,
    hear(level, now) {
      // The room's own noise is the quietest recent level. It drops at once and creeps up slowly.
      room = Math.max(0.002, Math.min(level, room * 1.01));
      if (level > Math.max(0.012, room * 3)) {
        last = now;
        if (++loud >= 5) this.heard = true; // A quarter of a second of sound, so a clink does not count.
      }
      return this.heard && now - last >= quietMs;
    },
  };
}
