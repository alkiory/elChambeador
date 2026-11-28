
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "preact/hooks";
import { listen } from "@tauri-apps/api/event";
import type {
  KeyPayload,
  MousePayload,
  MousePosition,
} from "../types/input";

export type InputActivity =
  | {
    type: "key";
    code: string;
    timestamp: number;
  }
  | {
    type: "mouse";
    kind: "move" | "down" | "up";
    position: MousePosition;
    button?: string | null;
    timestamp: number;
  };

export interface GlobalInputState {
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
}

export function useGlobalInput(): GlobalInputState {
  const normMouseRef = useRef<MousePosition>({
    x: 0.5,
    y: 0.5,
  });

  const lastActivityTsRef = useRef(Date.now());
  const lastMouseTsRef = useRef(Date.now());

  const mouseListenersRef = useRef(
    new Set<(position: MousePosition) => void>()
  );

  const activityListenersRef = useRef(
    new Set<(activity: InputActivity) => void>()
  );

  const [lastKeyCode, setLastKeyCode] = useState<string | null>(null);
  const [keyTick, setKeyTick] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [activeMouseBtn, setActiveMouseBtn] = useState<string | null>(null);
  const [mouseClickTick, setMouseClickTick] = useState(0);

  const typingTimerRef = useRef<number | null>(null);

  const subscribeMouse = useCallback(
    (listener: (position: MousePosition) => void) => {
      mouseListenersRef.current.add(listener);

      return () => {
        mouseListenersRef.current.delete(listener);
      };
    },
    []
  );

  const subscribeActivity = useCallback(
    (listener: (activity: InputActivity) => void) => {
      activityListenersRef.current.add(listener);

      return () => {
        activityListenersRef.current.delete(listener);
      };
    },
    []
  );

  useEffect(() => {
    let disposed = false;
    const unlisteners: Array<() => void> = [];

    const registerListener = (promise: Promise<() => void>) => {
      promise
        .then((unlisten) => {
          if (disposed) {
            unlisten();
          } else {
            unlisteners.push(unlisten);
          }
        })
        .catch((error) => {
          console.error(
            "Error registrando listener de entrada:",
            error
          );
        });
    };

    const notifyActivity = (activity: InputActivity) => {
      activityListenersRef.current.forEach((listener) => {
        listener(activity);
      });
    };

    const triggerTyping = (code: string) => {
      const now = Date.now();

      lastActivityTsRef.current = now;

      setLastKeyCode(code);
      setKeyTick((tick) => tick + 1);
      setIsTyping(true);

      notifyActivity({
        type: "key",
        code,
        timestamp: now,
      });

      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }

      typingTimerRef.current = window.setTimeout(() => {
        typingTimerRef.current = null;
        setIsTyping(false);
      }, 280);
    };

    registerListener(
      listen<KeyPayload>("input-key", (event) => {
        if (event.payload.pressed) {
          triggerTyping(event.payload.code);
        }
      })
    );

    registerListener(
      listen<MousePayload>("input-mouse", (event) => {
        const {
          kind,
          x,
          y,
          screenW,
          screenH,
          button,
        } = event.payload;

        const now = Date.now();

        lastMouseTsRef.current = now;
        lastActivityTsRef.current = now;

        if (kind === "move") {
          // Sin recortar a [0, 1]: se conservan las coordenadas del escritorio
          // completo para que la mirada funcione con monitores secundarios.
          // Quien necesite el valor acotado lo acota al usarlo.
          const nx = x / (screenW || window.screen.width || 1920);
          const ny = y / (screenH || window.screen.height || 1080);

          const position = { x: nx, y: ny };

          normMouseRef.current = position;

          mouseListenersRef.current.forEach((listener) => {
            listener(position);
          });

          notifyActivity({
            type: "mouse",
            kind,
            position,
            timestamp: now,
          });
        } else if (kind === "down") {
          setActiveMouseBtn(button ?? null);
          setMouseClickTick((tick) => tick + 1);

          notifyActivity({
            type: "mouse",
            kind,
            position: normMouseRef.current,
            button,
            timestamp: now,
          });
        } else if (kind === "up") {
          setActiveMouseBtn(null);

          notifyActivity({
            type: "mouse",
            kind,
            position: normMouseRef.current,
            button,
            timestamp: now,
          });
        }
      })
    );

    return () => {
      disposed = true;

      unlisteners.forEach((unlisten) => unlisten());

      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }

      mouseListenersRef.current.clear();
      activityListenersRef.current.clear();
    };
  }, []);

  return {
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
  };
}
