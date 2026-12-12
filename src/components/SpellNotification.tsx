import { AnimatePresence, motion } from 'framer-motion'

interface SpellNotificationProps {
  spellName: string | null
}

export function SpellNotification({ spellName }: SpellNotificationProps) {
  return (
    <AnimatePresence>
      {spellName && (
        <motion.div
          key={spellName}
          className="pointer-events-none absolute top-1/4 left-1/2 z-20 -translate-x-1/2"
          initial={{ opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <p
            className="font-display text-2xl tracking-[0.3em] text-white/80 uppercase sm:text-3xl"
            style={{
              textShadow:
                '0 0 20px rgba(0,240,255,0.6), 0 0 40px rgba(168,85,247,0.3)',
            }}
          >
            {spellName}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
