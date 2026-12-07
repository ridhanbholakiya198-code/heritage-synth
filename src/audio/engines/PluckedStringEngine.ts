import type { AcousticParams } from '../../types';
import { clamp, makeBuzzCurve } from '../dsp';
import type { InstrumentEngine, PlayContext, Voice, VoiceUpdate } from '../engineTypes';
import { renderKarplusStrong } from './karplusStrong';

/** Wooden / gourd body resonances (Hz, dB gain, relative Q). */
const BODY_FORMANTS = [
  { f: 185, g: 6, q: 1.0 },
  { f: 470, g: 4.5, q: 1.4 },
  { f: 1180, g: 3.5, q: 1.8 },
  { f: 2800, g: 2.5, q: 2.2 },
];

/**
 * Plucked & sympathetic string engine (Veena, Sitar, Guitar, Pipa, Oud…).
 * Karplus-Strong strings → optional jawari buzz → body formants → tone filter,
 * plus quietly swelling sympathetic strings (tarab / tanpura shimmer).
 */
export class PluckedStringEngine implements InstrumentEngine {
  /** Veena and sitar bend the string (meend) instead of re-plucking when the finger slides. */
  get continuous(): boolean {
    const m = this.params?.soundModel;
    return m === 'veena' || m === 'sitar';
  }
  readonly strum = true;

  private params: AcousticParams | null = null;
  private cache = new Map<string, AudioBuffer>();
  private input: GainNode;
  private shaper: WaveShaperNode;
  private formants: BiquadFilterNode[];
  private tone: BiquadFilterNode;

  constructor(
    private ctx: AudioContext,
    out: AudioNode,
  ) {
    this.input = ctx.createGain();
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = '2x';
    this.formants = BODY_FORMANTS.map((b) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = b.f;
      f.gain.value = b.g;
      f.Q.value = b.q;
      return f;
    });
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';

    let node: AudioNode = this.input;
    node.connect(this.shaper);
    node = this.shaper;
    for (const f of this.formants) {
      node.connect(f);
      node = f;
    }
    node.connect(this.tone);
    this.tone.connect(out);
  }

  configure(params: AcousticParams): void {
    this.params = params;
    this.cache.clear();
    const q = clamp(params.resonanceQ, 0.5, 12);
    this.formants.forEach((f, i) => {
      f.Q.value = clamp(BODY_FORMANTS[i].q * (0.5 + q / 5), 0.4, 14);
      f.gain.value = BODY_FORMANTS[i].g * (0.6 + 0.6 * params.harmonicRichness);
    });
    this.tone.frequency.value = 1200 + clamp(params.brightness, 0, 1) * 11000;
    this.tone.Q.value = 0.6;
    this.shaper.curve = makeBuzzCurve(params.buzz);
  }

  private getBuffer(freq: number, t60: number, pluckPos: number): AudioBuffer {
    const p = this.params!;
    const key = [
      Math.round(freq * 4),
      t60.toFixed(1),
      p.brightness.toFixed(2),
      Math.round(pluckPos * 20),
      p.harmonicRichness.toFixed(2),
    ].join('|');
    let buf = this.cache.get(key);
    if (!buf) {
      buf = renderKarplusStrong(this.ctx, {
        frequency: freq,
        seconds: Math.min(t60 * 1.05 + 0.2, 9),
        t60,
        brightness: p.brightness,
        pluckPosition: pluckPos,
        richness: p.harmonicRichness,
      });
      this.cache.set(key, buf);
      if (this.cache.size > 80) {
        const first = this.cache.keys().next().value;
        if (first !== undefined) this.cache.delete(first);
      }
    }
    return buf;
  }

  private play(
    freq: number,
    t60: number,
    pluckPos: number,
    gain: number,
    when: number,
    attack: number,
    tap?: AudioNode,
  ): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = this.getBuffer(freq, t60, pluckPos);
    const g = this.ctx.createGain();
    if (attack > 0) {
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + attack);
    } else {
      g.gain.setValueAtTime(gain, when);
    }
    src.connect(g);
    g.connect(this.input);
    if (tap) g.connect(tap);
    src.start(when);
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
    return src;
  }

  start(c: PlayContext): Voice {
    const p = this.params!;
    const now = this.ctx.currentTime;
    const t60 = clamp(p.decay * (c.sustain ? 2.2 : 1), 0.4, 9);
    const pluckPos = clamp(0.12 + 0.3 * c.ny, 0.08, 0.5);
    const model = p.soundModel ?? 'generic';
    const jawari = model === 'veena' || model === 'sitar';

    // jawari: the curved bridge makes the upper harmonics bloom *after* the pluck, not at it
    let bloomIn: GainNode | undefined;
    const bloomNodes: AudioNode[] = [];
    if (jawari) {
      const ctx = this.ctx;
      const sitar = model === 'sitar';
      bloomIn = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(c.freq * (sitar ? 7 : 9), 1800, 5200);
      bp.Q.value = 0.9;
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeBuzzCurve(sitar ? 0.9 : 0.7);
      const bloom = ctx.createGain();
      const amount = (sitar ? 0.4 : 0.45) * c.velocity;
      bloom.gain.setValueAtTime(0.0001, now);
      bloom.gain.linearRampToValueAtTime(amount, now + 0.22);
      bloom.gain.exponentialRampToValueAtTime(amount * 0.2, now + 0.22 + t60 * 0.5);
      bloomIn.connect(bp);
      bp.connect(shaper);
      shaper.connect(bloom);
      bloom.connect(this.input);
      bloomNodes.push(bloomIn, bp, shaper, bloom);
      window.setTimeout(() => bloomNodes.forEach((n) => n.disconnect()), (t60 * 1.2 + 1) * 1000);
    }

    const main = this.play(c.freq, t60, pluckPos, 0.6 * c.velocity, now, 0, bloomIn);

    if (model === 'veena') {
      // gamaka: a grace slide up into the note, then a small kampita shake that fades
      main.detune.setValueAtTime(-80, now);
      main.detune.linearRampToValueAtTime(0, now + 0.09);
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 5.6;
      const depth = this.ctx.createGain();
      depth.gain.setValueAtTime(0, now);
      depth.gain.setValueAtTime(0, now + 0.14);
      depth.gain.linearRampToValueAtTime(26, now + 0.3);
      depth.gain.linearRampToValueAtTime(0, now + 1.4);
      lfo.connect(depth);
      depth.connect(main.detune);
      lfo.start(now);
      lfo.stop(now + 1.5);
      lfo.onended = () => {
        lfo.disconnect();
        depth.disconnect();
      };
    }

    // sympathetic strings: tonic, fifth and octave ring softly and swell in (chikari / taraf)
    const symp = model === 'veena' ? Math.max(p.sympathetic, 0.5) : p.sympathetic;
    if (symp > 0.05) {
      const base = p.baseFrequency;
      for (const ratio of [1, 1.5, 2]) {
        const sf = base * ratio;
        if (Math.abs(sf - c.freq) / c.freq < 0.01 || sf > 3000) continue;
        this.play(sf, t60 * 1.5, 0.3, 0.085 * symp * c.velocity, now + 0.015, 0.14);
      }
    }

    return {
      update: (u: VoiceUpdate) => {
        if (u.freq && u.freq > 0) {
          main.detune.setTargetAtTime(1200 * Math.log2(u.freq / c.freq), this.ctx.currentTime, 0.04);
        }
      },
      release: () => {
        /* plucked strings ring out naturally */
      },
    };
  }
}
