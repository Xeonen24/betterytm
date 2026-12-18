import React from "react";
import { motion } from "motion/react";
import { Pause, Play } from "lucide-react";

interface ExpressivePlayButtonProps {
  isPlaying: boolean;
  onToggle: () => void;
  size?: "large" | "compact";
}

const ExpressivePlayButton: React.FC<ExpressivePlayButtonProps> = (props) => {
  const { isPlaying, onToggle, size = "large" } = props;
  const isLarge = size === "large";

  return (
    <motion.button
      type="button"
      onClick={onToggle}
      aria-label={isPlaying ? "Pause" : "Play"}
      animate={{
        borderRadius: isPlaying ? (isLarge ? 20 : 14) : 999,
        width: isLarge ? (isPlaying ? 72 : 84) : isPlaying ? 48 : 54,
      }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.92 }}
      transition={{
        type: "spring",
        stiffness: 420,
        damping: 26,
      }}
      className={
        isLarge
          ? "flex h-[68px] cursor-pointer items-center justify-center bg-primary text-on-primary shadow-lg focus:outline-none"
          : "flex h-[46px] cursor-pointer items-center justify-center bg-primary text-on-primary shadow-md focus:outline-none"
      }
    >
      {isPlaying ? (
        <Pause className={isLarge ? "h-[28px] w-[28px] fill-current" : "h-[20px] w-[20px] fill-current"} />
      ) : (
        <Play className={isLarge ? "ml-[3px] h-[28px] w-[28px] fill-current" : "ml-[2px] h-[20px] w-[20px] fill-current"} />
      )}
    </motion.button>
  );
};

export default ExpressivePlayButton;
