import React from 'react';
import { motion } from 'motion/react';

interface FujiLogoProps {
  className?: string;
  size?: number;
  animate?: boolean;
}

/**
 * Fuji Japanese Academy Official Prism Emblem
 * Renders the Academy's multi-faceted geometric prism logo with subtle motion polish.
 */
export const FujiLogo: React.FC<FujiLogoProps> = ({
  className = 'w-8 h-8',
  size,
  animate = true,
}) => {
  const style = size ? { width: size, height: size } : undefined;

  if (!animate) {
    return (
      <img
        src="/fuji-logo.png"
        alt="Fuji Japanese Academy Logo"
        className={`object-contain select-none ${className}`}
        style={style}
      />
    );
  }

  return (
    <motion.div
      whileHover={{ scale: 1.07, rotate: 1.5 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={style}
    >
      <img
        src="/fuji-logo.png"
        alt="Fuji Japanese Academy Logo"
        className="w-full h-full object-contain select-none drop-shadow-xs"
      />
    </motion.div>
  );
};
