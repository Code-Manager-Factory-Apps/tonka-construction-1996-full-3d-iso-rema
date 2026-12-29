import type { InputState } from "../types/game";

export interface InputControllerOptions {
  onEscape?: () => void;
  onPointer?: (event: PointerEvent) => void;
  onTouchLayoutChange?: (visible: boolean) => void;
}

/** Keyboard, pointer, and virtual thumb controls with one normalized state. */
export class InputController {
  private readonly keys = new Set<string>();
  private readonly state: InputState = {
    forward: 0, turn: 0, work: false, workJustPressed: false,
    hornJustPressed: false, cameraToggleJustPressed: false, waypoint: null,
  };
  private workDown = false;
  private hornPressed = false;
  private joystickPointer: number | null = null;
  private joystickX = 0;
  private joystickY = 0;
  private extForward = 0;
  private extTurn = 0;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly joystick: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private readonly onKeyDown = (event: KeyboardEvent) => this.keyDown(event);
  private readonly onKeyUp = (event: KeyboardEvent) => this.keyUp(event);
  private readonly onBlur = () => { this.keys.clear(); this.workDown = false; this.hornPressed = false; this.resetJoystick(); };
  private readonly onPointerDown = (event: PointerEvent) => this.options.onPointer?.(event);

  constructor(private readonly host: HTMLElement, private readonly options: InputControllerOptions = {}) {
    host.tabIndex = host.tabIndex < 0 ? 0 : host.tabIndex;
    host.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);

