"use client";

/**
 * AnimateBox.dev — Hinge Wipe (React)
 * https://animatebox.dev
 *
 * Thin client wrapper around createHingeWipe. Mounts a full-viewport
 * nested-hinge preloader that exits with a conic mask wipe.
 *
 * © AnimateBox.dev — free / licensed use per product terms.
 */

import { useEffect, useRef } from "react";
import { createHingeWipe } from "./hinge-wipe.js";
import "./HingeWipe.css";

/**
 * @param {{
 *   coverColor?: string,
 *   blockColor?: string,
 *   textColor?: string,
 *   label?: string,
 *   blockCount?: number,
 *   blockSize?: string,
 *   blockGap?: string,
 *   startDelay?: number,
 *   charStagger?: number,
 *   hingeDuration?: number,
 *   hingeStagger?: number,
 *   wipeDuration?: number,
 *   minDuration?: number,
 *   maxWait?: number,
 *   imageRoot?: string | HTMLElement | null,
 *   oncePerSession?: boolean,
 *   sessionKey?: string,
 *   forceMotion?: boolean,
 *   onComplete?: () => void,
 *   className?: string,
 * }} props
 */
export function HingeWipe({
  coverColor = "#0b0b0c",
  blockColor = "#f3f1ec",
  textColor = "#f3f1ec",
  label = "Loading",
  blockCount = 4,
  blockSize = "16px",
  blockGap = "2px",
  startDelay = 0.35,
  charStagger = 0.1,
  hingeDuration = 0.65,
  hingeStagger = 0.75,
  wipeDuration = 1,
  minDuration = 3400,
  maxWait = 4200,
  imageRoot = null,
  oncePerSession = false,
  sessionKey = "ab-hinge-wipe-done",
  forceMotion = false,
  onComplete,
  className = "",
} = {}) {
  const hostRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const instance = createHingeWipe(host, {
      coverColor,
      blockColor,
      textColor,
      label,
      blockCount,
      blockSize,
      blockGap,
      startDelay,
      charStagger,
      hingeDuration,
      hingeStagger,
      wipeDuration,
      minDuration,
      maxWait,
      imageRoot,
      oncePerSession,
      sessionKey,
      forceMotion,
      onComplete: () => {
        onCompleteRef.current?.();
      },
    });

    return () => {
      instance.destroy();
    };
  }, [
    coverColor,
    blockColor,
    textColor,
    label,
    blockCount,
    blockSize,
    blockGap,
    startDelay,
    charStagger,
    hingeDuration,
    hingeStagger,
    wipeDuration,
    minDuration,
    maxWait,
    imageRoot,
    oncePerSession,
    sessionKey,
    forceMotion,
  ]);

  const classes = ["ab-hinge-wipe-host", className].filter(Boolean).join(" ");

  return <div ref={hostRef} className={classes} />;
}

export default HingeWipe;
