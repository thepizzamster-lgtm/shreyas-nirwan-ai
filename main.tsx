/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, 
  Plus, 
  MessageSquare, 
  Settings, 
  User, 
  Bot, 
  Sparkles, 
  Cpu,
  Menu,
  X,
  Trash2,
  Mic,
  MicOff,
  Volume2,
  VolumeX
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Markdown from 'react-markdown';
import { Message, streamChat, generateSpeech } from './services/Shreyas';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // Default closed on mobile
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [isBrainOpen, setIsBrainOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<{ data: string; mimeType: string; name: string }[]>([]);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const liveSessionRef = useRef<any>(null);

  useEffect(() => {
    // Pre-fetch location to reduce latency
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        (err) => console.warn("Initial location fetch failed", err),
        { timeout: 10000 }
      );
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const base64 = event.target?.result as string;
          const data = base64.split(',')[1];
          setSelectedFiles(prev => [...prev, { data, mimeType: file.type, name: file.name }]);
        };
        reader.readAsDataURL(file);
      });
    }
  };

  useEffect(() => {
    // Open sidebar by default on desktop
    if (window.innerWidth > 1024) {
      setIsSidebarOpen(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      setIsListening(true);
      recognitionRef.current?.start();
    }
  };

  const toggleLiveMode = async () => {
    if (isLiveMode) {
      if (liveSessionRef.current) {
        await liveSessionRef.current.close();
        liveSessionRef.current = null;
      }
      setIsLiveMode(false);
    } else {
      try {
        const { connectLive } = await import('./services/Shreyas');
        const session = await connectLive({
          onopen: () => console.log("Live session opened"),
          onmessage: (msg: any) => {
            if (msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data) {
              // Handle audio output
              const base64 = msg.serverContent.modelTurn.parts[0].inlineData.data;
              // Play PCM audio...
            }
          },
          onerror: (err: any) => console.error("Live error", err),
          onclose: () => setIsLiveMode(false)
        });
        liveSessionRef.current = session;
        setIsLiveMode(true);
      } catch (e) {
        console.error("Failed to connect to Live API", e);
      }
    }
  };

  const speak = async (text: string) => {
    if (typeof window === 'undefined') return;
    
    // Clean text of markdown and IMAGE_DATA/VIDEO_URL
    const cleanText = text.replace(/IMAGE_DATA:.*|VIDEO_URL:.*|!\[.*\]\(.*\)|\[.*\]\(.*\)|#+\s|[*_`~]/g, '').trim();
    if (!cleanText) return;

    setIsSpeaking(true);
    try {
      const base64Audio = await generateSpeech(cleanText);
      if (base64Audio) {
        if (!audioContextRef.current) {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        const context = audioContextRef.current;
        
        if (context.state === 'suspended') {
          await context.resume();
        }

        // Stop current
        if (currentSourceRef.current) {
          try { currentSourceRef.current.stop(); } catch(e) {}
        }
        
        const binaryString = window.atob(base64Audio);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        const int16Data = new Int16Array(bytes.buffer);
        const float32Data = new Float32Array(int16Data.length);
        for (let i = 0; i < int16Data.length; i++) {
          float32Data[i] = int16Data[i] / 32768.0;
        }
        
        const audioBuffer = context.createBuffer(1, float32Data.length, 24000);
        audioBuffer.getChannelData(0).set(float32Data);
        
        const source = context.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(context.destination);
        currentSourceRef.current = source;
        source.onended = () => setIsSpeaking(false);
        source.start();
      } else {
        // Fallback to browser TTS if API fails
        console.warn("Gemini TTS failed, falling back to browser speech");
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.onend = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      }
    } catch (e) {
      console.error("Speech error:", e);
      setIsSpeaking(false);
    }
  };

  const [activityLogs, setActivityLogs] = useState<string[]>([]);

  useEffect(() => {
    const logs = [
      "Initializing Neural Core...",
      "Quantum Entanglement established.",
      "Syncing with Visionary Protocols...",
      "Neural pathways optimized.",
      "Awaiting command injection..."
    ];
    setActivityLogs(logs);

    const interval = setInterval(() => {
      const newLog = `[${new Date().toLocaleTimeString()}] ${[
        "Synapse firing in Sector 7",
        "Data packet routed through Magenta Node",
        "Cyan circuit integrity at 99.9%",
        "Neural link latency: 0.003ms",
        "Heuristic analysis complete",
        "Visionary foresight active",
        "Quantum superposition stable"
      ][Math.floor(Math.random() * 7)]}`;
      setActivityLogs(prev => [newLog, ...prev].slice(0, 10));
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const NeuralBrain = () => (
    <div className="relative w-40 h-40 md:w-56 md:h-56 mx-auto">
      {/* Central Core */}
      <motion.div 
        animate={{ 
          scale: [1, 1.05, 1],
          rotate: [0, 90, 180, 270, 360],
          boxShadow: [
            "0 0 15px rgba(0, 242, 255, 0.3)",
            "0 0 30px rgba(255, 0, 255, 0.3)",
            "0 0 15px rgba(0, 242, 255, 0.3)"
          ]
        }}
        transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
        className="absolute inset-0 m-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-neon to-magenta-neon p-0.5"
      >
        <div className="w-full h-full bg-deep-space rounded-[0.9rem] flex items-center justify-center">
          <Cpu className="w-8 h-8 text-cyan-neon" />
        </div>
      </motion.div>

      {/* Neural Pathways (SVG) */}
      <svg className="absolute inset-0 w-full h-full overflow-visible" viewBox="0 0 100 100">
        <defs>
          <linearGradient id="pathGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00f2ff" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#ff00ff" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        
        {[...Array(12)].map((_, i) => {
          const angle = (i * 30) * (Math.PI / 180);
          const x2 = 50 + 42 * Math.cos(angle);
          const y2 = 50 + 42 * Math.sin(angle);
          return (
            <g key={i}>
              <motion.line
                x1="50" y1="50" x2={x2} y2={y2}
                stroke="url(#pathGradient)"
                strokeWidth="0.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 2, delay: i * 0.1, repeat: Infinity, repeatType: "reverse" }}
              />
              <motion.circle
                cx={x2} cy={y2} r="1.2"
                fill={i % 2 === 0 ? "#00f2ff" : "#ff00ff"}
                animate={{ 
                  scale: [1, 1.3, 1],
                  opacity: [0.3, 1, 0.3]
                }}
                transition={{ duration: 2, delay: i * 0.2, repeat: Infinity }}
              />
            </g>
          );
        })}
        
        {/* Outer Hexagon Rings */}
        <motion.path
          d="M50 8 L86 29 L86 71 L50 92 L14 71 L14 29 Z"
          fill="none"
          stroke="#00f2ff"
          strokeWidth="0.2"
          strokeDasharray="4 4"
          animate={{ rotate: 360 }}
          transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
        />
      </svg>
    </div>
  );

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() && selectedFiles.length === 0 || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: Date.now(),
    };

    const currentHistory = [...messages];
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    const assistantMessageId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'model',
      content: '',
      timestamp: Date.now(),
    };

    setMessages(prev => [...prev, assistantMessage]);

    try {
      let location = userLocation || undefined;
      
      // If we don't have location yet, try one quick fetch but don't wait too long
      if (!location && "geolocation" in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((res, rej) => 
            navigator.geolocation.getCurrentPosition(res, rej, { timeout: 2000 })
          );
          location = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setUserLocation(location);
        } catch (e) {
          // Ignore and proceed without location for speed
        }
      }

      let fullContent = '';
      for await (const chunk of streamChat(input, currentHistory, selectedFiles, location)) {
        fullContent += chunk;
        setMessages(prev => 
          prev.map(msg => 
            msg.id === assistantMessageId 
              ? { ...msg, content: fullContent } 
              : msg
          )
        );
      }
      setSelectedFiles([]);
      if (autoSpeak) {
        speak(fullContent);
      }
    } catch (error) {
      console.error("Chat error:", error);
      setMessages(prev => 
        prev.map(msg => 
          msg.id === assistantMessageId 
            ? { ...msg, content: "Neural link interrupted. Re-establishing connection..." } 
            : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
  };

  return (
    <div className="flex h-screen w-full bg-deep-space text-zinc-100 font-sans overflow-hidden hex-grid circuit-bg">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] bg-cyan-neon/10 blur-[150px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[60%] bg-magenta-neon/10 blur-[150px] rounded-full animate-pulse delay-1000" />
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-30 mix-blend-overlay" />
      </div>

      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ 
          width: isSidebarOpen ? 300 : 0, 
          opacity: isSidebarOpen ? 1 : 0,
          x: isSidebarOpen ? 0 : -300
        }}
        className={cn(
          "fixed lg:relative z-50 flex flex-col h-full glass-panel border-r border-cyan-500/20 overflow-hidden bg-deep-space/90 lg:bg-transparent",
          !isSidebarOpen && "border-none"
        )}
      >
        <div className="p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-cyan-neon flex items-center justify-center cyan-glow">
                <Cpu className="w-6 h-6 text-black" />
              </div>
              <div className="flex flex-col">
                <span className="font-orbitron font-black text-lg tracking-tighter text-cyan-neon">SN AI</span>
                <span className="text-[8px] uppercase tracking-[0.3em] text-magenta-neon font-bold">Visionary Intelligence</span>
              </div>
            </div>
            <button 
              onClick={() => setIsSidebarOpen(false)}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors"
            >
              <X className="w-4 h-4 text-zinc-400" />
            </button>
          </div>
        </div>

        <div className="flex-1 px-4 overflow-y-auto space-y-2 py-2">
          <button 
            onClick={clearChat}
            className="w-full flex items-center gap-3 px-4 py-4 rounded-xl bg-cyan-neon/5 border border-cyan-neon/20 text-cyan-neon hover:bg-cyan-neon/10 transition-all group"
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
            <span className="text-xs font-orbitron font-bold uppercase tracking-widest">New Neural Link</span>
          </button>

          <div className="pt-8 pb-2 px-2">
            <span className="text-[10px] uppercase tracking-[0.3em] text-zinc-500 font-bold">Sync History</span>
          </div>
          
          {messages.length > 0 && (
            <div className="px-4 py-4 rounded-xl hover:bg-white/5 cursor-pointer transition-colors flex items-center gap-3 group border border-transparent hover:border-cyan-500/10">
              <MessageSquare className="w-4 h-4 text-cyan-neon/50" />
              <span className="text-xs text-zinc-300 truncate flex-1 font-medium">Active Session Alpha</span>
              <Trash2 
                onClick={(e) => { e.stopPropagation(); clearChat(); }}
                className="w-4 h-4 text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-magenta-neon transition-all" 
              />
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/5 space-y-4">
          <button 
            onClick={() => setIsBrainOpen(true)}
            className="w-full flex items-center justify-center gap-3 px-4 py-4 rounded-xl bg-magenta-neon/10 border border-magenta-neon/30 text-magenta-neon hover:bg-magenta-neon/20 transition-all group shadow-[0_0_15px_rgba(255,0,255,0.2)]"
          >
            <Cpu className="w-4 h-4 group-hover:scale-110 transition-transform" />
            <span className="text-[10px] font-orbitron font-bold uppercase tracking-widest">Look at SN AI Brain</span>
          </button>

          <div className="glass-panel p-4 border border-cyan-500/10 bg-cyan-neon/5">
            <button 
              onClick={() => setShowActivity(!showActivity)}
              className="flex items-center justify-between w-full mb-2"
            >
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-cyan-neon animate-pulse" />
                <span className="text-[9px] font-black uppercase tracking-widest text-cyan-neon">Neural Activity</span>
              </div>
              <motion.div animate={{ rotate: showActivity ? 180 : 0 }}>
                <Plus className="w-3 h-3 text-cyan-neon/50" />
              </motion.div>
            </button>
            <AnimatePresence>
              {showActivity && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="space-y-1 h-32 overflow-hidden font-mono text-[8px] text-zinc-500"
                >
                  {activityLogs.map((log, i) => (
                    <motion.p 
                      key={i}
                      initial={{ opacity: 0, x: -5 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="truncate"
                    >
                      {log}
                    </motion.p>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/5 text-zinc-400 transition-colors">
            <Settings className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-wider">Core Protocols</span>
          </button>
          <div className="flex items-center gap-3 px-4 py-4 rounded-xl bg-white/5 border border-white/10 group hover:border-cyan-500/30 transition-colors">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-900 to-magenta-900 border border-white/20 flex items-center justify-center overflow-hidden">
              <User className="w-5 h-5 text-cyan-neon" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-orbitron font-bold truncate text-white">Shreyas Nirwan</p>
              <p className="text-[9px] text-magenta-neon uppercase tracking-widest font-black">Prime Architect</p>
            </div>
          </div>
        </div>
      </motion.aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative z-10 overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between p-6 glass-panel border-b border-white/5">
          <div className="flex items-center gap-6">
            {!isSidebarOpen && (
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="p-3 glass-panel hover:bg-white/10 transition-colors border-cyan-500/20"
              >
                <Menu className="w-5 h-5 text-cyan-neon" />
              </button>
            )}
            <div className="flex flex-col">
              <h1 className="text-2xl font-orbitron font-black tracking-tighter flex items-center gap-3 text-white">
                SHREYAS NIRWAN AI <Sparkles className="w-5 h-5 text-magenta-neon animate-pulse" />
              </h1>
              <div className="flex items-center gap-2">
                <span className="text-[9px] text-cyan-neon uppercase tracking-[0.4em] font-black">Visionary Intelligence</span>
                <div className="w-1 h-1 rounded-full bg-zinc-700" />
                <span className="text-[9px] text-zinc-500 uppercase tracking-[0.2em] font-bold">Neural Core v4.0</span>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="px-4 py-2 rounded-full bg-cyan-neon/5 border border-cyan-neon/20 flex items-center gap-3">
              <div className="relative">
                <div className="w-2 h-2 rounded-full bg-cyan-neon animate-ping absolute inset-0" />
                <div className="w-2 h-2 rounded-full bg-cyan-neon relative" />
              </div>
              <span className="text-[10px] font-black text-cyan-neon uppercase tracking-[0.2em]">Neural Link Active</span>
            </div>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-6 py-8 space-y-10 custom-scrollbar relative">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 max-w-3xl mx-auto py-24">
              <div className="space-y-6">
                <motion.h2 
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.1 }}
                  className="text-4xl md:text-6xl font-orbitron font-black tracking-tighter text-white leading-tight"
                >
                  TRANSCEND THE <br/>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-neon to-magenta-neon">ORDINARY</span>
                </motion.h2>
                <motion.p 
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.2 }}
                  className="text-zinc-400 text-lg md:text-xl font-medium tracking-tight max-w-lg mx-auto"
                >
                  I am the Visionary Intelligence. How shall we architect the future today?
                </motion.p>
              </div>
              
              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full mt-8"
              >
                {[
                  "Architect a Dyson Sphere",
                  "Simulate a Type II Civilization",
                  "Synthesize neural protocols",
                  "Analyze quantum data streams"
                ].map((suggestion, i) => (
                  <button 
                    key={i}
                    onClick={() => setInput(suggestion)}
                    className="p-4 glass-panel hover:bg-white/10 text-left text-xs font-bold uppercase tracking-widest text-zinc-400 hover:text-cyan-neon transition-all border border-white/5 hover:border-cyan-neon/30 group"
                  >
                    <span className="flex items-center justify-between">
                      {suggestion}
                      <Plus className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </span>
                  </button>
                ))}
              </motion.div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, x: msg.role === 'user' ? 20 : -20 }}
                animate={{ opacity: 1, x: 0 }}
                className={cn(
                  "flex gap-8 max-w-5xl mx-auto w-full",
                  msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                )}
              >
                <div className={cn(
                  "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-all duration-500",
                  msg.role === 'user' 
                    ? "bg-zinc-900 border-white/10" 
                    : "bg-gradient-to-br from-cyan-neon to-magenta-neon border-white/20 cyan-glow"
                )}>
                  {msg.role === 'user' ? <User className="w-6 h-6 text-zinc-400" /> : <Bot className="w-6 h-6 text-black" />}
                </div>
                
                <div className={cn(
                  "flex-1 space-y-3",
                  msg.role === 'user' ? "text-right" : "text-left"
                )}>
                  <div className={cn(
                    "flex items-center gap-3 text-[10px] font-black uppercase tracking-[0.3em]",
                    msg.role === 'user' ? "flex-row-reverse text-zinc-500" : "flex-row text-cyan-neon"
                  )}>
                    {msg.role === 'user' ? "Prime Architect" : "Visionary Intelligence"}
                    <div className="w-1 h-1 rounded-full bg-zinc-800" />
                    <span className="text-zinc-600 font-medium">Cycle {idx + 1}</span>
                  </div>
                  <div className={cn(
                    "glass-panel p-8 border border-white/5 relative overflow-hidden group",
                    msg.role === 'user' ? "bg-white/10" : "bg-white/5"
                  )}>
                    {msg.role === 'model' && (
                      <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-cyan-neon to-magenta-neon" />
                    )}
                    <div className="markdown-body relative z-10 text-lg">
                      {msg.content.startsWith('IMAGE_DATA:') ? (
                        <div className="space-y-4">
                          <img 
                            src={msg.content.replace('IMAGE_DATA:', '')} 
                            alt="Generated" 
                            className="w-full rounded-xl border border-white/10 shadow-2xl"
                            referrerPolicy="no-referrer"
                          />
                          <p className="text-xs text-zinc-500 italic">Neural synthesis complete. Image generated.</p>
                        </div>
                      ) : msg.content.startsWith('VIDEO_URL:') ? (
                        <div className="space-y-4">
                          <video 
                            src={msg.content.replace('VIDEO_URL:', '')} 
                            controls 
                            className="w-full rounded-xl border border-white/10 shadow-2xl"
                          />
                          <p className="text-xs text-zinc-500 italic">Veo Engine synthesis complete. Video generated.</p>
                        </div>
                      ) : (
                        <Markdown>{msg.content}</Markdown>
                      )}
                      {msg.role === 'model' && msg.content && !msg.content.startsWith('IMAGE_DATA:') && !msg.content.startsWith('VIDEO_URL:') && (
                        <div className="mt-4 flex justify-end">
                          <button 
                            onClick={() => speak(msg.content)}
                            className="p-2 hover:bg-white/10 rounded-lg transition-colors text-cyan-neon/50 hover:text-cyan-neon"
                            title="Speak response"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      {msg.role === 'model' && msg.content === '' && (
                        <div className="flex gap-2 items-center py-4">
                          <div className="w-2 h-2 bg-cyan-neon rounded-full animate-ping" />
                          <span className="text-[10px] font-black uppercase tracking-widest text-cyan-neon/50">Processing Neural Stream...</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-6 max-w-5xl mx-auto w-full">
          {selectedFiles.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {selectedFiles.map((file, i) => (
                <div key={i} className="relative inline-block">
                  {file.mimeType.startsWith('image/') ? (
                    <img 
                      src={`data:${file.mimeType};base64,${file.data}`} 
                      className="h-20 w-20 object-cover rounded-lg border border-cyan-neon/30" 
                      alt="Selected"
                    />
                  ) : (
                    <div className="h-20 w-20 flex items-center justify-center bg-white/5 rounded-lg border border-white/10 text-[10px] text-zinc-500 text-center p-1">
                      {file.name}
                    </div>
                  )}
                  <button 
                    onClick={() => setSelectedFiles(prev => prev.filter((_, idx) => idx !== i))}
                    className="absolute -top-2 -right-2 bg-magenta-neon text-black rounded-full p-1 hover:scale-110 transition-transform"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="relative glass-panel p-3 flex items-center gap-4 border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] group hover:border-cyan-neon/30 transition-all duration-500">
            <div className="absolute inset-0 bg-gradient-to-r from-cyan-neon/5 to-magenta-neon/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-3xl pointer-events-none" />
            
            <div className="p-3 rounded-xl bg-white/5 text-cyan-neon flex gap-2">
              <button 
                onClick={toggleLiveMode}
                className={cn(
                  "p-2 rounded-lg transition-colors",
                  isLiveMode ? "bg-cyan-neon/20 text-cyan-neon animate-pulse" : "hover:bg-white/10 text-zinc-500"
                )}
                title={isLiveMode ? "Exit Live Mode" : "Enter Live Mode"}
              >
                <Sparkles className="w-5 h-5" />
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileUpload} 
                className="hidden" 
                multiple
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-lg hover:bg-white/10 text-zinc-500 transition-colors"
                title="Upload Files"
              >
                <Plus className="w-5 h-5" />
              </button>
              <button 
                onClick={() => setAutoSpeak(!autoSpeak)}
                className={cn(
                  "p-2 rounded-lg transition-colors",
                  autoSpeak ? "bg-magenta-neon/20 text-magenta-neon" : "hover:bg-white/10 text-zinc-500"
                )}
                title={autoSpeak ? "Auto-speak ON" : "Auto-speak OFF"}
              >
                {autoSpeak ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>
              <button 
                onClick={toggleListening}
                className={cn(
                  "p-2 rounded-lg transition-colors",
                  isListening ? "bg-cyan-neon/20 text-cyan-neon animate-pulse" : "hover:bg-white/10 text-zinc-500"
                )}
                title={isListening ? "Listening..." : "Voice Input"}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
            </div>
            
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Inject visionary command into neural stream..."
              className="flex-1 bg-transparent border-none outline-none px-2 py-4 text-zinc-100 placeholder:text-zinc-600 font-medium text-lg"
            />
            
            <button
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              className={cn(
                "p-4 rounded-2xl transition-all flex items-center justify-center min-w-[64px]",
                input.trim() && !isLoading 
                  ? "bg-gradient-to-br from-cyan-neon to-magenta-neon text-black cyan-glow hover:scale-105 active:scale-95" 
                  : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
              )}
            >
              <Send className="w-6 h-6" />
            </button>
          </div>
          <div className="flex justify-between items-center mt-6 px-2">
            <p className="text-[9px] text-zinc-600 uppercase tracking-[0.3em] font-black">
              Visionary Intelligence Protocol Active
            </p>
            <div className="flex gap-4">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-cyan-neon" />
                <span className="text-[8px] text-zinc-500 uppercase tracking-widest font-bold">Quantum Sync</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-magenta-neon" />
                <span className="text-[8px] text-zinc-500 uppercase tracking-widest font-bold">Neural Link</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Right Sidebar - Neural Brain */}
      <AnimatePresence>
        {isBrainOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBrainOpen(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md z-[60]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 h-full w-full md:w-[450px] z-[70] glass-panel border-l border-magenta-500/30 bg-deep-space/95 p-8 flex flex-col items-center justify-center gap-12"
            >
              <button 
                onClick={() => setIsBrainOpen(false)}
                className="absolute top-6 right-6 p-3 hover:bg-white/10 rounded-full transition-colors text-zinc-400"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="text-center space-y-4">
                <h3 className="font-orbitron font-black text-2xl text-magenta-neon tracking-widest uppercase">Neural Core</h3>
                <p className="text-zinc-500 text-[10px] uppercase tracking-[0.4em] font-bold">Synchronizing Visionary Synapses</p>
              </div>

              <div className="relative">
                <NeuralBrain />
                <motion.div 
                  animate={{ 
                    scale: [1, 1.2, 1],
                    opacity: [0.5, 1, 0.5]
                  }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className="absolute inset-0 bg-magenta-neon/5 blur-[100px] rounded-full -z-10"
                />
              </div>

              <div className="w-full space-y-6">
                <div className="glass-panel p-6 border border-magenta-500/20 bg-magenta-neon/5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-magenta-neon uppercase tracking-widest">Core Integrity</span>
                    <span className="text-[10px] font-mono text-magenta-neon">99.98%</span>
                  </div>
                  <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: "99.98%" }}
                      className="h-full bg-magenta-neon"
                    />
                  </div>
                  <p className="text-[9px] text-zinc-500 leading-relaxed italic">
                    The Neural Core is operating at peak efficiency. Visionary protocols are active and stable across all sectors.
                  </p>
                </div>
                
                <button 
                  onClick={() => setIsBrainOpen(false)}
                  className="w-full py-4 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-bold uppercase tracking-widest transition-all"
                >
                  Close Neural View
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
