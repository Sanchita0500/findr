import { motion } from 'framer-motion'
import { Starfield } from './Starfield'

interface LandingScreenProps {
  onEnableCamera: () => void
  loading?: boolean
}

export function LandingScreen({ onEnableCamera, loading }: LandingScreenProps) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden">
      <Starfield />

      <motion.div
        className="relative z-10 flex flex-col items-center gap-10 px-6 text-center"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
      >
        <motion.h1
          className="font-display text-4xl font-light tracking-[0.2em] text-white/90 sm:text-5xl md:text-6xl"
          animate={{
            textShadow: [
              '0 0 20px rgba(0,240,255,0.3)',
              '0 0 40px rgba(168,85,247,0.4)',
              '0 0 20px rgba(0,240,255,0.3)',
            ],
          }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        >
          Raise your wand.
        </motion.h1>

        <motion.p
          className="max-w-md text-sm tracking-widest text-white/40 uppercase"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6, duration: 0.8 }}
        >
          Move your index finger to cast magic
        </motion.p>

        <motion.button
          type="button"
          onClick={onEnableCamera}
          disabled={loading}
          className="group relative cursor-pointer overflow-hidden rounded-full border border-white/20 px-10 py-4 text-sm tracking-[0.25em] text-white/80 uppercase transition-all duration-500 hover:border-cyan-400/50 hover:text-white disabled:cursor-wait disabled:opacity-60"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.98 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1, duration: 0.8 }}
        >
          <span className="relative z-10">
            {loading ? 'Awakening...' : 'Enable Camera'}
          </span>
          <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/0 via-cyan-500/10 to-purple-500/0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          <div className="absolute inset-0 rounded-full shadow-[0_0_30px_rgba(0,240,255,0.15)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        </motion.button>
      </motion.div>
    </div>
  )
}
