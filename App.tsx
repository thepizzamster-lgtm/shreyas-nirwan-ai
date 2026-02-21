@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@300;400;500;600;700&family=Orbitron:wght@400;500;600;700;800;900&display=swap');
@import "tailwindcss";

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-display: "Space Grotesk", sans-serif;
  --font-orbitron: "Orbitron", sans-serif;
  --color-cyan-neon: #00f2ff;
  --color-magenta-neon: #ff00ff;
  --color-deep-space: #050508;
}

@layer base {
  body {
    @apply bg-deep-space text-zinc-100 antialiased selection:bg-cyan-500/30;
    overflow-x: hidden;
  }

  /* Custom Scrollbar */
  ::-webkit-scrollbar {
    width: 6px;
  }
  ::-webkit-scrollbar-track {
    background: transparent;
  }
  ::-webkit-scrollbar-thumb {
    @apply bg-zinc-800 rounded-full hover:bg-zinc-700 transition-colors;
  }
}

@layer components {
  .glass-panel {
    @apply bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl;
  }

  .cyan-glow {
    box-shadow: 0 0 20px rgba(0, 242, 255, 0.3);
  }

  .magenta-glow {
    box-shadow: 0 0 20px rgba(255, 0, 255, 0.3);
  }

  .circuit-bg {
    background-image: 
      radial-gradient(circle at 2px 2px, rgba(0, 242, 255, 0.05) 1px, transparent 0);
    background-size: 40px 40px;
  }

  .hex-grid {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='49' viewBox='0 0 28 49'%3E%3Cpath fill='%2300f2ff' fill-opacity='0.03' d='M13.99 9.25l13 7.5v15l-13 7.5L1 31.75v-15l12.99-7.5zM3 17.9l11-6.35 11 6.35v12.7l-11 6.35-11-6.35V17.9z'/%3E%3C/svg%3E");
  }

  .shimmer {
    background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0) 0%,
      rgba(255, 255, 255, 0.05) 50%,
      rgba(255, 255, 255, 0) 100%
    );
    background-size: 200% 100%;
    animation: shimmer 2s infinite;
  }

  @keyframes shimmer {
    0% { background-position: -200% 0; }
    100% { background-position: 200% 0; }
  }

  .markdown-body {
    @apply text-zinc-300 leading-relaxed space-y-4;
  }
  .markdown-body p { @apply mb-4; }
  .markdown-body h1 { @apply text-2xl font-bold text-white mb-4; }
  .markdown-body h2 { @apply text-xl font-semibold text-white mb-3; }
  .markdown-body code { @apply bg-zinc-800 px-1.5 py-0.5 rounded text-cyan-400 font-mono text-sm; }
  .markdown-body pre { @apply bg-zinc-900 p-4 rounded-xl border border-white/5 overflow-x-auto my-4; }
  .markdown-body pre code { @apply bg-transparent p-0 text-zinc-300; }
  .markdown-body ul { @apply list-disc pl-5 space-y-2; }
  .markdown-body ol { @apply list-decimal pl-5 space-y-2; }
  .markdown-body blockquote { @apply border-l-4 border-cyan-500/50 pl-4 italic text-zinc-400; }
}
