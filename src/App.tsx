/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Settings, Upload, RotateCcw, X, Layers, Sparkles, Film, Volume2 } from 'lucide-react';
import { loadAssetsFromDB, saveAssetsToDB, clearAssetsDB, StoredAssets } from './utils/db';
import { sliceAnimationStrip, sliceSukunaStrip, SlicedFrame } from './utils/spriteDetector';

interface ParallaxLayer {
  name: string;
  dataUrl: string;
}

interface IntroParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  size: number;
  color?: string;
}

const DEFAULT_PARALLAX = [
  { name: '1.png', path: '/public/assets/aistudio/1_68bc8a87.png' },
  { name: '2.png', path: '/public/assets/aistudio/2_6891fc42.png' },
  { name: '3.png', path: '/public/assets/aistudio/3_26c1c062.png' },
  { name: '4.png', path: '/public/assets/aistudio/4_7fdc4168.png' },
  { name: '5.png', path: '/public/assets/aistudio/5_06985198.png' },
];

const DEFAULT_STRIPS = {
  intro: '/public/assets/aistudio/gojo_intro_5a069469.png',
  stand: '/public/assets/aistudio/gojo_stand_a9f43880.png',
  walk: '/public/assets/aistudio/gojo_walk_8d96b5aa.png',
  jump: '/public/assets/aistudio/gojo_jump_3f7e7526.png',
  dash: '/public/assets/aistudio/gojo_dashing_767a3229.png',
  guard: '/public/assets/aistudio/gojo_guard_5c7c7c3d.png',
  combo1: '/public/assets/aistudio/gojo_normal_combos_left_hand_punch_frames_ef254a2a.png',
  combo2: '/public/assets/aistudio/gojo_normal_combos_right_hand_punch_frames_fca82303.png',
  combo3: '/public/assets/aistudio/gojo_normal_combos_kicking_frames_7cb6316d.png',
};

const DEFAULT_VOICES = {
  dash5th: '/public/assets/aistudio/can_yor_eyes_keep_up_e40d1612.wav',
  infinityFirst: '/public/assets/aistudio/infinity_exists_everywhere_5c7b2dc8.wav',
  kick3rd: '/public/assets/aistudio/say_uncle_d1590a0e.wav',
};

const DEFAULT_SUKUNA = '/public/assets/aistudio/sukuna_idle_d535aa05.png';
const DEFAULT_SUKUNA_INTRO = '/public/assets/aistudio/sukuna_intro_d0d7a4d9.png';

const INTRO_FRAME_DURATIONS = [0.45, 0.35, 0.35, 0.65, 0.55]; // Total ~2.35s
const SUKUNA_INTRO_DURATIONS = [0.40, 0.30, 0.30, 0.55, 0.25, 0.12, 0.12, 0.12, 0.12, 0.12]; // Total ~2.35s

