"use client";
import { useRef, type ReactNode } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { Keyboard } from "./keyboard.js";

export interface LaptopScrollProps {
  /** Custom content inside the display. Takes precedence over src. */
  screen?: ReactNode;
  src?: string;
  imageAlt?: string;
  /** Optional controls above the keyboard. */
  controlStrip?: ReactNode;
  title?: ReactNode;
  className?: string;
}

export function LaptopScroll({
  screen,
  src,
  imageAlt = "",
  controlStrip,
  title,
  className,
}: LaptopScrollProps) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const lidAngle = useTransform(scrollYProgress, [0, 0.48, 0.86], [-113, 14, 0]);
  const deckAngle = useTransform(scrollYProgress, [0, 0.48], [64, 65]);
  const cameraAngle = useTransform(scrollYProgress, [0, 0.48, 0.86], [-22, -27, 0]);
  const zoom = useTransform(scrollYProgress, [0.52, 1], [1, 2.65]);
  const zoomOffset = useTransform(scrollYProgress, [0.52, 1], [0, 375]);
  const titleOpacity = useTransform(scrollYProgress, [0.12, 0.36], [1, 0]);
  const hardwareOpacity = useTransform(scrollYProgress, [0.8, 0.98], [1, 0]);
  const screenVisibility = useTransform(scrollYProgress, (progress) =>
    progress < 0.12 ? "hidden" : "visible",
  );
  const stripVisibility = useTransform(scrollYProgress, (progress) =>
    progress < 0.16 || progress >= 0.88 ? "hidden" : "visible",
  );

  return (
    <div ref={sectionRef} className={className ? `mm-sequence ${className}` : "mm-sequence"}>
      <div className="mm-stage">
        <motion.h2
          className="mm-title"
          style={{ opacity: titleOpacity }}
        >
          {title ?? "Laptop Scroll"}
        </motion.h2>

        <div className="mm-device-position">
          <motion.div
            className="mm-device"
            style={{ scale: zoom, y: zoomOffset, rotateY: cameraAngle }}
          >
            <motion.div
              className="mm-base"
              style={{ opacity: hardwareOpacity }}
            >
              <motion.div className="mm-chassis" style={{ rotateX: deckAngle }}>
                <div className="mm-deck">
                  <div aria-hidden="true" className="mm-hinge" />
                  {controlStrip != null && (
                    <motion.div className="mm-control-strip" style={{ visibility: stripVisibility }}>
                      {controlStrip}
                    </motion.div>
                  )}
                  <div aria-hidden="true" className="mm-controls">
                    <div className="mm-speaker" />
                    <Keyboard />
                    <div className="mm-speaker" />
                  </div>
                  <div aria-hidden="true" className="mm-trackpad" />
                </div>
              </motion.div>
            </motion.div>

            <motion.div
              className="mm-lid"
              style={{ rotateX: lidAngle }}
            >
              <div aria-hidden="true" className="mm-lid-back" />
              <div className="mm-screen" data-motion-mac-screen>
                <motion.div className="mm-screen-content" style={{ visibility: screenVisibility }}>
                  {screen ?? (src && (
                    <img
                      src={src}
                      alt={imageAlt}
                      decoding="async"
                      className="mm-screen-image"
                    />
                  ))}
                </motion.div>
                <motion.div
                  aria-hidden="true"
                  className="mm-bezel"
                  style={{ opacity: hardwareOpacity, visibility: screenVisibility }}
                />
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
