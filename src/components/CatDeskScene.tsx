import { useEffect, useRef, useState } from "preact/hooks";
import { animate, createAnimatable } from "animejs";
import type { AppSettings, CatCoat, MousePosition } from "../types/input";
import type { InputActivity } from "../hooks/useGlobalInput";
import { deskAudio } from "../utils/deskAudio";

interface Props {
  normMouseRef: { current: MousePosition };
  lastKeyCode: string | null;
  keyTick: number;
  isTyping: boolean;
  activeMouseBtn: string | null;
  mouseClickTick: number;
  lastActivityTsRef: { current: number };
  lastMouseTsRef: { current: number };
  subscribeMouse: (
    listener: (position: MousePosition) => void
  ) => () => void;
  subscribeActivity: (
    listener: (activity: InputActivity) => void
  ) => () => void;
  settings: AppSettings;
}

type IdleState =
  | "active"
  | "lookAround"
  | "groom"
  | "blink"
  | "earTwitch"
  | "stretch"
  | "curiousTilt"
  | "tailFlick";

interface CoatPalette {
  body: string;
  shade: string;
  point: string;
  pawTip: string;
  earLeft: string;
  earRight: string;
  earInner: string;
  eyeIris: string;
  whisker: string;
  hindOutline: string;
  spot?: string;
  stripe?: string;
  muzzleGlow?: boolean;
}

interface FloatingKeyItem {
  id: number;
  label: string;
  x: number;
  y: number;
}

const COAT_PALETTES: Record<CatCoat, CoatPalette> = {
  siamese: {
    body: "#dfd6c5",
    shade: "#9c8f7b",
    point: "#261e1a",
    pawTip: "#261e1a",
    earLeft: "#261e1a",
    earRight: "#261e1a",
    earInner: "#57463f",
    eyeIris: "#6aa9e6",
    whisker: "#d6cfc2",
    hindOutline: "#1c1613",
  },
  white: {
    body: "#faf9f5",
    shade: "#9ca3af",
    point: "#faf9f5",
    pawTip: "#faf9f5",
    earLeft: "#faf9f5",
    earRight: "#faf9f5",
    earInner: "#f3b8be",
    eyeIris: "#5b9bd5",
    whisker: "#a8a29e",
    hindOutline: "#9ca3af",
  },
  black: {
    body: "#232326",
    shade: "#3f3f46",
    point: "#18181b",
    pawTip: "#18181b",
    earLeft: "#232326",
    earRight: "#232326",
    earInner: "#52525b",
    eyeIris: "#eab308",
    whisker: "#71717a",
    hindOutline: "#09090b",
  },
  orange: {
    body: "#f4a15e",
    shade: "#b55214",
    point: "#c45a16",
    pawTip: "#f4a15e",
    earLeft: "#f4a15e",
    earRight: "#f4a15e",
    earInner: "#fed7aa",
    eyeIris: "#14b88a",
    whisker: "#fff7ed",
    hindOutline: "#9a3412",
    stripe: "#d47328",
    muzzleGlow: true,
  },
  gray: {
    body: "#8e99a8",
    shade: "#475569",
    point: "#3e4959",
    pawTip: "#7a8696",
    earLeft: "#8e99a8",
    earRight: "#8e99a8",
    earInner: "#f3b8be",
    eyeIris: "#f59e0b",
    whisker: "#e2e8f0",
    hindOutline: "#475569",
    stripe: "#64748b",
    muzzleGlow: true,
  },
  calico: {
    body: "#faf9f5",
    shade: "#9ca3af",
    point: "#231f1e",
    pawTip: "#faf9f5",
    earLeft: "#faf9f5",
    earRight: "#231f1e",
    earInner: "#f3b8be",
    eyeIris: "#c88a1e",
    whisker: "#9ca3af",
    hindOutline: "#9ca3af",
    spot: "#e38b47",
  },
};

const KEY_LABELS: Record<string, string> = {
  Escape: "ESC", Backspace: "⌫", Tab: "TAB", CapsLock: "⇪",
  ShiftLeft: "⇧", ShiftRight: "⇧", ControlLeft: "CTRL", ControlRight: "CTRL",
  MetaLeft: "WIN", AltLeft: "ALT", AltRight: "ALTGR", Space: "␣",
  Enter: "↵", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  BackQuote: "º", Minus: "'", Equal: "¡", LeftBracket: "`", RightBracket: "+",
  SemiColon: "Ñ", Quote: "´", BackSlash: "Ç", IntlBackslash: "< >",
  Comma: ",", Dot: ".", Slash: "-", PrintScreen: "PRT", Delete: "DEL",
};

function formatKeyCap(code: string): string {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Num")) return code.slice(3);
  return code.toUpperCase();
}

function getKeyStrikeTarget(code: string | null): { paw: "left" | "right"; x: number; y: number } {
  if (!code) return { paw: "right", x: 30, y: 98 };

  if (/^(ControlLeft|MetaLeft|AltLeft)$/.test(code)) {
    const map: Record<string, number> = { ControlLeft: -80, MetaLeft: -62, AltLeft: -42 };
    return { paw: "left", x: map[code], y: 98 };
  }
  if (code === "Space") return { paw: "right", x: 10, y: 98 };
  if (/^(AltRight|ControlRight|ArrowLeft|ArrowDown|ArrowUp|ArrowRight)$/.test(code)) {
    return { paw: "right", x: code === "AltRight" ? 72 : 88, y: 98 };
  }

  const row2Left: Record<string, number> = {
    ShiftLeft: -78, IntlBackslash: -60, KeyZ: -44, KeyX: -27, KeyC: -10,
  };
  if (row2Left[code] !== undefined) return { paw: "left", x: row2Left[code], y: 109 };

  const row2Right: Record<string, number> = {
    KeyV: 6, KeyB: 23, KeyN: 40, KeyM: 57, Comma: 74, Dot: 74, Slash: 74, ShiftRight: 88,
  };
  if (row2Right[code] !== undefined) return { paw: "right", x: row2Right[code], y: 109 };

  const row3Left: Record<string, number> = {
    CapsLock: -78, KeyA: -60, KeyS: -44, KeyD: -27, KeyF: -10,
  };
  if (row3Left[code] !== undefined) return { paw: "left", x: row3Left[code], y: 120 };

  const row3Right: Record<string, number> = {
    KeyG: 6, KeyH: 23, KeyJ: 40, KeyK: 57, KeyL: 74, SemiColon: 74, Quote: 74, BackSlash: 74, Enter: 88,
  };
  if (row3Right[code] !== undefined) return { paw: "right", x: row3Right[code], y: 120 };

  const row4Left: Record<string, number> = {
    Escape: -80, BackQuote: -80, Tab: -78, F1: -62, Num1: -62, F2: -45, Num2: -45,
    KeyQ: -62, KeyW: -45,
    F3: -28, Num3: -28, KeyE: -28,
    F4: -11, Num4: -11, KeyR: -11,
  };
  if (row4Left[code] !== undefined) return { paw: "left", x: row4Left[code], y: 127 };

  const row4Right: Record<string, number> = {
    F5: 8, Num5: 8, KeyT: 8,
    F6: 25, Num6: 25, KeyY: 25,
    F7: 42, Num7: 42, KeyU: 42,
    F8: 59, Num8: 59, KeyI: 59,
    F9: 75, Num9: 75, KeyO: 75,
    F10: 88, Num0: 88, KeyP: 88, Minus: 88, Equal: 88, Backspace: 88, Delete: 88, PrintScreen: 88,
  };
  if (row4Right[code] !== undefined) return { paw: "right", x: row4Right[code], y: 127 };

  return { paw: "right", x: 42, y: 127 };
}