const playVoiceSafe = (audioUrl: string | null) => {
  if (!audioUrl) return;
  try {
    const audio = new Audio(audioUrl);
    audio.volume = 0.85;
    audio.play().catch(() => {});
  } catch (err) {}
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'parallax' | 'strips' | 'voices' | 'sukuna'>('parallax');

  // Assets State
  const [parallaxLayers, setParallaxLayers] = useState<ParallaxLayer[]>([]);
  const [strips, setStrips] = useState<{
    intro: string | null;
    stand: string | null;
    walk: string | null;
    jump: string | null;
    dash: string | null;
    guard: string | null;
    combo1: string | null;
    combo2: string | null;
    combo3: string | null;
  }>({
    intro: null,
    stand: null,
    walk: null,
    jump: null,
    dash: null,
    guard: null,
    combo1: null,
    combo2: null,
    combo3: null,
  });

  const [sukunaStrip, setSukunaStrip] = useState<string | null>(null);
  const [sukunaFrames, setSukunaFrames] = useState<SlicedFrame[]>([]);
  const [sukunaIntroStrip, setSukunaIntroStrip] = useState<string | null>(null);
  const [sukunaIntroFrames, setSukunaIntroFrames] = useState<SlicedFrame[]>([]);
  const [sukunaVoice, setSukunaVoice] = useState<string | null>(null);

  const [voices, setVoices] = useState<{
    dash5th: string | null;
    infinityFirst: string | null;
    kick3rd: string | null;
  }>({
    dash5th: null,
    infinityFirst: null,
    kick3rd: null,
  });

  const [slicedFrames, setSlicedFrames] = useState<{
    intro: SlicedFrame[];
    stand: SlicedFrame[];
    walk: SlicedFrame[];
    jump: SlicedFrame[];
    dash: SlicedFrame[];
    guard: SlicedFrame[];
    combo1: SlicedFrame[];
    combo2: SlicedFrame[];
    combo3: SlicedFrame[];
  }>({
    intro: [],
    stand: [],
    walk: [],
    jump: [],
    dash: [],
    guard: [],
    combo1: [],
    combo2: [],
    combo3: [],
  });

  const [loadingStatus, setLoadingStatus] = useState<string>('Initializing Shinjuku 1v3...');

  // Game State Ref (Spawn Gojo at x = 560, Sukuna at x = 840)
  const gameStateRef = useRef({
    x: 560,
    y: 0,
    vx: 0,
    vy: 0,
    isGrounded: true,
    facing: 'right' as 'left' | 'right',
    animTimer: 0,
    animFrame: 0,
    cameraX: 0,
    arenaWidth: 1800,
    state: 'intro' as 'intro' | 'idle' | 'walk' | 'jump' | 'dash' | 'guard' | 'combo1' | 'combo2' | 'combo3',
    introPlayed: false,
    introElapsed: 0,
    introParticlesSpawned: false,
    introParticles: [] as IntroParticle[],
    dashTimer: 0,
    dashCooldown: 0,
    comboTimer: 0,
    zoom: 1.12, // Gentle zoom 1.12x during intro
    consecutiveDashes: 0,
    lastDashTime: 0,
    consecutiveKicks: 0,
    lastKickTime: 0,
    comboHitStep: 0,
    lastComboHitTime: 0,
    hasUsedInfinityFirstTime: false,
    // Sukuna state
    sukunaX: 840,
    sukunaState: 'intro' as 'intro' | 'idle',
    sukunaIntroPlayed: false,
    sukunaIntroElapsed: 0,
    sukunaAnimFrame: 0,
    sukunaAnimTimer: 0,
    sukunaIntroParticlesSpawned: false,
    sukunaIntroParticles: [] as IntroParticle[],
  });

  const keysRef = useRef<{ [key: string]: boolean }>({});

  const cachedParallaxImgs = useRef<HTMLImageElement[]>([]);
  const cachedFrameObjects = useRef<{ [key: string]: HTMLImageElement }>({});
  const cachedSukunaFrames = useRef<HTMLImageElement[]>([]);
  const cachedSukunaIntroFrames = useRef<HTMLImageElement[]>([]);

  const triggerIntro = () => {
    const state = gameStateRef.current;
    state.x = 560;
    state.sukunaX = 840;
    state.introPlayed = false;
    state.state = 'intro';
    state.animFrame = 0;
    state.introElapsed = 0;
    state.introParticlesSpawned = false;
    state.introParticles = [];

    state.sukunaIntroPlayed = false;
    state.sukunaState = 'intro';
    state.sukunaAnimFrame = 0;
    state.sukunaIntroElapsed = 0;
    state.sukunaIntroParticlesSpawned = false;
    state.sukunaIntroParticles = [];

    playVoiceSafe(sukunaVoice);
  };

  // Load assets from IndexedDB or defaults
  const loadAssets = useCallback(async () => {
    try {
      setLoadingStatus('Loading assets...');
      const saved = await loadAssetsFromDB();
      if (saved && saved.parallaxLayers.length > 0 && saved.slicedFrames.stand.length > 0) {
        setParallaxLayers(saved.parallaxLayers);
        setStrips(saved.strips);
        setSlicedFrames(saved.slicedFrames);
        setVoices(saved.voices || { dash5th: null, infinityFirst: null, kick3rd: null });
        setSukunaStrip(saved.sukunaStrip || null);
        setSukunaFrames(saved.sukunaFrames || []);
        setSukunaIntroStrip(saved.sukunaIntroStrip || null);
        setSukunaIntroFrames(saved.sukunaIntroFrames || []);
        setSukunaVoice(saved.sukunaVoice || null);

        let loadedVoices = saved.voices || { dash5th: null, infinityFirst: null, kick3rd: null };
        if (!loadedVoices.dash5th || loadedVoices.dash5th.includes('can_your_eyes_keep_up')) {
          try {
            const resp = await fetch(DEFAULT_VOICES.dash5th);
            const blob = await resp.blob();
            loadedVoices.dash5th = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.readAsDataURL(blob);
            });
          } catch (e) {}
        }
        setVoices(loadedVoices);
      } else {
        const loadedLayers: ParallaxLayer[] = [];
        for (const item of DEFAULT_PARALLAX) {
          try {
            const resp = await fetch(item.path);
            const blob = await resp.blob();
            const dataUrl = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.readAsDataURL(blob);
            });
            loadedLayers.push({ name: item.name, dataUrl });
          } catch (e) {
            console.error('Failed to load default parallax:', item.name, e);
          }
        }
        setParallaxLayers(loadedLayers);

        const loadedStrips: any = {};
        const loadedFrames: any = {};

        for (const [key, path] of Object.entries(DEFAULT_STRIPS)) {
          try {
            const resp = await fetch(path);
            const blob = await resp.blob();
            const dataUrl = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.readAsDataURL(blob);
            });
            loadedStrips[key] = dataUrl;
            const frames = await sliceAnimationStrip(dataUrl);
            loadedFrames[key] = frames;
          } catch (e) {
            console.error('Failed to load default strip:', key, e);
            loadedStrips[key] = null;
            loadedFrames[key] = [];
          }
        }

        let sukunaStripUrl = null;
        let sukunaFramesList: SlicedFrame[] = [];
        try {
          const resp = await fetch(DEFAULT_SUKUNA);
          const blob = await resp.blob();
          sukunaStripUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
          sukunaFramesList = await sliceSukunaStrip(sukunaStripUrl);
        } catch (e) {
          console.error('Failed to load default Sukuna idle', e);
        }

        let sukunaIntroStripUrl = null;
        let sukunaIntroFramesList: SlicedFrame[] = [];
        try {
          const resp = await fetch(DEFAULT_SUKUNA_INTRO);
          const blob = await resp.blob();
          sukunaIntroStripUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
          sukunaIntroFramesList = await sliceSukunaStrip(sukunaIntroStripUrl);
        } catch (e) {
          console.error('Failed to load default Sukuna intro', e);
        }

        const loadedVoices: any = {};
        for (const [vKey, vPath] of Object.entries(DEFAULT_VOICES)) {
          try {
            const resp = await fetch(vPath);
            const blob = await resp.blob();
            const dataUrl = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result as string);
              reader.readAsDataURL(blob);
            });
            loadedVoices[vKey] = dataUrl;
          } catch (e) {
            loadedVoices[vKey] = null;
          }
        }

        setStrips(loadedStrips);
        setSlicedFrames(loadedFrames);
        setVoices(loadedVoices);
        setSukunaStrip(sukunaStripUrl);
        setSukunaFrames(sukunaFramesList);
        setSukunaIntroStrip(sukunaIntroStripUrl);
        setSukunaIntroFrames(sukunaIntroFramesList);

        await saveAssetsToDB({
          parallaxLayers: loadedLayers,
          strips: loadedStrips,
          slicedFrames: loadedFrames,
          sukunaStrip: sukunaStripUrl,
          sukunaFrames: sukunaFramesList,
          sukunaIntroStrip: sukunaIntroStripUrl,
          sukunaIntroFrames: sukunaIntroFramesList,
          sukunaVoice: null,
          voices: loadedVoices,
        });
      }
      setLoadingStatus('');
      triggerIntro();
    } catch (err) {
      console.error('Error loading assets:', err);
      setLoadingStatus('Error loading assets. Click Reset Assets.');
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    cachedParallaxImgs.current = parallaxLayers.map((l) => {
      const img = new Image();
      img.src = l.dataUrl;
      return img;
    });

    const frameMap: { [key: string]: HTMLImageElement } = {};
    for (const [stripName, frames] of Object.entries(slicedFrames)) {
      frames.forEach((f) => {
        const img = new Image();
        img.src = f.dataUrl;
        frameMap[`${stripName}_${f.id}`] = img;
      });
    }
    cachedFrameObjects.current = frameMap;

    cachedSukunaFrames.current = sukunaFrames.map((f) => {
      const img = new Image();
      img.src = f.dataUrl;
      return img;
    });

    cachedSukunaIntroFrames.current = sukunaIntroFrames.map((f) => {
      const img = new Image();
      img.src = f.dataUrl;
      return img;
    });
  }, [parallaxLayers, slicedFrames, sukunaFrames, sukunaIntroFrames]);

  const handleParallaxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const filesArray = Array.from(e.target.files);
    filesArray.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    const newLayers: ParallaxLayer[] = [];
    for (const file of filesArray) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
      newLayers.push({ name: file.name, dataUrl });
    }

    setParallaxLayers(newLayers);
    await saveAssetsToDB({
      parallaxLayers: newLayers,
      strips,
      slicedFrames,
      sukunaStrip,
      sukunaFrames,
      sukunaIntroStrip,
      sukunaIntroFrames,
      sukunaVoice,
      voices,
    });
  };

  const handleStripUpload = async (stripKey: keyof typeof strips, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });

    setLoadingStatus(`Slicing ${stripKey} animation strip...`);

    try {
      const frames = await sliceAnimationStrip(dataUrl);
      const updatedStrips = { ...strips, [stripKey]: dataUrl };
      const updatedFrames = { ...slicedFrames, [stripKey]: frames };

      setStrips(updatedStrips);
      setSlicedFrames(updatedFrames);

      await saveAssetsToDB({
        parallaxLayers,
        strips: updatedStrips,
        slicedFrames: updatedFrames,
        sukunaStrip,
        sukunaFrames,
        sukunaIntroStrip,
        sukunaIntroFrames,
        sukunaVoice,
        voices,
      });

      setLoadingStatus('');
    } catch (err) {
      console.error('Error slicing strip:', err);
      setLoadingStatus('Failed to slice strip.');
    }
  };

  const handleSukunaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });

    setLoadingStatus('Slicing Sukuna idle strip...');
    try {
      const frames = await sliceSukunaStrip(dataUrl);
      setSukunaStrip(dataUrl);
      setSukunaFrames(frames);

      await saveAssetsToDB({
        parallaxLayers,
        strips,
        slicedFrames,
        sukunaStrip: dataUrl,
        sukunaFrames: frames,
        sukunaIntroStrip,
        sukunaIntroFrames,
        sukunaVoice,
        voices,
      });
      setLoadingStatus('');
    } catch (err) {
      console.error('Error slicing Sukuna strip:', err);
      setLoadingStatus('Failed to slice Sukuna strip.');
    }
  };

  const handleSukunaIntroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });

    setLoadingStatus('Slicing Sukuna intro strip...');
    try {
      const frames = await sliceSukunaStrip(dataUrl);
      setSukunaIntroStrip(dataUrl);
      setSukunaIntroFrames(frames);

      await saveAssetsToDB({
        parallaxLayers,
        strips,
        slicedFrames,
        sukunaStrip,
        sukunaFrames,
        sukunaIntroStrip: dataUrl,
        sukunaIntroFrames: frames,
        sukunaVoice,
        voices,
      });
      setLoadingStatus('');
    } catch (err) {
      console.error('Error slicing Sukuna intro strip:', err);
      setLoadingStatus('Failed to slice Sukuna intro strip.');
    }
  };

  const handleSukunaVoiceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });

    setSukunaVoice(dataUrl);
    await saveAssetsToDB({
      parallaxLayers,
      strips,
      slicedFrames,
      sukunaStrip,
      sukunaFrames,
      sukunaIntroStrip,
      sukunaIntroFrames,
      sukunaVoice: dataUrl,
      voices,
    });
  };

  const handleVoiceUpload = async (voiceKey: keyof typeof voices, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });

    const updatedVoices = { ...voices, [voiceKey]: dataUrl };
    setVoices(updatedVoices);

    await saveAssetsToDB({
      parallaxLayers,
      strips,
      slicedFrames,
      sukunaStrip,
      sukunaFrames,
      sukunaIntroStrip,
      sukunaIntroFrames,
      sukunaVoice,
      voices: updatedVoices,
    });
  };

  const handleResetAssets = async () => {
    await clearAssetsDB();
    window.location.reload();
  };

  const triggerDash = () => {
    const state = gameStateRef.current;
    if (state.dashCooldown > 0 || !state.introPlayed) return;

    state.dashTimer = 0.22;
    state.dashCooldown = 0.35;
    state.state = 'dash';
    state.comboHitStep = 0;

    const now = Date.now();
    if (now - state.lastDashTime < 1300) {
      state.consecutiveDashes++;
    } else {
      state.consecutiveDashes = 1;
    }
    state.lastDashTime = now;
    state.consecutiveKicks = 0;

    if (state.consecutiveDashes === 11) {
      playVoiceSafe(voices.dash5th);
      state.consecutiveDashes = 0;
    }
  };

  // Keyboard Listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['a', 'd', 'w', 's', 'shift', 'r', 'j', 'k', 'l', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key) || e.key === 'Shift') {
        keysRef.current[key] = true;

        const state = gameStateRef.current;

        if (key === 'r' && !isModalOpen) {
          triggerIntro();
          return;
        }

        const now = Date.now();
        if (key === 'a' || key === 'arrowleft') {
          state.facing = 'left';
          if (keysRef.current['shift'] || e.shiftKey) {
            triggerDash();
          }
        } else if (key === 'd' || key === 'arrowright') {
          state.facing = 'right';
          if (keysRef.current['shift'] || e.shiftKey) {
            triggerDash();
          }
        }

        if (e.key === 'Shift') {
          if (keysRef.current['a'] || keysRef.current['arrowleft']) {
            state.facing = 'left';
            triggerDash();
          } else if (keysRef.current['d'] || keysRef.current['arrowright']) {
            state.facing = 'right';
            triggerDash();
          }
        }

        if ((key === 's' || key === 'arrowdown') && state.introPlayed) {
          state.comboHitStep = 0;
          if (!state.hasUsedInfinityFirstTime) {
            state.hasUsedInfinityFirstTime = true;
            playVoiceSafe(voices.infinityFirst);
          }
        }

        if (state.introPlayed && state.comboTimer <= 0) {
          if (state.comboHitStep > 0 && now - state.lastComboHitTime > 1400) {
            state.comboHitStep = 0;
          }

          const dist = Math.abs(state.x - state.sukunaX);
          const facingSukuna = (state.x < state.sukunaX && state.facing === 'right') || (state.x > state.sukunaX && state.facing === 'left');
          const hitConnected = dist < 90 && facingSukuna;

          if (key === 'j') {
            state.state = 'combo1';
            state.animFrame = 0;
            state.comboTimer = 25;
            state.consecutiveDashes = 0;
            state.consecutiveKicks = 0;

            if (hitConnected) {
              state.comboHitStep = 1;
              state.lastComboHitTime = now;
            } else {
              state.comboHitStep = 0;
            }
          } else if (key === 'k') {
            state.state = 'combo2';
            state.animFrame = 0;
            state.comboTimer = 25;
            state.consecutiveDashes = 0;
            state.consecutiveKicks = 0;

            if (state.comboHitStep === 1 && hitConnected && (now - state.lastComboHitTime <= 1400)) {
              state.comboHitStep = 2;
              state.lastComboHitTime = now;
            } else {
              state.comboHitStep = 0;
            }
          } else if (key === 'l') {
            state.state = 'combo3';
            state.animFrame = 0;
            state.comboTimer = 25;
            state.consecutiveKicks = 0;

            if (state.comboHitStep === 2 && hitConnected && (now - state.lastComboHitTime <= 1400)) {
              playVoiceSafe(voices.kick3rd);
              state.comboHitStep = 0;
            } else {
              state.comboHitStep = 0;
            }
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['a', 'd', 'w', 's', 'shift', 'r', 'j', 'k', 'l', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key) || e.key === 'Shift') {
        keysRef.current[key] = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isModalOpen, voices]);

  // Main Canvas Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let lastTime = performance.now();

    const gravity = 0.55;
    const jumpForce = -12.5;
    const baseMoveSpeed = 4.2;
    const groundY = canvas.height - 48;

    if (gameStateRef.current.y === 0) {
      gameStateRef.current.y = groundY;
    }

    const render = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      ctx.imageSmoothingEnabled = false;

      const state = gameStateRef.current;
      const keys = keysRef.current;

      if (state.dashCooldown > 0) {
        state.dashCooldown -= dt;
      }
      if (state.comboTimer > 0) {
        state.comboTimer--;
      }

      const currentTime = Date.now();
      if (currentTime - state.lastDashTime > 1300 && state.dashTimer <= 0 && state.state === 'idle') {
        state.consecutiveDashes = 0;
      }
      if (state.comboHitStep > 0 && currentTime - state.lastComboHitTime > 1400) {
        state.comboHitStep = 0;
      }
      if (currentTime - state.lastKickTime > 1400) {
        state.consecutiveKicks = 0;
      }

      const leftPressed = keys['a'] || keys['arrowleft'];
      const rightPressed = keys['d'] || keys['arrowright'];
      const jumpPressed = keys['w'] || keys['arrowup'];
      const guardPressed = keys['s'] || keys['arrowdown'];

      // 1. Gojo Cinematic Intro Animation
      if (!state.introPlayed) {
        if (slicedFrames.intro.length > 0) {
          state.state = 'intro';
          state.introElapsed += dt;

          const currentDuration = INTRO_FRAME_DURATIONS[state.animFrame] || 0.45;
          if (state.introElapsed >= currentDuration) {
            state.introElapsed = 0;
            state.animFrame++;

            if (state.animFrame === 1 && !state.introParticlesSpawned) {
              state.introParticlesSpawned = true;
              const pList: IntroParticle[] = [];
              const dir = state.facing === 'right' ? -1 : 1;
              for (let i = 0; i < 16; i++) {
                pList.push({
                  x: state.x + (Math.random() * 30 - 15),
                  y: state.y - 70 + (Math.random() * 40 - 20),
                  vx: dir * (3 + Math.random() * 4),
                  vy: -1.5 - Math.random() * 3.5,
                  alpha: 1.0,
                  size: 2.5 + Math.random() * 3.5,
                });
              }
              state.introParticles = pList;
            }

            if (state.animFrame >= slicedFrames.intro.length) {
              state.introPlayed = true;
              state.animFrame = 0;
              state.state = 'idle';
            }
          }
        } else {
          state.introPlayed = true;
        }
      }

      if (state.state === 'intro' && state.introParticles.length > 0) {
        state.introParticles.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.2;
          p.alpha -= dt * 1.2;
        });
        state.introParticles = state.introParticles.filter((p) => p.alpha > 0);
      }

      // 1b. Sukuna Intro Animation
      if (!state.sukunaIntroPlayed) {
        if (sukunaIntroFrames.length > 0) {
          state.sukunaState = 'intro';
          state.sukunaIntroElapsed += dt;

          const sDuration = SUKUNA_INTRO_DURATIONS[state.sukunaAnimFrame] || 0.40;
          if (state.sukunaIntroElapsed >= sDuration) {
            state.sukunaIntroElapsed = 0;
            state.sukunaAnimFrame++;

            if (state.sukunaAnimFrame === 2 && !state.sukunaIntroParticlesSpawned) {
              state.sukunaIntroParticlesSpawned = true;
              const spList: IntroParticle[] = [];
              const sDir = state.x < state.sukunaX ? 1 : -1;
              for (let i = 0; i < 16; i++) {
                spList.push({
                  x: state.sukunaX + (Math.random() * 30 - 15),
                  y: groundY - 70 + (Math.random() * 40 - 20),
                  vx: sDir * (3 + Math.random() * 4),
                  vy: -1.5 - Math.random() * 3.5,
                  alpha: 1.0,
                  size: 2.5 + Math.random() * 3.5,
                  color: '#1e293b',
                });
              }
              state.sukunaIntroParticles = spList;
            }

            if (state.sukunaAnimFrame >= sukunaIntroFrames.length) {
              state.sukunaIntroPlayed = true;
              state.sukunaAnimFrame = 0;
              state.sukunaState = 'idle';
            }
          }
        } else {
          state.sukunaIntroPlayed = true;
          state.sukunaState = 'idle';
        }
      }

      if (state.sukunaState === 'intro' && state.sukunaIntroParticles.length > 0) {
        state.sukunaIntroParticles.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.2;
          p.alpha -= dt * 1.2;
        });
        state.sukunaIntroParticles = state.sukunaIntroParticles.filter((p) => p.alpha > 0);
      }

      // 2. Gameplay Controls & Dash Timer
      if (state.introPlayed && state.comboTimer <= 0) {
        if (state.dashTimer > 0) {
          state.dashTimer -= dt;
          state.state = 'dash';
          const dashSpeed = baseMoveSpeed * 3.2;
          state.vx = state.facing === 'left' ? -dashSpeed : dashSpeed;
          if (state.dashTimer <= 0) {
            state.state = 'idle';
          }
        } else {
          let currentSpeed = baseMoveSpeed;
          state.state = 'idle';
          state.vx = 0;

          if (guardPressed) {
            state.comboHitStep = 0;
          }

          if (leftPressed) {
            state.vx = -currentSpeed;
            state.facing = 'left';
            state.state = 'walk';
          } else if (rightPressed) {
            state.vx = currentSpeed;
            state.facing = 'right';
            state.state = 'walk';
          } else {
            state.state = 'idle';
            state.vx = 0;
          }

          if (jumpPressed && state.isGrounded && !guardPressed) {
            state.vy = jumpForce;
            state.isGrounded = false;
            state.comboHitStep = 0;
          }

          if (!state.isGrounded) {
            state.state = 'jump';
          }
        }
      }

      // Physics update
      state.vy += gravity;
      state.x += state.vx;
      state.y += state.vy;

      if (state.y >= groundY) {
        state.y = groundY;
        state.vy = 0;
        state.isGrounded = true;
      }

      // Solid body separation between Gojo and Sukuna
      const bodySeparation = 55;
      if (state.x < state.sukunaX && state.x + bodySeparation > state.sukunaX) {
        if (state.vx > 0) {
          state.x = state.sukunaX - bodySeparation;
          state.vx = 0;
        }
      } else if (state.x > state.sukunaX && state.x - bodySeparation < state.sukunaX) {
        if (state.vx < 0) {
          state.x = state.sukunaX + bodySeparation;
          state.vx = 0;
        }
      }

      const wallBuffer = 60;
      if (state.x < wallBuffer) {
        state.x = wallBuffer;
        state.vx = 0;
      } else if (state.x > state.arenaWidth - wallBuffer) {
        state.x = state.arenaWidth - wallBuffer;
        state.vx = 0;
      }

      if (state.sukunaX < wallBuffer) state.sukunaX = wallBuffer;
      if (state.sukunaX > state.arenaWidth - wallBuffer) state.sukunaX = state.arenaWidth - wallBuffer;

      // Camera zoom (1.12x max during intro, 1.0x during gameplay)
      const targetZoom = state.state === 'intro' ? 1.12 : 1.0;
      state.zoom += (targetZoom - state.zoom) * 0.08;

      // Dual-fighter camera framing: center on midpoint between Gojo and Sukuna during intro, or Gojo during gameplay
      let targetCameraX = state.x - canvas.width / 2;
      if (state.state === 'intro') {
        const midX = (state.x + state.sukunaX) / 2;
        targetCameraX = midX - (canvas.width / 2) / state.zoom;
      }

      const maxCameraX = Math.max(0, state.arenaWidth - canvas.width / state.zoom);
      state.cameraX += (targetCameraX - state.cameraX) * 0.12;
      state.cameraX = Math.max(0, Math.min(maxCameraX, state.cameraX));

      // Clear Screen
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 1. Parallax City Layers (Screen Space)
      const parallaxSpeeds = [0.1, 0.25, 0.4, 0.6, 0.85];
      parallaxLayers.forEach((layer, idx) => {
        const speed = parallaxSpeeds[idx] || (0.1 + idx * 0.18);
        const img = cachedParallaxImgs.current[idx];
        if (img && img.complete && img.naturalWidth > 0) {
          const scaledTileWidth = canvas.height * (img.naturalWidth / img.naturalHeight);
          let offsetX = -((state.cameraX * speed) % scaledTileWidth);
          if (offsetX > 0) offsetX -= scaledTileWidth;

          for (let x = offsetX; x < canvas.width; x += scaledTileWidth) {
            ctx.drawImage(img, x, 0, scaledTileWidth, canvas.height);
          }
        } else {
          ctx.fillStyle = `rgba(30, 41, 59, ${0.2 + idx * 0.15})`;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      });

      // 2. Ground Floor Strip
      ctx.fillStyle = '#1e1b29';
      ctx.fillRect(0, groundY, canvas.width, canvas.height - groundY);
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(0, groundY, canvas.width, 6);
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(0, groundY + 6, canvas.width, 4);

      ctx.strokeStyle = '#2d2a4a';
      ctx.lineWidth = 2;
      for (let gx = - (state.cameraX % 60); gx < canvas.width; gx += 60) {
        ctx.beginPath();
        ctx.moveTo(gx, groundY + 10);
        ctx.lineTo(gx, canvas.height);
        ctx.stroke();
      }

      // 3. Render Characters & Intro Zoom anchored at (canvas.width / 2, groundY)
      state.animTimer++;

      let activeStripFrames: SlicedFrame[] = [];
      let fps = 8;
      let isCombo = false;

      if (state.state === 'intro') {
        activeStripFrames = slicedFrames.intro;
      } else if (state.state === 'walk') {
        activeStripFrames = slicedFrames.walk.length > 0 ? slicedFrames.walk : slicedFrames.stand;
        fps = 12;
      } else if (state.state === 'jump') {
        activeStripFrames = slicedFrames.jump.length > 0 ? slicedFrames.jump : slicedFrames.stand;
        fps = 8;
      } else if (state.state === 'dash') {
        activeStripFrames = slicedFrames.dash.length > 0 ? slicedFrames.dash : slicedFrames.stand;
        fps = 18;
      } else if (state.state === 'combo1') {
        activeStripFrames = slicedFrames.combo1.length > 0 ? slicedFrames.combo1 : slicedFrames.stand;
        fps = 12;
        isCombo = true;
      } else if (state.state === 'combo2') {
        activeStripFrames = slicedFrames.combo2.length > 0 ? slicedFrames.combo2 : slicedFrames.stand;
        fps = 12;
        isCombo = true;
      } else if (state.state === 'combo3') {
        activeStripFrames = slicedFrames.combo3.length > 0 ? slicedFrames.combo3 : slicedFrames.stand;
        fps = 12;
        isCombo = true;
      } else {
        activeStripFrames = slicedFrames.stand;
        fps = 8;
      }

      if (state.state !== 'intro') {
        const frameInterval = Math.max(1, Math.floor(60 / fps));
        if (state.animTimer % frameInterval === 0 && activeStripFrames.length > 0) {
          state.animFrame++;
          if (isCombo && state.animFrame >= activeStripFrames.length) {
            state.comboTimer = 0;
            state.state = 'idle';
          }
          state.animFrame = state.animFrame % activeStripFrames.length;
        }
      }

      const gojoScreenX = state.x - state.cameraX;
      const gojoScreenY = state.y;

      ctx.save();
      if (state.state === 'intro' && state.zoom !== 1.0) {
        ctx.translate(canvas.width / 2, groundY);
        ctx.scale(state.zoom, state.zoom);
        ctx.translate(-canvas.width / 2, -groundY);
      }

      // Render Sukuna
      state.sukunaAnimTimer++;
      if (state.sukunaState === 'idle') {
        if (state.sukunaAnimTimer % 8 === 0) {
          state.sukunaAnimFrame++;
        }
      }

      const sukunaScreenX = state.sukunaX - state.cameraX;
      const sukunaFacing = state.x < state.sukunaX ? 'left' : 'right';

      ctx.save();
      ctx.translate(sukunaScreenX, groundY);
      if (sukunaFacing === 'left') {
        ctx.scale(-1, 1);
      }

      let sukunaDrawn = false;
      let sukunaImgsList = state.sukunaState === 'intro' && cachedSukunaIntroFrames.current.length > 0 ? cachedSukunaIntroFrames.current : cachedSukunaFrames.current;

      if (sukunaImgsList.length > 0) {
        const sFrameIdx = state.sukunaAnimFrame % sukunaImgsList.length;
        const sImg = sukunaImgsList[sFrameIdx];
        if (sImg && sImg.complete && sImg.naturalWidth > 0) {
          const gojoStandObj = slicedFrames.stand[0] ? cachedFrameObjects.current[`stand_0`] : null;
          const gojoHeight = gojoStandObj ? gojoStandObj.naturalHeight * 2.8 : 110;
          
          let maxSukunaH = sImg.naturalHeight;
          sukunaImgsList.forEach((img) => {
            if (img && img.naturalHeight > maxSukunaH) maxSukunaH = img.naturalHeight;
          });
          if (cachedSukunaFrames.current.length > 0) {
            cachedSukunaFrames.current.forEach((img) => {
              if (img && img.naturalHeight > maxSukunaH) maxSukunaH = img.naturalHeight;
            });
          }

          const sukunaConstantScale = gojoHeight / maxSukunaH;
          const sw = sImg.naturalWidth * sukunaConstantScale;
          const sh = sImg.naturalHeight * sukunaConstantScale;
          ctx.drawImage(sImg, -sw / 2, -sh, sw, sh);
          sukunaDrawn = true;
        }
      }

      if (!sukunaDrawn) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-20, -110, 40, 110);
      }
      ctx.restore();

      // Sukuna Intro Particles
      if (state.sukunaState === 'intro' && state.sukunaIntroParticles.length > 0) {
        ctx.save();
        state.sukunaIntroParticles.forEach((p) => {
          const pScreenX = p.x - state.cameraX;
          ctx.fillStyle = p.color || '#1e293b';
          ctx.fillRect(pScreenX - p.size / 2, p.y - p.size / 2, p.size, p.size);
        });
        ctx.restore();
      }

      // Render Gojo
      ctx.save();
      ctx.translate(gojoScreenX, gojoScreenY);
      if (state.facing === 'left') {
        ctx.scale(-1, 1);
      }

      const scale = 2.8;
      let drawn = false;

      if (activeStripFrames.length > 0) {
        const fIndex = state.animFrame % activeStripFrames.length;
        const frameObj = cachedFrameObjects.current[`${state.state}_${fIndex}`] || cachedFrameObjects.current[`stand_${fIndex % slicedFrames.stand.length}`];

        if (frameObj && frameObj.complete && frameObj.naturalWidth > 0) {
          const sw = frameObj.naturalWidth * scale;
          const sh = frameObj.naturalHeight * scale;
          ctx.drawImage(frameObj, -sw / 2, -sh, sw, sh);
          drawn = true;
        }
      }

      if (!drawn) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-20, -110, 40, 110);
      }

      ctx.restore();

      if (state.state === 'intro' && state.introParticles.length > 0) {
        ctx.save();
        state.introParticles.forEach((p) => {
          const pScreenX = p.x - state.cameraX;
          ctx.fillStyle = `rgba(241, 245, 249, ${Math.max(0, p.alpha)})`;
          ctx.fillRect(pScreenX - p.size / 2, p.y - p.size / 2, p.size, p.size);
        });
        ctx.restore();
      }

      if (guardPressed) {
        ctx.save();
        ctx.globalAlpha = 0.18;

        let rWidth = 40 * 2.8;
        let rHeight = 110 * 2.8;
        if (activeStripFrames.length > 0) {
          const fIndex = state.animFrame % activeStripFrames.length;
          const frameObj = cachedFrameObjects.current[`${state.state}_${fIndex}`] || cachedFrameObjects.current[`stand_${fIndex % slicedFrames.stand.length}`];
          if (frameObj && frameObj.complete && frameObj.naturalWidth > 0) {
            rWidth = frameObj.naturalWidth * 2.8;
            rHeight = frameObj.naturalHeight * 2.8;
          }
        }

        const pulse = Math.sin(Date.now() * 0.012) * 5;
        const auraCenterX = gojoScreenX;
        const auraCenterY = gojoScreenY - rHeight * 0.52;
        const radiusX = rWidth * 0.72 + pulse * 0.2;
        const radiusY = rHeight * 0.61 + pulse * 0.3;

        const auraGrad = ctx.createRadialGradient(auraCenterX, auraCenterY, 5, auraCenterX, auraCenterY, radiusY);
        auraGrad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
        auraGrad.addColorStop(0.65, 'rgba(240, 249, 255, 0.25)');
        auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.ellipse(auraCenterX, auraCenterY, radiusX, radiusY, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(auraCenterX, auraCenterY, radiusX, radiusY, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 1.0;
        ctx.restore();
      }

      ctx.restore();

      // HUD Overlay
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(20, 20, 380, 125);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, 380, 125);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('SHINJUKU 1v3 - DUAL FIGHTER INTRO', 35, 42);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '12px monospace';
      ctx.fillText('A/D: Walk | W: Jump | Shift + A/D: Dash', 35, 68);
      ctx.fillText('S: Infinity Aura (Hold S) | R: Replay Intros', 35, 90);
      ctx.fillText('J / K / L: Combos (J → K → L Finisher triggers voice)', 35, 112);
      ctx.fillText(`Dash Streak: ${state.consecutiveDashes}/11 | Combo Step: ${state.comboHitStep}/2`, 35, 134);
      ctx.restore();

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [parallaxLayers, slicedFrames, voices, sukunaFrames, sukunaIntroFrames]);

  return (
    <div className="relative w-screen h-screen bg-slate-950 overflow-hidden font-sans select-none flex flex-col items-center justify-center">
      <div className="absolute top-4 right-4 z-20 flex items-center gap-3">
        <button
          onClick={() => {
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold px-4 py-2.5 rounded-xl shadow-lg border border-blue-400/30 transition-all transform hover:scale-105 active:scale-95"
        >
          <Settings className="w-5 h-5 animate-spin-slow" />
          <span>Assets & Strips Manager</span>
        </button>
      </div>

      {loadingStatus && (
        <div className="absolute top-4 left-4 z-20 bg-slate-900/90 border border-blue-500/40 text-blue-300 px-4 py-2 rounded-xl text-sm shadow-xl flex items-center gap-2 animate-pulse">
          <Sparkles className="w-4 h-4 text-blue-400" />
          <span>{loadingStatus}</span>
        </div>
      )}

      {/* Canvas Viewport */}
      <div className="relative w-full max-w-[1280px] aspect-[16/9] max-h-[85vh] shadow-2xl border-4 border-slate-800 rounded-2xl overflow-hidden bg-black">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          className="w-full h-full object-cover"
        />
      </div>

      {/* Assets Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-5xl h-[88vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-3">
                <Film className="w-6 h-6 text-blue-400" />
                <h2 className="text-xl font-bold text-white tracking-wide">Assets, Animation Strips & Sukuna Intro Manager</h2>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleResetAssets}
                  className="flex items-center gap-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-lg text-sm transition-all"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Assets</span>
                </button>
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    triggerIntro();
                  }}
                  className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="flex border-b border-slate-800 bg-slate-950/30 px-6 gap-4 overflow-x-auto">
              <button
                onClick={() => setActiveTab('parallax')}
                className={`py-3 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${
                  activeTab === 'parallax'
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Shinjuku Parallax Layers ({parallaxLayers.length})
              </button>
              <button
                onClick={() => setActiveTab('strips')}
                className={`py-3 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${
                  activeTab === 'strips'
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Gojo Animation Strips & Combos
              </button>
              <button
                onClick={() => setActiveTab('voices')}
                className={`py-3 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${
                  activeTab === 'voices'
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                3. Conditional Voice Trigger Slots
              </button>
              <button
                onClick={() => setActiveTab('sukuna')}
                className={`py-3 px-4 font-semibold text-sm border-b-2 transition-all shrink-0 ${
                  activeTab === 'sukuna'
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                4. Sukuna Idle ({sukunaFrames.length}) & Intro ({sukunaIntroFrames.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {activeTab === 'parallax' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5">
                    <h3 className="text-white font-semibold mb-2">Upload Parallax City Layers (1.png through 5.png)</h3>
                    <p className="text-sm text-slate-400 mb-4">
                      Multi-file upload. Sorted automatically by filename, tiled horizontally at 0.1x to 0.85x camera speed behind a 1.0x ground floor.
                    </p>
                    <label className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white font-medium px-4 py-2.5 rounded-xl cursor-pointer shadow-lg transition-all">
                      <Upload className="w-5 h-5" />
                      <span>Select Parallax Layer Files</span>
                      <input
                        type="file"
                        multiple
                        accept="image/png, image/jpeg"
                        onChange={handleParallaxUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {parallaxLayers.map((layer, idx) => (
                      <div key={idx} className="bg-slate-800/80 border border-slate-700 rounded-xl p-3 flex flex-col gap-2">
                        <div className="flex justify-between items-center text-xs text-slate-300 font-mono">
                          <span>Layer {idx + 1}: {layer.name}</span>
                          <span className="text-blue-400">{[0.1, 0.25, 0.4, 0.6, 0.85][idx] || 0.5}x Speed</span>
                        </div>
                        <div className="w-full h-32 bg-black/40 rounded-lg overflow-hidden border border-slate-700 flex items-center justify-center">
                          <img src={layer.dataUrl} alt={layer.name} className="w-full h-full object-cover" style={{ imageRendering: 'pixelated' }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'strips' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5">
                    <h3 className="text-white font-semibold mb-1">Animation Strip Slots & Frame Verification</h3>
                    <p className="text-sm text-slate-400">
                      Background keyed at tolerance = 22. Components narrower than 14px or shorter than 26px are discarded. Thumbnails show extracted frames.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {(['intro', 'stand', 'walk', 'jump', 'dash', 'guard', 'combo1', 'combo2', 'combo3'] as const).map((stripKey) => (
                      <div key={stripKey} className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white uppercase tracking-wider text-xs">
                            {stripKey} ({slicedFrames[stripKey].length} frames)
                          </span>
                          <label className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg cursor-pointer transition-all">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload</span>
                            <input
                              type="file"
                              accept="image/png, image/jpeg"
                              onChange={(e) => handleStripUpload(stripKey, e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <div className="bg-black/50 border border-slate-700/80 rounded-lg p-3 min-h-[90px] flex items-center gap-2 overflow-x-auto">
                          {slicedFrames[stripKey].length === 0 ? (
                            <span className="text-xs text-slate-500 italic">No strip loaded</span>
                          ) : (
                            slicedFrames[stripKey].map((frame) => (
                              <div key={frame.id} className="w-14 h-14 bg-slate-900/90 rounded border border-slate-700 flex items-center justify-center p-1 shrink-0">
                                <img src={frame.dataUrl} alt="" className="max-w-full max-h-full object-contain" style={{ imageRendering: 'pixelated' }} />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'voices' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5">
                    <h3 className="text-white font-semibold mb-1">Conditional Voice Trigger Slots</h3>
                    <p className="text-sm text-slate-400">
                      Upload audio clips (.wav / .mp3) for conditional triggers. Played safely via playVoiceSafe without interrupting game physics or input.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* 5th Continuous Dash */}
                    <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
                          <Volume2 className="w-4 h-4 text-blue-400" />
                          <span>11th Continuous Dash</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg cursor-pointer transition-all">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => handleVoiceUpload('dash5th', e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <p className="text-xs text-slate-400 italic">Trigger: "Can your eyes keep up" (11 dashes)</p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => playVoiceSafe(voices.dash5th)}
                          disabled={!voices.dash5th}
                          className="w-full bg-slate-900 hover:bg-slate-700 disabled:opacity-50 text-blue-400 border border-slate-700 py-2 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-2"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{voices.dash5th ? 'Preview Voice' : 'No Audio Loaded'}</span>
                        </button>
                      </div>
                    </div>

                    {/* First-Time Infinity Block */}
                    <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
                          <Volume2 className="w-4 h-4 text-blue-400" />
                          <span>First-Time Infinity Block</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg cursor-pointer transition-all">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => handleVoiceUpload('infinityFirst', e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <p className="text-xs text-slate-400 italic">Trigger: "Infinity exists everywhere" (First S press)</p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => playVoiceSafe(voices.infinityFirst)}
                          disabled={!voices.infinityFirst}
                          className="w-full bg-slate-900 hover:bg-slate-700 disabled:opacity-50 text-blue-400 border border-slate-700 py-2 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-2"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{voices.infinityFirst ? 'Preview Voice' : 'No Audio Loaded'}</span>
                        </button>
                      </div>
                    </div>

                    {/* J-K-L Combo Finisher */}
                    <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white uppercase tracking-wider text-xs flex items-center gap-1.5">
                          <Volume2 className="w-4 h-4 text-blue-400" />
                          <span>J-K-L Combo Finisher</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg cursor-pointer transition-all">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => handleVoiceUpload('kick3rd', e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <p className="text-xs text-slate-400 italic">Trigger: "Say uncle" (J → K → L combo on Sukuna)</p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => playVoiceSafe(voices.kick3rd)}
                          disabled={!voices.kick3rd}
                          className="w-full bg-slate-900 hover:bg-slate-700 disabled:opacity-50 text-blue-400 border border-slate-700 py-2 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-2"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{voices.kick3rd ? 'Preview Voice' : 'No Audio Loaded'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'sukuna' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5 space-y-4">
                    <h3 className="text-white font-semibold mb-1">Sukuna Animation Strips & Voice</h3>
                    <div className="flex flex-wrap gap-3">
                      <label className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium px-4 py-2 rounded-xl cursor-pointer transition-all">
                        <Upload className="w-4 h-4" />
                        <span>Upload Sukuna Idle Strip</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg"
                          onChange={handleSukunaUpload}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium px-4 py-2 rounded-xl cursor-pointer transition-all">
                        <Upload className="w-4 h-4" />
                        <span>Upload Sukuna Intro Strip</span>
                        <input
                          type="file"
                          accept="image/png, image/jpeg"
                          onChange={handleSukunaIntroUpload}
                          className="hidden"
                        />
                      </label>
                      <label className="inline-flex items-center gap-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-medium px-4 py-2 rounded-xl cursor-pointer transition-all">
                        <Upload className="w-4 h-4" />
                        <span>Upload Sukuna Intro Voice (.wav)</span>
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={handleSukunaVoiceUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                      <span className="font-bold text-white uppercase tracking-wider text-xs">
                        Sukuna Idle Frames ({sukunaFrames.length})
                      </span>
                      <div className="bg-black/50 border border-slate-700/80 rounded-lg p-3 min-h-[90px] flex items-center gap-2 overflow-x-auto">
                        {sukunaFrames.length === 0 ? (
                          <span className="text-xs text-slate-500 italic">No Sukuna idle frames loaded</span>
                        ) : (
                          sukunaFrames.map((frame) => (
                            <div key={frame.id} className="w-14 h-14 bg-slate-900/90 rounded border border-slate-700 flex items-center justify-center p-1 shrink-0">
                              <img src={frame.dataUrl} alt="" className="max-w-full max-h-full object-contain" style={{ imageRendering: 'pixelated' }} />
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                      <span className="font-bold text-white uppercase tracking-wider text-xs">
                        Sukuna Intro Frames ({sukunaIntroFrames.length})
                      </span>
                      <div className="bg-black/50 border border-slate-700/80 rounded-lg p-3 min-h-[90px] flex items-center gap-2 overflow-x-auto">
                        {sukunaIntroFrames.length === 0 ? (
                          <span className="text-xs text-slate-500 italic">No Sukuna intro frames loaded</span>
                        ) : (
                          sukunaIntroFrames.map((frame) => (
                            <div key={frame.id} className="w-14 h-14 bg-slate-900/90 rounded border border-slate-700 flex items-center justify-center p-1 shrink-0">
                              <img src={frame.dataUrl} alt="" className="max-w-full max-h-full object-contain" style={{ imageRendering: 'pixelated' }} />
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/60 flex justify-end">
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  triggerIntro();
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-6 py-2.5 rounded-xl shadow-lg transition-all"
              >
                Done & Return to Game
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