    this.joystick = document.createElement("div");
    this.knob = document.createElement("div");
    this.joystick.setAttribute("aria-label", "Drive thumbstick");
    this.joystick.dataset.tonkaControl = "joystick";
    this.knob.dataset.tonkaControl = "joystick-knob";
    this.joystick.append(this.knob);
    Object.assign(this.joystick.style, { position: "absolute", left: "max(18px, env(safe-area-inset-left))", bottom: "max(24px, env(safe-area-inset-bottom))", width: "116px", height: "116px", borderRadius: "50%", background: "rgba(22,28,30,.55)", border: "3px solid rgba(255,255,255,.62)", touchAction: "none", display: "none", zIndex: "20" });
    Object.assign(this.knob.style, { position: "absolute", width: "48px", height: "48px", left: "31px", top: "31px", borderRadius: "50%", background: "#F5B800", border: "3px solid #fff", boxSizing: "border-box", pointerEvents: "none" });
    host.append(this.joystick);
    this.joystick.addEventListener("pointerdown", this.joystickDown);
    this.joystick.addEventListener("pointermove", this.joystickMove);
    this.joystick.addEventListener("pointerup", this.joystickUp);
    this.joystick.addEventListener("pointercancel", this.joystickUp);
    this.makeButton("WORK", "work"); this.makeButton("HORN", "horn"); this.makeButton("CAM", "camera"); this.makeButton("MAP", "escape");
    this.setTouchVisible(false);
  }

  /** Returns a frame snapshot and clears one-shot action edges. */
  sample(): InputState {
    const left = this.keys.has("a") || this.keys.has("arrowleft");
    const right = this.keys.has("d") || this.keys.has("arrowright");
    const up = this.keys.has("w") || this.keys.has("arrowup");
    const down = this.keys.has("s") || this.keys.has("arrowdown");
    this.state.turn = this.deadZone((left ? 1 : 0) - (right ? 1 : 0) - this.joystickX + this.extTurn);
    this.state.forward = this.deadZone((up ? 1 : 0) - (down ? 1 : 0) - this.joystickY + this.extForward);
    this.state.work = this.workDown;
    const result = { ...this.state, waypoint: this.state.waypoint ? { ...this.state.waypoint } : null };
    this.state.workJustPressed = false; this.state.hornJustPressed = false; this.state.cameraToggleJustPressed = false;
    return result;
  }

  setWaypoint(point: { x: number; y: number; z: number } | null): void { this.state.waypoint = point; }
  setExternalMove(forward: number, turn: number): void { this.extForward = Math.max(-1, Math.min(1, forward)); this.extTurn = Math.max(-1, Math.min(1, turn)); }
  setExternalWork(down: boolean): void { if (down && !this.workDown) this.state.workJustPressed = true; this.workDown = down; }
  triggerHorn(): void { this.state.hornJustPressed = true; }
  setTouchVisible(visible: boolean): void {
    this.joystick.style.display = visible ? "block" : "none";
    for (const button of this.buttons.values()) button.style.display = visible ? "block" : "none";
    this.options.onTouchLayoutChange?.(visible);
  }
  dispose(): void {
    this.host.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("keydown", this.onKeyDown); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur);
    this.joystick.removeEventListener("pointerdown", this.joystickDown); this.joystick.removeEventListener("pointermove", this.joystickMove); this.joystick.removeEventListener("pointerup", this.joystickUp); this.joystick.removeEventListener("pointercancel", this.joystickUp);
    this.joystick.remove(); for (const button of this.buttons.values()) button.remove(); this.buttons.clear();
  }

  private keyDown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (key === "escape" && !event.repeat) this.options.onEscape?.();
    if (key === " " && !this.workDown) { this.workDown = true; this.state.workJustPressed = true; }
    if (key === "h" && !this.hornPressed && !event.repeat) { this.hornPressed = true; this.state.hornJustPressed = true; }
    if (key === "c" && !event.repeat) this.state.cameraToggleJustPressed = true;
    this.keys.add(key);
  }
  private keyUp(event: KeyboardEvent): void { const key = event.key.toLowerCase(); this.keys.delete(key); if (key === " ") this.workDown = false; if (key === "h") this.hornPressed = false; }
  private makeButton(label: string, action: "work" | "horn" | "camera" | "escape"): void {
    const button = document.createElement("button"); button.type = "button"; button.textContent = label; button.setAttribute("aria-label", label);
    Object.assign(button.style, { position: "absolute", right: `max(${20 + this.buttons.size * 78}px, calc(env(safe-area-inset-right) + ${20 + this.buttons.size * 78}px))`, bottom: "max(38px, env(safe-area-inset-bottom))", minWidth: "68px", height: "58px", borderRadius: "14px", border: "3px solid #fff", background: "#F5B800", color: "#181818", font: "900 14px system-ui", boxShadow: "0 4px 0 #8e6900", touchAction: "none", zIndex: "21" });
    button.addEventListener("pointerdown", (event) => { event.preventDefault(); if (action === "work") { if (!this.workDown) this.state.workJustPressed = true; this.workDown = true; } else if (action === "horn") this.state.hornJustPressed = true; else if (action === "camera") this.state.cameraToggleJustPressed = true; else this.options.onEscape?.(); });
    button.addEventListener("pointerup", () => { if (action === "work") this.workDown = false; }); button.addEventListener("pointercancel", () => { if (action === "work") this.workDown = false; });
    this.host.append(button); this.buttons.set(action, button);
  }
  private joystickDown = (event: PointerEvent): void => { this.joystickPointer = event.pointerId; this.joystick.setPointerCapture(event.pointerId); this.updateJoystick(event); };
  private joystickMove = (event: PointerEvent): void => { if (event.pointerId === this.joystickPointer) this.updateJoystick(event); };
  private joystickUp = (event: PointerEvent): void => { if (event.pointerId === this.joystickPointer) this.resetJoystick(); };
  private updateJoystick(event: PointerEvent): void {
    const rect = this.joystick.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2, y = event.clientY - rect.top - rect.height / 2;
    const max = rect.width * .34, length = Math.hypot(x, y), scale = length > max ? max / length : 1;
    this.joystickX = x * scale / max; this.joystickY = y * scale / max;
    this.knob.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
  }
  private resetJoystick(): void { this.joystickPointer = null; this.joystickX = this.joystickY = 0; this.knob.style.transform = "translate(0, 0)"; }
  private deadZone(value: number): number { return Math.abs(value) < .12 ? 0 : Math.max(-1, Math.min(1, value)); }
}