function buildArticulatedLimb(
  shoulder: { x: number; y: number },
  paw: { x: number; y: number },
  elbowBendX: number,
  elbowLiftY: number
): {
  armPath: string;
  innerEdge: string;
  outerEdge: string;
  elbowCrease: string;
} {
  const midX = (shoulder.x + paw.x) * 0.5 + elbowBendX;
  const midY = (shoulder.y + paw.y) * 0.5 + elbowLiftY;

  const armPath = `M ${shoulder.x.toFixed(1)} ${shoulder.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${paw.x.toFixed(1)} ${paw.y.toFixed(1)}`;

  const dx = paw.x - shoulder.x;
  const dy = paw.y - shoulder.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const halfWidth = 8.4;

  const iStartX = shoulder.x + dx * 0.14 + nx * (halfWidth * 0.75);
  const iStartY = shoulder.y + dy * 0.14 + ny * (halfWidth * 0.75);
  const iMidX = midX + nx * halfWidth;
  const iMidY = midY + ny * halfWidth;
  const iEndX = paw.x - dx * 0.12 + nx * (halfWidth * 0.8);
  const iEndY = paw.y - dy * 0.12 + ny * (halfWidth * 0.8);
  const innerEdge = `M ${iStartX.toFixed(1)} ${iStartY.toFixed(1)} Q ${iMidX.toFixed(1)} ${iMidY.toFixed(1)} ${iEndX.toFixed(1)} ${iEndY.toFixed(1)}`;

  const oStartX = shoulder.x + dx * 0.22 - nx * (halfWidth * 0.75);
  const oStartY = shoulder.y + dy * 0.22 - ny * (halfWidth * 0.75);
  const oMidX = midX - nx * halfWidth;
  const oMidY = midY - ny * halfWidth;
  const oEndX = paw.x - dx * 0.16 - nx * (halfWidth * 0.8);
  const oEndY = paw.y - dy * 0.16 - ny * (halfWidth * 0.8);
  const outerEdge = `M ${oStartX.toFixed(1)} ${oStartY.toFixed(1)} Q ${oMidX.toFixed(1)} ${oMidY.toFixed(1)} ${oEndX.toFixed(1)} ${oEndY.toFixed(1)}`;

  const c1x = midX - nx * 4.5 + (dx / len) * 2;
  const c1y = midY - ny * 4.5 + (dy / len) * 2;
  const c2x = midX + nx * 4.5 - (dx / len) * 2;
  const c2y = midY + ny * 4.5 - (dy / len) * 2;
  const elbowCrease = `M ${c1x.toFixed(1)} ${c1y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)}`;

  return { armPath, innerEdge, outerEdge, elbowCrease };
}

const RANDOM_IDLE_POOL: Exclude<IdleState, "active">[] = [
  "lookAround",
  "groom",
  "blink",
  "earTwitch",
  "stretch",
  "curiousTilt",
  "tailFlick",
];

const SPECIAL_REACT_KEYS = new Set(["Escape", "Enter", "Backspace", "Space"]);
const SLEEP_TIMEOUT_MS = 60_000;
const MOUSE_RELEASE_MS = 1_500;

// Pose de mirada con la que se pinta el SVG antes de que el seguimiento escriba
// sus transformaciones. No necesita estado: nadie la modifica por render.
const INITIAL_GAZE = {
  headRot: 0,
  headX: 0,
  headY: 0,
  irisX: 0,
  irisY: 0,
  leftPupilX: 0,
  rightPupilX: 0,
  pupilY: 0,
  pupilScale: 1,
};

