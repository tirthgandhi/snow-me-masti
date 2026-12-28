export const KEY_ACTIONS = Object.freeze([
  { id: "accelerate", label: "Accelerate", hint: "Push off / throttle forward" },
  { id: "brake", label: "Brake / Reverse", hint: "Scrub speed or roll backwards" },
  { id: "left", label: "Steer left", hint: "Carve left" },
  { id: "right", label: "Steer right", hint: "Carve right" },
  { id: "drift", label: "Drift / Powerslide", hint: "Sharper turns, builds style stats" },
  { id: "jump", label: "Jump", hint: "Ollie with stamina, clears rough patches" },
]);

export const DEFAULT_KEYBINDS = Object.freeze({
  accelerate: Object.freeze(["KeyW", "ArrowUp"]),
  brake: Object.freeze(["KeyS", "ArrowDown"]),
  left: Object.freeze(["KeyA", "ArrowLeft"]),
  right: Object.freeze(["KeyD", "ArrowRight"]),
  drift: Object.freeze(["ShiftLeft", "ShiftRight"]),
  jump: Object.freeze(["Space", ""]),
});

const KEY_LABELS = Object.freeze({
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  ShiftLeft: "L-Shift",
  ShiftRight: "R-Shift",
  ControlLeft: "L-Ctrl",
  ControlRight: "R-Ctrl",
  AltLeft: "L-Alt",
  AltRight: "R-Alt",
  Space: "Space",
  Enter: "Enter",
  Escape: "Esc",
  Tab: "Tab",
  Backspace: "Backspace",
  CapsLock: "Caps",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
});

export function keyLabel(code) {
  if (!code) return "—";
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  if (code.startsWith("Mouse")) return `Mouse ${code.slice(5)}`;
  return code;
}

export function cloneKeybinds(keybinds = DEFAULT_KEYBINDS) {
  const result = {};
  for (const action of KEY_ACTIONS) {
    const pair = keybinds[action.id] || DEFAULT_KEYBINDS[action.id];
    result[action.id] = [pair[0] || DEFAULT_KEYBINDS[action.id][0], pair[1] || ""];
  }
  return result;
}

/** Replaces a binding, swapping with any action that already uses the key. */
export function rebindKey(keybinds, actionId, slot, newCode) {
  const next = cloneKeybinds(keybinds);
  if (!next[actionId]) return next;
  const previous = next[actionId][slot] || "";
  if (!newCode) {
    next[actionId][slot] = "";
    return next;
  }
  for (const action of KEY_ACTIONS) {
    for (let i = 0; i < 2; i += 1) {
      if (action.id === actionId && i === slot) continue;
      if (next[action.id][i] === newCode) {
        next[action.id][i] = action.id === actionId ? "" : previous;
      }
    }
  }
  next[actionId][slot] = newCode;
  return next;
}

export function isActionDown(keys, keybinds, actionId) {
  const pair = keybinds[actionId];
  if (!pair) return false;
  return Boolean((pair[0] && keys.has(pair[0])) || (pair[1] && keys.has(pair[1])));
}