export function CatDeskScene({
  normMouseRef,
  lastKeyCode,
  keyTick,
  isTyping,
  activeMouseBtn,
  mouseClickTick,
  lastActivityTsRef,
  lastMouseTsRef,
  subscribeMouse,
  subscribeActivity,
  settings,
}: Props) {
  const [normMouse, setNormMouse] = useState<MousePosition>(
    () => ({ ...normMouseRef.current })
  );

  const [lastActivityTs, setLastActivityTs] = useState(
    lastActivityTsRef.current
  );

  const [lastMouseTs, setLastMouseTs] = useState(
    lastMouseTsRef.current
  );

  const mouseFrameRef = useRef<number | null>(null);
  const pendingMouseRef = useRef<MousePosition | null>(null);
  const c = COAT_PALETTES[settings.catCoat];
  const isDarkKb = settings.skin === "dark";
  const avatarScale = Math.min(1.5, Math.max(0.65, settings.avatarScale || 1));

  const upperBodyPivotRef = useRef<SVGGElement | null>(null);
  const torsoRef = useRef<SVGGElement | null>(null);
  const headRef = useRef<SVGGElement | null>(null);
  const faceRef = useRef<SVGGElement | null>(null);
  const leftEarRef = useRef<SVGGElement | null>(null);
  const rightEarRef = useRef<SVGGElement | null>(null);
  const tailRef = useRef<SVGGElement | null>(null);
  const mouseDeviceRef = useRef<SVGGElement | null>(null);
  const gazeAnimatableRef = useRef<
    ReturnType<typeof createAnimatable> | null
  >(null);
  const lastLeftPawTargetRef = useRef<{
    x: number;
    y: number;
    duration: number;
    ease: string;
  } | null>(null);

  const lastRightPawTargetRef = useRef<{
    x: number;
    y: number;
    duration: number;
    ease: string;
  } | null>(null);

  const lastMouseTargetRef = useRef<{
    x: number;
    y: number;
  } | null>(null);

  const [leftPawPos, setLeftPawPos] = useState<{ x: number; y: number }>({ x: -44, y: 92 });
  const [rightPawPos, setRightPawPos] = useState<{ x: number; y: number }>({ x: 28, y: 92 });
  const gazeOffset = INITIAL_GAZE;

  const [idleState, setIdleState] = useState<IdleState>("active");
  const [groomPhase, setGroomPhase] = useState<"none" | "bow" | "lick" | "return">("none");
  const [tongueOut, setTongueOut] = useState(false);
  const [isSleeping, setIsSleeping] = useState(false);
  const [isMouseActive, setIsMouseActive] = useState(false);
  const [isHeadHovered, setIsHeadHovered] = useState(false);
  const [isPetting, setIsPetting] = useState(false);
  const [tailSpeedLevel, setTailSpeedLevel] = useState<"idle" | "normal" | "fast">("idle");
  const [floatingKeys, setFloatingKeys] = useState<FloatingKeyItem[]>([]);

  const leftPawAnimObj = useRef({ x: -44, y: 92 });
  const rightPawAnimObj = useRef({ x: 28, y: 92 });
  const gazeAnimObj = useRef({
    headRot: 0,
    headX: 0,
    headY: 0,
    irisX: 0,
    irisY: 0,
    leftPupilX: 0,
    rightPupilX: 0,
    pupilY: 0,
    pupilScale: 1,
  });

  const lastPetX = useRef<number | null>(null);
  const petAccum = useRef(0);
  const petTimeout = useRef<number | null>(null);
  const keyTimestampsRef = useRef<number[]>([]);
  const earIndexRef = useRef(0);
  const lastRandomIdleRef = useRef<Exclude<IdleState, "active"> | null>(null);
  const hasMovedMouseOnce = useRef(false);
  const groomTimersRef = useRef<number[]>([]);
  const groomMouseTsRef = useRef(0);
  const isInitialMountRef = useRef(true);
  const idleStateRef = useRef<IdleState>("active");
  idleStateRef.current = idleState;
  const isTypingRef = useRef(isTyping);
  isTypingRef.current = isTyping;
  const idleBagRef = useRef<Exclude<IdleState, "active">[]>([]);
  const leftIrisRef = useRef<SVGGElement | null>(null);
  const rightIrisRef = useRef<SVGGElement | null>(null);
  const leftPupilRef = useRef<SVGGElement | null>(null);
  const rightPupilRef = useRef<SVGGElement | null>(null);

  const clearGroomTimers = () => {
    groomTimersRef.current.forEach((id) => window.clearTimeout(id));
    groomTimersRef.current = [];
  };

  const animatePawTo = (
    paw: "left" | "right",
    x: number,
    y: number,
    duration: number,
    ease: string,
    force = false
  ) => {
    const targetRef =
      paw === "left"
        ? lastLeftPawTargetRef
        : lastRightPawTargetRef;

    const previous = targetRef.current;

    if (
      !force &&
      previous &&
      Math.abs(previous.x - x) < 0.25 &&
      Math.abs(previous.y - y) < 0.25 &&
      previous.duration === duration &&
      previous.ease === ease
    ) {
      return;
    }

    targetRef.current = { x, y, duration, ease };

    const animObj =
      paw === "left"
        ? leftPawAnimObj.current
        : rightPawAnimObj.current;

    const setPosition =
      paw === "left"
        ? setLeftPawPos
        : setRightPawPos;

    animate(animObj, {
      x,
      y,
      duration,
      ease,
      onUpdate: () => {
        setPosition({
          x: animObj.x,
          y: animObj.y,
        });
      },
    });
  };

  const applyGazeToSvg = () => {
    const g = gazeAnimObj.current;

    headRef.current?.setAttribute(
      "transform",
      `translate(${g.headX.toFixed(2)}, ${g.headY.toFixed(2)}) rotate(${g.headRot.toFixed(2)} -14 -44)`
    );

    faceRef.current?.setAttribute(
      "transform",
      `translate(${(g.headX * 0.55).toFixed(2)}, ${(g.headY * 0.55).toFixed(2)})`
    );

    const irisTransform =
      `translate(${g.irisX.toFixed(2)}, ${g.irisY.toFixed(2)})`;

    leftIrisRef.current?.setAttribute("transform", irisTransform);
    rightIrisRef.current?.setAttribute("transform", irisTransform);

    leftPupilRef.current?.setAttribute(
      "transform",
      `translate(${g.leftPupilX.toFixed(2)}, ${g.pupilY.toFixed(2)}) scale(${g.pupilScale.toFixed(3)})`
    );

    rightPupilRef.current?.setAttribute(
      "transform",
      `translate(${g.rightPupilX.toFixed(2)}, ${g.pupilY.toFixed(2)}) scale(${g.pupilScale.toFixed(3)})`
    );
  };

  // Suscripciones a entrada global sin provocar renders de App.
  // Los movimientos se agrupan como máximo una vez por frame.
  useEffect(() => {
    const unsubscribeMouse = subscribeMouse((position) => {
      pendingMouseRef.current = position;

      if (mouseFrameRef.current !== null) return;

      mouseFrameRef.current = window.requestAnimationFrame(() => {
        mouseFrameRef.current = null;

        const nextPosition = pendingMouseRef.current;
        pendingMouseRef.current = null;

        if (nextPosition) {
          setNormMouse(nextPosition);
          setLastMouseTs(lastMouseTsRef.current);
          setLastActivityTs(lastActivityTsRef.current);
        }
      });
    });

    const unsubscribeActivity = subscribeActivity((activity) => {
      if (activity.type === "mouse" && activity.kind === "move") {
        return;
      }

      setLastActivityTs(activity.timestamp);

      if (activity.type === "mouse") {
        setLastMouseTs(activity.timestamp);
      }
    });

    return () => {
      unsubscribeMouse();
      unsubscribeActivity();

      if (mouseFrameRef.current !== null) {
        window.cancelAnimationFrame(mouseFrameRef.current);
        mouseFrameRef.current = null;
      }

      pendingMouseRef.current = null;
    };
  }, [subscribeMouse, subscribeActivity]);

  useEffect(() => {
    deskAudio.enabled = Boolean(settings.keySounds);
  }, [settings.keySounds]);

  // Sonido al pulsar tecla
  useEffect(() => {
    if (!settings.keySounds || keyTick === 0 || isSleeping) return;
    deskAudio.playKeyTap(lastKeyCode === "Space");
  }, [keyTick, lastKeyCode, settings.keySounds, isSleeping]);

  // Sonido al hacer clic con el ratón
  useEffect(() => {
    if (!settings.keySounds || mouseClickTick === 0 || !activeMouseBtn || isSleeping) return;
    deskAudio.playMouseClick(activeMouseBtn === "Right");
  }, [mouseClickTick, activeMouseBtn, settings.keySounds, isSleeping]);

  // Si el usuario escribe, hace clic o mueve el ratón en mitad del acicalamiento,
  // se cancela limpio: los temporizadores pendientes moverían la pata igualmente.
  useEffect(() => {
    if (idleState !== "groom") return;

    const interrupted =
      isTyping ||
      activeMouseBtn !== null ||
      lastMouseTs > groomMouseTsRef.current;

    if (!interrupted) return;

    clearGroomTimers();
    // El acicalado movió la pata sin actualizar su caché de reposo.
    lastRightPawTargetRef.current = null;
    setTongueOut(false);
    setGroomPhase("none");
    setIdleState("active");
  }, [isTyping, activeMouseBtn, idleState, lastMouseTs]);

  // 0. Respiración suave del torso (se pausa durante estiramiento aleatorio)
  useEffect(() => {
    if (!torsoRef.current || idleState === "stretch") return;
    const breathAnim = animate(torsoRef.current, {
      scaleX: [1, 1.022, 1],
      scaleY: [1, 1.014, 1],
      translateY: 0,
      duration: isSleeping ? 4000 : 3000,
      loop: true,
      ease: "inOutSine",
    });
    return () => {
      breathAnim.pause();
    };
  }, [isSleeping, idleState]);

  // Activa agarre del ratón al moverlo o hacer clic, y lo suelta tras 1.5s sin movimiento
  useEffect(() => {
    if (!hasMovedMouseOnce.current) {
      hasMovedMouseOnce.current = true;
      return;
    }
    setIsMouseActive(true);
    const releaseTimer = window.setTimeout(() => {
      setIsMouseActive(false);
    }, MOUSE_RELEASE_MS);

    return () => window.clearTimeout(releaseTimer);
  }, [lastMouseTs, activeMouseBtn]);

  // Despertar inmediatamente al detectar movimiento/clic de ratón o pulsación de tecla tras montar
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    setIsSleeping(false);
    window.setTimeout(() => {
      setIdleState("active");
    }, 0);
  }, [lastMouseTs, keyTick]);

  // Dormir tras 60s sin actividad de ratón ni teclado (única animación persistente por tiempo fijo)
  useEffect(() => {
    const sleepTimer = window.setTimeout(() => {
      clearGroomTimers();
      setTongueOut(false);
      setGroomPhase("none");
      setIsSleeping(true);
      setIdleState("active");
    }, SLEEP_TIMEOUT_MS);

    return () => window.clearTimeout(sleepTimer);
  }, [lastActivityTs]);

  // 1. Inclinación postural natural del dorso sobre la cadera
  useEffect(() => {
    if (!upperBodyPivotRef.current) return;

    const strike = getKeyStrikeTarget(lastKeyCode);
    const holdingMouse = isMouseActive || activeMouseBtn !== null;
    let bodyTilt = 0;

    if (!isSleeping) {
      if (idleState === "stretch") {
        bodyTilt = -4;
      } else if (idleState === "groom" && groomPhase !== "return") {
        bodyTilt = -2.5;
      } else if (holdingMouse && isTyping) {
        bodyTilt = strike.paw === "left" ? -4.5 : -3.5;
      } else if (holdingMouse) {
        bodyTilt = -6.5;
      } else if (isTyping) {
        bodyTilt = strike.paw === "left" ? -3 : 2.5;
      }
    }

    animate(upperBodyPivotRef.current, {
      rotate: bodyTilt,
      duration: 280,
      ease: "outQuad",
    });
  }, [isMouseActive, activeMouseBtn, isTyping, lastKeyCode, isSleeping, idleState, groomPhase]);

  // Cola de teclas flotantes en el aire
  useEffect(() => {
    if (!lastKeyCode || keyTick === 0) return;
    const strike = getKeyStrikeTarget(lastKeyCode);
    const item: FloatingKeyItem = {
      id: keyTick,
      label: formatKeyCap(lastKeyCode),
      x: strike.x + (strike.paw === "right" ? 16 : -16),
      y: strike.y - 34,
    };

    setFloatingKeys((prev) => [...prev.slice(-2), item]);

    const timer = window.setTimeout(() => {
      setFloatingKeys((prev) => prev.filter((k) => k.id !== item.id));
    }, 680);

    return () => window.clearTimeout(timer);
  }, [keyTick, lastKeyCode]);

  // 1. Seguimiento de mirada y pupilas al mover el ratón
  // Se recrea al despertar: createAnimatable toma como origen los valores actuales
  // del objeto de mirada, así que la cabeza parte de la pose de sueño en vez de
  // saltar a los últimos valores rastreados antes de dormirse.
  useEffect(() => {
    if (isSleeping) {
      gazeAnimatableRef.current = null;
      return;
    }

    const animatable = createAnimatable(gazeAnimObj.current, {
      headRot: { duration: 150, ease: "outQuad" },
      headX: { duration: 150, ease: "outQuad" },
      headY: { duration: 150, ease: "outQuad" },
      irisX: { duration: 150, ease: "outQuad" },
      irisY: { duration: 150, ease: "outQuad" },
      leftPupilX: { duration: 150, ease: "outQuad" },
      rightPupilX: { duration: 150, ease: "outQuad" },
      pupilY: { duration: 150, ease: "outQuad" },
      pupilScale: { duration: 150, ease: "outQuad" },
    });

    animatable.animations.headRot.onRender = applyGazeToSvg;

    gazeAnimatableRef.current = animatable;

    return () => {
      if (gazeAnimatableRef.current === animatable) {
        gazeAnimatableRef.current = null;
      }

      Object.values(animatable.animations).forEach((animation) => {
        animation.pause();
      });
    };
  }, [isSleeping]);

  // 2. Seguimiento continuo del puntero y postura de cabeza al acicalarse
  useEffect(() => {
    if (isSleeping) {
      animate(gazeAnimObj.current, {
        headRot: -6,
        headX: 0,
        headY: 9,
        irisX: 0,
        irisY: 0,
        leftPupilX: 0,
        rightPupilX: 0,
        pupilY: 0,
        pupilScale: 1,
        duration: 850,
        ease: "inOutQuad",
        onUpdate: applyGazeToSvg,
      });
      return;
    }

    if (idleState === "groom") {
      if (groomPhase === "bow") {
        animate(gazeAnimObj.current, {
          headRot: -11,
          headX: -4,
          headY: 13,
          irisX: 0,
          irisY: 0,
          leftPupilX: 0,
          rightPupilX: 0,
          pupilY: 0,
          pupilScale: 1,
          duration: 360,
          ease: "outQuad",
          onUpdate: applyGazeToSvg,
        });
      } else if (groomPhase === "lick") {
        animate(gazeAnimObj.current, {
          headRot: [-11, -13.5, -10.5, -13.5, -11],
          headX: -4,
          headY: [13, 15, 12.5, 15, 13],
          irisX: 0,
          irisY: 0,
          leftPupilX: 0,
          rightPupilX: 0,
          pupilY: 0,
          pupilScale: 1,
          duration: 1150,
          ease: "inOutSine",
          onUpdate: applyGazeToSvg,
        });
      } else if (groomPhase === "return") {
        animate(gazeAnimObj.current, {
          headRot: 0,
          headX: 0,
          headY: 0,
          irisX: 0,
          irisY: 0,
          leftPupilX: 0,
          rightPupilX: 0,
          pupilY: 0,
          pupilScale: 1,
          duration: 380,
          ease: "outBack(1.2)",
          onUpdate: applyGazeToSvg,
        });
      }
      return;
    }

    if (idleState === "lookAround" || idleState === "curiousTilt") return;

    const catRect = upperBodyPivotRef.current?.getBoundingClientRect();

    // El listener nativo entrega píxeles físicos del escritorio completo y las
    // dimensiones de la pantalla primaria. El centro del gato se lleva a ese mismo
    // espacio (escala de ventana incluida) antes de restar, y el recorte se aplica
    // al delta: si el gato vive en un monitor inferior, el puntero por debajo de
    // él sigue produciendo un desplazamiento hacia abajo.
    const pixelRatio = window.devicePixelRatio || 1;
    const screenWidth = (window.screen.width || 1) * pixelRatio;
    const screenHeight = (window.screen.height || 1) * pixelRatio;

    const catCenterX = catRect
      ? ((window.screenX + catRect.left + catRect.width / 2) * pixelRatio) /
        screenWidth
      : 0.5;

    const catCenterY = catRect
      ? ((window.screenY + catRect.top + catRect.height / 2) * pixelRatio) /
        screenHeight
      : 0.5;

    const dx = Math.max(
      -0.5,
      Math.min(0.5, normMouse.x - catCenterX)
    );

    const dy = Math.max(
      -0.5,
      Math.min(0.5, normMouse.y - catCenterY)
    );

    const radialDist = Math.min(1, Math.hypot(dx, dy) / 0.7071);
    const nearFactor = 1 - radialDist;

    const convergence = nearFactor * 1.45;
    const basePupilX = dx * 8.5;

    const gaze = gazeAnimatableRef.current;

    if (!gaze) return;

    gaze.headRot(dx * 15);
    gaze.headX(dx * 9);
    gaze.headY(dy * 6 + nearFactor * 2.2 - radialDist * 1.8);
    gaze.irisX(dx * 3.2);
    gaze.irisY(dy * 2.4);
    gaze.leftPupilX(basePupilX + convergence);
    gaze.rightPupilX(basePupilX - convergence);
    gaze.pupilY(dy * 5.2);
    gaze.pupilScale(0.9 + nearFactor * 0.2);
  }, [normMouse.x, normMouse.y, idleState, groomPhase, isSleeping]);

  // 3. Cinemática de patas y ratón
  useEffect(() => {
    if (isSleeping) {
      if (mouseDeviceRef.current) {
        const lastTarget = lastMouseTargetRef.current;

        if (
          !lastTarget ||
          lastTarget.x !== 0 ||
          lastTarget.y !== 0
        ) {
          lastMouseTargetRef.current = { x: 0, y: 0 };

          animate(mouseDeviceRef.current, {
            translateX: 0,
            translateY: 0,
            duration: 180,
            ease: "outQuad",
          });
        }
      }
      animatePawTo("left", -44, 92, 220, "outQuad");
      animatePawTo("right", 28, 92, 220, "outQuad");
      return;
    }

    const holdingMouse = isMouseActive || activeMouseBtn !== null;

    // Las coordenadas llegan sin recortar (el gato puede estar en otro monitor);
    // el ratón ilustrado se mantiene dentro de la pantalla primaria.
    const pointerX = Math.min(1, Math.max(0, normMouse.x));
    const pointerY = Math.min(1, Math.max(0, normMouse.y));
    const mx = (pointerX - 0.5) * 12;
    const my = (pointerY - 0.5) * 8 + (activeMouseBtn ? 2.5 : 0);

    if (mouseDeviceRef.current) {
      const targetX = holdingMouse ? mx : 0;
      const targetY = holdingMouse ? my : 0;
      const lastTarget = lastMouseTargetRef.current;

      const targetChanged =
        !lastTarget ||
        Math.abs(lastTarget.x - targetX) > 0.5 ||
        Math.abs(lastTarget.y - targetY) > 0.5;

      if (targetChanged) {
        lastMouseTargetRef.current = {
          x: targetX,
          y: targetY,
        };

        animate(mouseDeviceRef.current, {
          translateX: targetX,
          translateY: targetY,
          duration: 150,
          ease: "outQuad",
        });
      }
    }

    if (idleState === "groom") return;

    const strike = getKeyStrikeTarget(lastKeyCode);

    let leftTargetX = -44;
    let leftTargetY = 92;

    if (holdingMouse) {
      leftTargetX = -131 + mx;
      leftTargetY = 95 + my;
    } else if (isTyping && strike.paw === "left") {
      leftTargetX = strike.x;
      leftTargetY = strike.y;
    } else if (isTyping && strike.paw === "right") {
      leftTargetX = -28;
      leftTargetY = 44;
    }

    let rightTargetX = 28;
    let rightTargetY = 92;

    if (isTyping) {
      if (holdingMouse) {
        rightTargetX = strike.x;
        rightTargetY = strike.y;
      } else if (strike.paw === "right") {
        rightTargetX = strike.x;
        rightTargetY = strike.y;
      } else {
        rightTargetX = 14;
        rightTargetY = 44;
      }
    }

    const leftLast = lastLeftPawTargetRef.current;

    const leftChanged =
      !leftLast ||
      Math.abs(leftLast.x - leftTargetX) > 0.5 ||
      Math.abs(leftLast.y - leftTargetY) > 0.5 ||
      leftLast.duration !== (isTyping && !holdingMouse ? 105 : 190) ||
      leftLast.ease !== (isTyping && !holdingMouse ? "outBack(1.35)" : "outQuad");

    if (leftChanged) {
      const duration = isTyping && !holdingMouse ? 105 : 190;
      const ease = isTyping && !holdingMouse ? "outBack(1.35)" : "outQuad";

      lastLeftPawTargetRef.current = {
        x: -44,
        y: 92,
        duration: 220,
        ease: "outQuad",
      };

      animatePawTo("left", leftTargetX, leftTargetY, duration, ease);
    }

    const rightDuration = isTyping ? 105 : 190;
    const rightEase = isTyping ? "outBack(1.35)" : "outQuad";
    const rightLast = lastRightPawTargetRef.current;

    const rightChanged =
      !rightLast ||
      Math.abs(rightLast.x - rightTargetX) > 0.5 ||
      Math.abs(rightLast.y - rightTargetY) > 0.5 ||
      rightLast.duration !== rightDuration ||
      rightLast.ease !== rightEase;

    if (rightChanged) {
      lastRightPawTargetRef.current = {
        x: 28,
        y: 92,
        duration: 220,
        ease: "outQuad",
      };

      animatePawTo("right", rightTargetX, rightTargetY, rightDuration, rightEase);
    }
  }, [normMouse.x, normMouse.y, activeMouseBtn, isTyping, isMouseActive, lastKeyCode, keyTick, idleState, isSleeping]);

  // 4. Orejas cada 15s
  useEffect(() => {
    if (isSleeping) return;
    const interval = window.setInterval(() => {
      const variant = earIndexRef.current % 4;
      earIndexRef.current += 1;
      const lEar = leftEarRef.current;
      const rEar = rightEarRef.current;
      if (!lEar || !rEar) return;

      if (variant === 0) {
        animate(lEar, { rotate: [0, -15, 4, -11, 0], duration: 540, ease: "inOutSine" });
      } else if (variant === 1) {
        animate(lEar, { rotate: [0, -13, -13, 0], duration: 1050, ease: "inOutQuad" });
        animate(rEar, { rotate: [0, 8, 8, 0], duration: 1050, ease: "inOutQuad" });
      } else if (variant === 2) {
        animate(rEar, { rotate: [0, 14, -9, 0], duration: 950, ease: "inOutSine" });
      } else {
        animate([lEar, rEar], { scaleY: [1, 0.84, 1], duration: 880, ease: "inOutQuad" });
      }
    }, 15000);

    return () => window.clearInterval(interval);
  }, [isSleeping]);

  // 5. Velocidad de cola acorde al ritmo de escritura vs. estado idle
  useEffect(() => {
    if (!isTyping) return;
    const now = Date.now();
    const recent = keyTimestampsRef.current.filter((ts) => now - ts < 1200);
    recent.push(now);
    keyTimestampsRef.current = recent;

    if (recent.length >= 4) {
      setTailSpeedLevel("fast");
    } else {
      setTailSpeedLevel("normal");
    }
  }, [keyTick, isTyping]);

  useEffect(() => {
    const checkTailDecay = window.setInterval(() => {
      const now = Date.now();
      const recentCount = keyTimestampsRef.current.filter((ts) => now - ts < 1200).length;
      if (recentCount >= 4) {
        setTailSpeedLevel("fast");
      } else if (recentCount >= 1 || isTyping || isMouseActive) {
        setTailSpeedLevel("normal");
      } else {
        setTailSpeedLevel("idle");
      }
    }, 450);

    return () => window.clearInterval(checkTailDecay);
  }, [isTyping, isMouseActive]);

  useEffect(() => {
    if (!tailRef.current || idleState === "tailFlick") return;

    const config = isSleeping
      ? { rotate: [-0.8, 1.4, -0.8], duration: 6200 }
      : tailSpeedLevel === "fast"
        ? { rotate: [-9, 17, -9], duration: 330 }
        : tailSpeedLevel === "normal"
          ? { rotate: [-4, 10, -4], duration: 1650 }
          : { rotate: [-2.2, 5.5, -2.2], duration: 4800 };

    const anim = animate(tailRef.current, {
      rotate: config.rotate,
      duration: config.duration,
      loop: true,
      ease: "inOutSine",
    });

    return () => {
      anim.pause();
    };
  }, [tailSpeedLevel, isSleeping, idleState]);

  // 6. Pool aleatorio de las 7 animaciones de reposo (baraja sin repetición)
  useEffect(() => {
    if (isSleeping) return;
    let loopTimer: number | null = null;
    let resetTimer: number | null = null;

    const drawNextIdle = (): Exclude<IdleState, "active"> => {
      if (idleBagRef.current.length === 0) {
        const shuffled = [...RANDOM_IDLE_POOL].sort(() => Math.random() - 0.5);
        if (shuffled[0] === lastRandomIdleRef.current && shuffled.length > 1) {
          [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
        }
        idleBagRef.current = shuffled;
      }
      const next = idleBagRef.current.pop()!;
      lastRandomIdleRef.current = next;
      return next;
    };

    const scheduleNextRandomIdle = () => {
      const randomDelay = 3200 + Math.floor(Math.random() * 3300); // 3.2s a 6.5s
      loopTimer = window.setTimeout(() => {
        const elapsed = Date.now() - lastActivityTsRef.current;
        if (
          elapsed >= 3000 &&
          elapsed < SLEEP_TIMEOUT_MS &&
          idleStateRef.current === "active" &&
          !isTypingRef.current
        ) {
          const chosen = drawNextIdle();
          setIdleState(chosen);

          if (chosen === "lookAround") {
            animate(gazeAnimObj.current, {
              headRot: [-13, 13, 0],
              headX: [-5, 5, 0],
              leftPupilX: [-5.5, 5.5, 0],
              rightPupilX: [-5.5, 5.5, 0],
              duration: 2100,
              ease: "inOutSine",
              onUpdate: applyGazeToSvg,
            });
            resetTimer = window.setTimeout(() => setIdleState("active"), 2200);
          } else if (chosen === "blink") {
            resetTimer = window.setTimeout(() => setIdleState("active"), 550);
          } else if (chosen === "earTwitch") {
            if (leftEarRef.current) {
              animate(leftEarRef.current, {
                rotate: [0, -22, 6, -16, 0],
                scaleY: [1, 0.86, 1],
                duration: 620,
                ease: "inOutSine",
              });
            }
            if (rightEarRef.current) {
              animate(rightEarRef.current, {
                rotate: [0, 14, -4, 10, 0],
                duration: 620,
                ease: "inOutSine",
              });
            }
            resetTimer = window.setTimeout(() => setIdleState("active"), 700);
          } else if (chosen === "stretch") {
            if (torsoRef.current) {
              animate(torsoRef.current, {
                scaleY: [1, 1.055, 1],
                scaleX: [1, 0.975, 1],
                translateY: [0, -4, 0],
                duration: 1450,
                ease: "inOutSine",
              });
            }
            resetTimer = window.setTimeout(() => setIdleState("active"), 1550);
          } else if (chosen === "curiousTilt") {
            animate(gazeAnimObj.current, {
              headRot: [0, 15, 15, 0],
              headY: [0, -3, -3, 0],
              irisY: [0, -2.5, -2.5, 0],
              pupilY: [0, -4, -4, 0],
              pupilScale: [1, 1.22, 1.22, 1],
              duration: 1700,
              ease: "inOutSine",
              onUpdate: applyGazeToSvg,
            });
            resetTimer = window.setTimeout(() => setIdleState("active"), 1800);
          } else if (chosen === "tailFlick") {
            if (tailRef.current) {
              animate(tailRef.current, {
                rotate: [0, 24, -12, 16, 0],
                duration: 850,
                ease: "outBack(1.6)",
              });
            }
            resetTimer = window.setTimeout(() => setIdleState("active"), 950);
          } else if (chosen === "groom") {
            clearGroomTimers();
            // Desde aquí la pata derecha la mueve el acicalado: la caché de reposo
            // queda inválida para que una cancelación pueda recolocarla.
            lastRightPawTargetRef.current = null;
            groomMouseTsRef.current = lastMouseTsRef.current;
            setGroomPhase("bow");

            const t1 = window.setTimeout(() => {
              animate(rightPawAnimObj.current, {
                x: -12,
                y: -13,
                duration: 360,
                ease: "outQuad",
                onUpdate: () => {
                  setRightPawPos({ x: rightPawAnimObj.current.x, y: rightPawAnimObj.current.y });
                },
              });
            }, 220);

            const t2 = window.setTimeout(() => {
              setGroomPhase("lick");
              setTongueOut(true);
              animate(rightPawAnimObj.current, {
                y: [-13, -17, -12, -17, -13],
                duration: 1150,
                ease: "inOutSine",
                onUpdate: () => {
                  setRightPawPos({ x: rightPawAnimObj.current.x, y: rightPawAnimObj.current.y });
                },
              });
            }, 580);

            const t3 = window.setTimeout(() => setTongueOut(false), 880);
            const t4 = window.setTimeout(() => setTongueOut(true), 1040);
            const t5 = window.setTimeout(() => setTongueOut(false), 1340);
            const t6 = window.setTimeout(() => setTongueOut(true), 1480);

            const t7 = window.setTimeout(() => {
              setTongueOut(false);
              animate(rightPawAnimObj.current, {
                x: 28,
                y: 92,
                duration: 420,
                ease: "outQuad",
                onUpdate: () => {
                  setRightPawPos({ x: rightPawAnimObj.current.x, y: rightPawAnimObj.current.y });
                },
              });
            }, 1760);

            const t8 = window.setTimeout(() => {
              setGroomPhase("return");
            }, 2160);

            const t9 = window.setTimeout(() => {
              setGroomPhase("none");
              setIdleState("active");
            }, 2580);

            groomTimersRef.current = [t1, t2, t3, t4, t5, t6, t7, t8, t9];
          }
        }
        scheduleNextRandomIdle();
      }, randomDelay);
    };

    scheduleNextRandomIdle();

    return () => {
      if (loopTimer) window.clearTimeout(loopTimer);
      if (resetTimer) window.clearTimeout(resetTimer);
      clearGroomTimers();
    };
  }, [isSleeping]);

  const handleHeadMouseMove = (e: MouseEvent) => {
    if (lastPetX.current !== null) {
      petAccum.current += Math.abs(e.clientX - lastPetX.current);
      if (petAccum.current > 24) {
        setIsPetting(true);
        petAccum.current = 0;
        if (petTimeout.current) window.clearTimeout(petTimeout.current);
        petTimeout.current = window.setTimeout(() => setIsPetting(false), 950);
      }
    }
    lastPetX.current = e.clientX;
  };

  const handleHeadMouseLeave = () => {
    setIsHeadHovered(false);
    setIsPetting(false);
    lastPetX.current = null;
    petAccum.current = 0;
  };

  const isSpecialAlert = !isSleeping && isTyping && lastKeyCode !== null && SPECIAL_REACT_KEYS.has(lastKeyCode);
  const isGrooming = !isSleeping && idleState === "groom" && !isTyping;
  const eyesClosed = !isSleeping && (isHeadHovered || isPetting || idleState === "blink");
  const activeStrike = isTyping && !isSleeping ? getKeyStrikeTarget(lastKeyCode) : null;
  const isSpacePressed = activeStrike !== null && lastKeyCode === "Space";

  const kbSideColor = isDarkKb ? "#141417" : "#1c1c20";
  const kbTopColor = isDarkKb ? "#27272d" : "#2e2e33";
  const keyCapSide = isDarkKb ? "#2e2e35" : "#d8d4c8";
  const keyCapTop = isDarkKb ? "#4b4b54" : "#f7f6f1";
  const keyAltSide = isDarkKb ? "#3f3f47" : "#bcb8ac";
  const keyAltTop = isDarkKb ? "#5c5c66" : "#e5e2d8";
  const keyAccentSide = "#c27828";
  const keyAccentTop = "#f3a847";

  const leftShoulder = { x: -34, y: 12 };
  const rightShoulder = { x: 8, y: 12 };

  const isLeftTucked = leftPawPos.y < 60;
  const isRightTucked = rightPawPos.y < 60;

  const leftElbow = {
    x: (leftShoulder.x + leftPawPos.x) * 0.5 + (isLeftTucked ? -14 : -6),
    y: (leftShoulder.y + leftPawPos.y) * 0.5 + (isLeftTucked ? 14 : -2),
  };
  const rightElbow = {
    x: (rightShoulder.x + rightPawPos.x) * 0.5 + (isGrooming || isRightTucked ? 18 : 6),
    y: (rightShoulder.y + rightPawPos.y) * 0.5 + (isGrooming || isRightTucked ? 20 : -2),
  };

  const leftLimb = buildArticulatedLimb(
    leftShoulder,
    leftPawPos,
    isLeftTucked ? -14 : -6,
    isLeftTucked ? 14 : -2
  );
  const rightLimb = buildArticulatedLimb(
    rightShoulder,
    rightPawPos,
    isGrooming || isRightTucked ? 18 : 6,
    isGrooming || isRightTucked ? 20 : -2
  );

  const softShadowOpacity = settings.catCoat === "black" ? "0.42" : "0.22";
  const svgWidth = Math.round(338 * avatarScale);
  const svgHeight = Math.round(308 * avatarScale);

  return (
    <div
      style={{ width: `${svgWidth}px`, height: `${svgHeight}px` }}
      class="pointer-events-none relative flex items-center justify-center select-none transition-all duration-150"
    >
      <svg
        viewBox="-162 -115 302 275"
        class="pointer-events-none h-full w-full overflow-visible"
      >
        <defs>
          <filter id="softFurShadow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" />
          </filter>
          <radialGradient id={`siameseMuzzle-${settings.catCoat}`} cx="48%" cy="56%" r="54%">
            <stop offset="0%" stop-color={c.point} stop-opacity="0.96" />
            <stop offset="62%" stop-color={c.point} stop-opacity="0.65" />
            <stop offset="100%" stop-color={c.body} stop-opacity="0" />
          </radialGradient>

          <linearGradient
            id={`pawGradLeft-${settings.catCoat}`}
            gradientUnits="userSpaceOnUse"
            x1={leftShoulder.x}
            y1={leftShoulder.y}
            x2={leftPawPos.x}
            y2={leftPawPos.y}
          >
            <stop offset="0%" stop-color={c.body} />
            <stop offset="45%" stop-color={c.body} />
            <stop offset="100%" stop-color={c.pawTip} />
          </linearGradient>

          <linearGradient
            id={`pawGradRight-${settings.catCoat}`}
            gradientUnits="userSpaceOnUse"
            x1={rightShoulder.x}
            y1={rightShoulder.y}
            x2={rightPawPos.x}
            y2={rightPawPos.y}
          >
            <stop offset="0%" stop-color={c.body} />
            <stop offset="45%" stop-color={c.body} />
            <stop offset="100%" stop-color={c.pawTip} />
          </linearGradient>

          <filter id="kbGrain" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" result="grain" />
            <feColorMatrix
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.05 0"
              in="grain"
              result="softGrain"
            />
            <feComposite operator="in" in="softGrain" in2="SourceGraphic" result="clippedGrain" />
            <feBlend mode="multiply" in="SourceGraphic" in2="clippedGrain" />
          </filter>
        </defs>

        {/* Grupo interactivo del personaje */}
        <g data-cat-interactive="true" class="pointer-events-auto cursor-grab active:cursor-grabbing">
          {/* 1. COLA CURVA CON PUNTA CALICÓ */}
          <g ref={tailRef} style={{ transformOrigin: "44px 52px" }}>
            <path
              d={isSleeping ? "M 44 60 C 76 72, 102 70, 128 72" : "M 44 52 C 78 60, 92 28, 118 32"}
              fill="none"
              stroke={c.point}
              stroke-width="14"
              stroke-linecap="round"
            />
            {settings.catCoat === "calico" && !isSleeping && (
              <path
                d="M 102 35 C 109 31, 114 31, 118 32"
                fill="none"
                stroke="#e38b47"
                stroke-width="14"
                stroke-linecap="round"
              />
            )}
          </g>

          {/* 2. PATAS TRASERAS ANCLADAS AL SUELO */}
          <g>
            <ellipse
              cx="-46"
              cy="78"
              rx="15"
              ry="11"
              fill={c.pawTip}
              stroke={c.hindOutline}
              stroke-width="1.8"
            />
            <ellipse
              cx="24"
              cy="78"
              rx="15"
              ry="11"
              fill={c.pawTip}
              stroke={c.hindOutline}
              stroke-width="1.8"
            />
            <g filter="url(#softFurShadow)" opacity="0.28" pointer-events-none>
              <ellipse cx="-46" cy="87" rx="16" ry="5.5" fill={c.shade} />
              <ellipse cx="24" cy="87" rx="16" ry="5.5" fill={c.shade} />
            </g>
          </g>

          {/* 3. RATÓN COMPACTO A LA IZQUIERDA (invertido arriba/abajo para coherencia con el gato, sin cambiar de pata) */}
          <g ref={mouseDeviceRef}>
            <g transform="translate(-134, 104) rotate(168)">
              <ellipse
                cx="0"
                cy="0"
                rx="16"
                ry="21"
                fill={isDarkKb ? "#27272a" : "#ffffff"}
                stroke="#18181b"
                stroke-width="2.2"
              />
              {activeMouseBtn === "Right" && (
                <path
                  d="M 14 -2 C 14 -14, 2 -20, 0 -20 L 0 -2 Z"
                  fill="#22d3ee"
                />
              )}
              {activeMouseBtn === "Left" && (
                <path
                  d="M -14 -2 C -14 -14, -2 -20, 0 -20 L 0 -2 Z"
                  fill="#22d3ee"
                />
              )}
              <rect x="-1.8" y="-13" width="3.6" height="7" rx="1.8" fill="#f59e0b" />
              <line x1="0" y1="-20" x2="0" y2="-2" stroke="#18181b" stroke-width="1.5" />
            </g>
          </g>

          {/* 4. TECLADO HORIZONTAL COMPACTO SIN RGB */}
          <g transform="translate(8, 114)">
            <path
              d="M -104 -27 L 104 -27 L 114 33 Q 114 38 107 38 L -107 38 Q -114 38 -114 33 Z"
              fill={kbSideColor}
              stroke="#09090b"
              stroke-width="2"
              stroke-linejoin="round"
            />

            <path
              filter="url(#kbGrain)"
              d="M -102 -28 L 102 -28 L 111 28 L -111 28 Z"
              fill={kbTopColor}
              stroke="#09090b"
              stroke-width="1.4"
              stroke-linejoin="round"
            />

            {/* Fila 1 (incluye barra espaciadora completa de x=-38, width=92) */}
            <g transform="translate(0, -16)">
              <rect x="-96" y="-3" width="14" height="8" rx="2" fill={keyAltSide} />
              <rect x="-96" y="-4.5" width="14" height="7.5" rx="2" fill={keyAltTop} />
              <rect x="-78" y="-3" width="15" height="8" rx="2" fill={keyAltSide} />
              <rect x="-78" y="-4.5" width="15" height="7.5" rx="2" fill={keyAltTop} />
              <rect x="-59" y="-3" width="17" height="8" rx="2" fill={keyAltSide} />
              <rect x="-59" y="-4.5" width="17" height="7.5" rx="2" fill={keyAltTop} />
              <rect x="-38" y="-3" width="92" height="8" rx="2.2" fill={keyCapSide} />
              <rect x="-38" y="-4.5" width="92" height="7.5" rx="2.2" fill={keyCapTop} />
              <rect x="58" y="-3" width="17" height="8" rx="2" fill={keyAltSide} />
              <rect x="58" y="-4.5" width="17" height="7.5" rx="2" fill={keyAltTop} />
              <rect x="79" y="-3" width="18" height="8" rx="2" fill={keyAltSide} />
              <rect x="79" y="-4.5" width="18" height="7.5" rx="2" fill={keyAltTop} />
            </g>

            {/* Fila 2 */}
            <g transform="translate(0, -5)">
              <rect x="-98" y="-3" width="20" height="8" rx="2" fill={settings.highlightSpecialKeys ? keyAccentSide : keyAltSide} />
              <rect x="-98" y="-4.5" width="20" height="7.5" rx="2" fill={settings.highlightSpecialKeys ? keyAccentTop : keyAltTop} />
              {[-69, -52, -35, -18, -1, 16, 33, 50, 67].map((kx, idx) => (
                <g key={idx}>
                  <rect x={kx - 6.5} y="-3" width="13" height="8" rx="2" fill={keyCapSide} />
                  <rect x={kx - 6.5} y="-4.5" width="13" height="7.5" rx="2" fill={keyCapTop} />
                </g>
              ))}
              <rect x="76" y="-3" width="22" height="8" rx="2" fill={keyAltSide} />
              <rect x="76" y="-4.5" width="22" height="7.5" rx="2" fill={keyAltTop} />
            </g>

            {/* Fila 3 */}
            <g transform="translate(0, 6)">
              <rect x="-99" y="-3" width="22" height="8" rx="2" fill={keyAltSide} />
              <rect x="-99" y="-4.5" width="22" height="7.5" rx="2" fill={keyAltTop} />
              {[-68, -51, -34, -17, 0, 17, 34, 51, 68].map((kx, idx) => (
                <g key={idx}>
                  <rect x={kx - 6.5} y="-3" width="13" height="8" rx="2" fill={keyCapSide} />
                  <rect x={kx - 6.5} y="-4.5" width="13" height="7.5" rx="2" fill={keyCapTop} />
                </g>
              ))}
              <rect x="77" y="-3" width="22" height="8" rx="2" fill={keyAltSide} />
              <rect x="77" y="-4.5" width="22" height="7.5" rx="2" fill={keyAltTop} />
            </g>

            {/* Fila 4 */}
            <g transform="translate(0, 17)">
              {[-89, -71, -53, -35, -17, 1, 19, 37, 55, 73, 91].map((kx, idx) => {
                const isEdge = idx === 0 || idx === 10;
                const isRightAccent = idx === 10 && settings.highlightSpecialKeys;
                return (
                  <g key={idx}>
                    <rect
                      x={kx - 7}
                      y="-3"
                      width="14"
                      height="8.5"
                      rx="2"
                      fill={isRightAccent ? keyAccentSide : isEdge ? keyAltSide : keyCapSide}
                    />
                    <rect
                      x={kx - 7}
                      y="-4.5"
                      width="14"
                      height="8"
                      rx="2"
                      fill={isRightAccent ? keyAccentTop : isEdge ? keyAltTop : keyCapTop}
                    />
                  </g>
                );
              })}
            </g>

            {/* Tecla iluminada al ser pulsada (barra espaciadora completa cuando es Space) */}
            {activeStrike && (
              <rect
                x={
                  isSpacePressed
                    ? -38
                    : lastKeyCode === "Enter"
                      ? 77
                      : activeStrike.x - 8 - 6.5
                }
                y={
                  isSpacePressed
                    ? -20.5
                    : activeStrike.y - 118.5
                }
                width={
                  isSpacePressed
                    ? 92
                    : lastKeyCode === "Enter"
                      ? 22
                      : 13
                }
                height={7.5}
                rx="2"
                fill="#f3d5a5"
                opacity="0.95"
              />
            )}
          </g>

          {/* 5. GRUPO PIVOTE SUPERIOR */}
          <g ref={upperBodyPivotRef} style={{ transformOrigin: "-12px 76px" }}>
            <g ref={torsoRef} style={{ transformOrigin: "-12px 76px" }}>
              <path
                d="M -52 75
                   C -58 56, -52 24, -44 -2
                   C -40 -16, -38 -28, -36 -38
                   C -22 -48, 2 -46, 12 -34
                   C 20 -22, 26 -12, 34 2
                   C 46 22, 52 50, 44 73
                   C 34 83, -44 83, -52 75 Z"
                fill={c.body}
              />

              <ellipse
                cx="-14"
                cy="-22"
                rx="28"
                ry="9"
                fill={c.shade}
                opacity={settings.catCoat === "black" ? "0.45" : "0.24"}
                filter="url(#softFurShadow)"
                pointer-events-none
              />

              <path
                d="M -52 75 C -58 56, -52 24, -44 -2"
                fill="none"
                stroke={c.shade}
                stroke-width="1.4"
                stroke-linecap="round"
                opacity="0.45"
              />

              {c.spot && (
                <path
                  d="M 22 -14 C 36 4, 48 34, 43 66 C 28 62, 18 36, 15 10 Z"
                  fill={c.spot}
                  opacity="0.92"
                />
              )}
              {settings.catCoat === "calico" && (
                <path
                  d="M -51 28 C -55 46, -54 62, -49 72 C -44 60, -45 42, -51 28 Z"
                  fill="#231f1e"
                />
              )}

              {c.stripe && (
                <g fill="none" stroke={c.stripe} stroke-width="4" stroke-linecap="round" opacity="0.72">
                  <path d="M 8 -14 Q 18 -12 25 -8" />
                  <path d="M 12 2 Q 24 4 33 9" />
                  <path d="M 15 18 Q 28 21 38 26" />
                </g>
              )}
            </g>

            <g filter="url(#softFurShadow)" opacity={softShadowOpacity} pointer-events-none>
              <ellipse cx={leftElbow.x} cy={leftElbow.y + 8} rx="11" ry="6" fill={c.shade} />
              <ellipse cx={rightElbow.x} cy={rightElbow.y + 8} rx="11" ry="6" fill={c.shade} />
            </g>

            {/* Brazo izquierdo */}
            <g>
              <path
                d={leftLimb.armPath}
                fill="none"
                stroke={`url(#pawGradLeft-${settings.catCoat})`}
                stroke-width="18"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d={leftLimb.innerEdge}
                fill="none"
                stroke={c.shade}
                stroke-width="1.45"
                stroke-linecap="round"
                opacity="0.82"
              />
              <path
                d={leftLimb.outerEdge}
                fill="none"
                stroke={c.shade}
                stroke-width="1.15"
                stroke-linecap="round"
                opacity="0.48"
              />
              <path
                d={leftLimb.elbowCrease}
                fill="none"
                stroke={c.shade}
                stroke-width="1.2"
                stroke-linecap="round"
                opacity="0.55"
              />
              <circle
                cx={leftPawPos.x}
                cy={leftPawPos.y}
                r="9.5"
                fill={c.pawTip}
                stroke={isLeftTucked ? c.shade : "none"}
                stroke-width={isLeftTucked ? "1.4" : "0"}
              />
            </g>

            {/* Cabeza */}
            <g
              ref={headRef}
              transform={`translate(${gazeOffset.headX.toFixed(2)}, ${gazeOffset.headY.toFixed(2)}) rotate(${gazeOffset.headRot.toFixed(2)} -14 -44)`}
              onMouseEnter={() => setIsHeadHovered(true)}
              onMouseMove={handleHeadMouseMove}
              onMouseLeave={handleHeadMouseLeave}
            >
              <g ref={leftEarRef} style={{ transformOrigin: "-42px -74px" }}>
                <path d="M -54 -62 Q -58 -96 -45 -100 Q -32 -96 -26 -74 Z" fill={c.earLeft} />
                <path d="M -49 -66 Q -51 -88 -44 -90 Q -35 -88 -31 -74 Z" fill={c.earInner} />
              </g>

              <g ref={rightEarRef} style={{ transformOrigin: "12px -78px" }}>
                <path d="M -2 -76 Q 7 -106 20 -106 Q 30 -98 25 -66 Z" fill={c.earRight} />
                <path d="M 3 -76 Q 9 -96 18 -96 Q 25 -90 21 -68 Z" fill={c.earInner} />
              </g>

              <ellipse cx="-15" cy="-54" rx="44" ry="35" transform="rotate(-4 -15 -54)" fill={c.body} />

              {settings.catCoat === "calico" && (
                <>
                  <path
                    d="M -56 -64 C -54 -84, -32 -90, -14 -86 C -16 -68, -36 -60, -56 -64 Z"
                    fill="#e38b47"
                  />
                  <path
                    d="M 4 -86 C 20 -82, 30 -68, 28 -52 C 16 -54, 6 -68, 4 -86 Z"
                    fill="#231f1e"
                  />
                </>
              )}
              {settings.catCoat === "orange" && c.spot && (
                <path
                  d="M -50 -74 C -36 -90, -16 -88, -10 -70 C -24 -64, -40 -66, -50 -74 Z"
                  fill={c.spot}
                />
              )}

              <g
                ref={faceRef}
                transform={`translate(${(gazeOffset.headX * 0.55).toFixed(2)}, ${(gazeOffset.headY * 0.55).toFixed(2)})`}
              >
                {(settings.catCoat === "siamese" || c.muzzleGlow) && (
                  <ellipse
                    cx="-15"
                    cy="-45"
                    rx="26"
                    ry="18"
                    fill={`url(#siameseMuzzle-${settings.catCoat})`}
                    pointer-events-none
                  />
                )}

                {isSleeping && (
                  <g fill="#94a3b8" font-family="ui-sans-serif, system-ui, sans-serif" font-weight="800">
                    <text x="34" y="-78" font-size="13" class="anim-zzz-1">
                      z
                    </text>
                    <text x="46" y="-92" font-size="17" class="anim-zzz-2">
                      Z
                    </text>
                  </g>
                )}

                {isPetting && !isSleeping && (
                  <g class="anim-heart" transform="translate(34, -92)">
                    <path d="M 0 4 C -6 -2, -12 3, 0 12 C 12 3, 6 -2, 0 4 Z" fill="#fb7185" />
                  </g>
                )}

                {isSleeping || isGrooming ? (
                  <g
                    stroke={isGrooming ? c.eyeIris : "#18181b"}
                    stroke-width="2.6"
                    fill="none"
                    stroke-linecap="round"
                    opacity="0.9"
                  >
                    <path d="M -42 -54 Q -31 -48 -20 -54" />
                    <path d="M -5 -57 Q 6 -51 17 -57" />
                  </g>
                ) : eyesClosed ? (
                  <g stroke="#18181b" stroke-width="2.6" fill="none" stroke-linecap="round">
                    <path d="M -42 -55 Q -31 -65 -20 -55" />
                    <path d="M -5 -58 Q 6 -68 17 -58" />
                  </g>
                ) : (
                  <>
                    <g transform="translate(-31, -54) rotate(-5)">
                      <g
                        ref={leftIrisRef}
                        transform={`translate(${gazeOffset.irisX.toFixed(2)}, ${gazeOffset.irisY.toFixed(2)})`}
                      >
                        <ellipse cx="0" cy="0" rx="11.5" ry="9" fill={c.eyeIris} />
                      </g>
                      <g
                        ref={leftPupilRef}
                        transform={`translate(${gazeOffset.leftPupilX.toFixed(2)}, ${gazeOffset.pupilY.toFixed(2)}) scale(${gazeOffset.pupilScale.toFixed(3)})`}
                      >
                        <ellipse cx="0" cy="0" rx="4" ry="6.8" fill="#09090b" />
                        <circle cx="-1.6" cy="-2.2" r="1.5" fill="#ffffff" opacity="0.9" />
                      </g>
                    </g>

                    <g transform="translate(6, -57) rotate(5)">
                      <g
                        ref={rightIrisRef}
                        transform={`translate(${gazeOffset.irisX.toFixed(2)}, ${gazeOffset.irisY.toFixed(2)})`}>
                        <ellipse cx="0" cy="0" rx="11.5" ry="9" fill={c.eyeIris} />
                      </g>
                      <g
                        ref={rightPupilRef}
                        transform={`translate(${gazeOffset.rightPupilX.toFixed(2)}, ${gazeOffset.pupilY.toFixed(2)}) scale(${gazeOffset.pupilScale.toFixed(3)})`}
                      >
                        <ellipse cx="0" cy="0" rx="4" ry="6.8" fill="#09090b" />
                        <circle cx="-1.6" cy="-2.2" r="1.5" fill="#ffffff" opacity="0.9" />
                      </g>
                    </g>
                  </>
                )}

                <g stroke={c.whisker} stroke-width="1.2" stroke-linecap="round" opacity="0.85">
                  <line x1="-38" y1="-42" x2="-56" y2="-40" />
                  <line x1="-37" y1="-37" x2="-55" y2="-32" />
                  <line x1="-36" y1="-32" x2="-52" y2="-25" />
                  <line x1="10" y1="-45" x2="28" y2="-47" />
                  <line x1="11" y1="-40" x2="29" y2="-39" />
                  <line x1="10" y1="-35" x2="27" y2="-32" />
                </g>

                {isPetting && !isSleeping ? (
                  <path
                    d="M -21 -36 Q -16 -29 -12 -35 Q -8 -29 -3 -36"
                    fill="none"
                    stroke="#f43f5e"
                    stroke-width="2.2"
                    stroke-linecap="round"
                  />
                ) : isSpecialAlert ? (
                  <ellipse cx="-14" cy="-34" rx="3.5" ry="4.5" fill="#fb7185" />
                ) : null}

                {isGrooming && tongueOut && (
                  <g transform="translate(-14, -34) rotate(-14)">
                    <ellipse cx="0" cy="0" rx="3.8" ry="6.2" fill="#f47296" />
                    <line
                      x1="0"
                      y1="-3.5"
                      x2="0"
                      y2="3.5"
                      stroke="#db537a"
                      stroke-width="1.1"
                      stroke-linecap="round"
                      opacity="0.7"
                    />
                  </g>
                )}
              </g>
            </g>

            {/* Brazo derecho */}
            <g>
              <path
                d={rightLimb.armPath}
                fill="none"
                stroke={`url(#pawGradRight-${settings.catCoat})`}
                stroke-width="18"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d={rightLimb.innerEdge}
                fill="none"
                stroke={c.shade}
                stroke-width="1.45"
                stroke-linecap="round"
                opacity="0.82"
              />
              <path
                d={rightLimb.outerEdge}
                fill="none"
                stroke={c.shade}
                stroke-width="1.15"
                stroke-linecap="round"
                opacity="0.48"
              />
              <path
                d={rightLimb.elbowCrease}
                fill="none"
                stroke={c.shade}
                stroke-width="1.2"
                stroke-linecap="round"
                opacity="0.55"
              />
              <circle
                cx={rightPawPos.x}
                cy={rightPawPos.y}
                r="9.5"
                fill={c.pawTip}
                stroke={isRightTucked || isGrooming ? c.shade : "none"}
                stroke-width={isRightTucked || isGrooming ? "1.4" : "0"}
              />
            </g>
          </g>
        </g>

        {/* 6. COLA DE TECLAS FLOTANTES EN EL AIRE */}
        {floatingKeys.map((fk, idx) => {
          const isOldest = idx < floatingKeys.length - 1;
          return (
            <g
              key={fk.id}
              transform={`translate(${fk.x + (isOldest ? 22 : 0)}, ${fk.y - (isOldest ? 10 : 0)})`}
              opacity={isOldest ? 0.55 : 1}
              class="pointer-events-none"
            >
              <g class="anim-keycap-pop">
                <rect
                  x="-15"
                  y="-14"
                  width="30"
                  height="28"
                  rx="6.5"
                  fill="#ffffff"
                  stroke="#57534e"
                  stroke-width="1.8"
                />
                <text
                  x="0"
                  y="3"
                  text-anchor="middle"
                  fill="#292524"
                  font-family="ui-sans-serif, system-ui, sans-serif"
                  font-weight="800"
                  font-size={fk.label.length > 3 ? "8" : "11.5"}
                >
                  {fk.label}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}