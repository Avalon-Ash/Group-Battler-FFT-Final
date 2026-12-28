import { AUDIO_MIX, AUDIO_REVERB_BY_SCENE, AUDIO_REVERB_DEFAULT, AUDIO_TIERS, type AudioTier } from '../../constants';
import { createRandomStream } from '../math/rng';
import { battleGain, DB_PER_DECADE, dbGain } from './cueLevel';

type ReverbProfile = typeof AUDIO_REVERB_DEFAULT;

function highpass(ctx: BaseAudioContext, hz: number): BiquadFilterNode {
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hz;
    // Web Audio expresses low/high-pass Q in dB.
    filter.Q.value = DB_PER_DECADE * Math.log10(Math.SQRT1_2);
    return filter;
}

/** Second-order Butterworth section, applied once while generating the impulse. */
function filterImpulse(samples: Float32Array, hz: number, rate: number, high: boolean): void {
    const angle = 2 * Math.PI * Math.min(hz, rate / 2) / rate;
    const cos = Math.cos(angle);
    const alpha = Math.sin(angle) * Math.SQRT1_2;
    const b0 = (1 + (high ? cos : -cos)) / 2 / (1 + alpha);
    const b1 = 2 * (high ? -b0 : b0);
    const a1 = -(2 * cos) / (1 + alpha);
    const a2 = (1 - alpha) / (1 + alpha);
    let z1 = 0;
    let z2 = 0;
    for (let i = 0; i < samples.length; i++) {
        const input = samples[i];
        const output = input * b0 + z1;
        z1 = input * b1 - output * a1 + z2;
        z2 = input * b0 - output * a2;
        samples[i] = output;
    }
}

function createImpulse(ctx: BaseAudioContext, profile: ReverbProfile): AudioBuffer {
    const { sampleRate } = ctx;
    const buffer = ctx.createBuffer(2, Math.floor(profile.durationS * sampleRate), sampleRate);
    const random = createRandomStream(AUDIO_MIX.reverb.seed);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) {
            const gaussian = Math.sqrt(-(2 * Math.log(1 - random()))) * Math.cos(2 * Math.PI * random());
            samples[i] = gaussian * Math.exp(-i / sampleRate / profile.decayTauS);
        }
        filterImpulse(samples, AUDIO_MIX.reverb.highpassHz, sampleRate, true);
        filterImpulse(samples, profile.lowpassHz, sampleRate, false);
        const norm = Math.sqrt(samples.reduce((energy, sample) => energy + sample * sample, 0));
        if (norm > 0) {
            for (let i = 0; i < samples.length; i++) samples[i] /= norm;
        }
    }
    return buffer;
}

function createSub(ctx: BaseAudioContext): AudioBuffer {
    const sub = AUDIO_MIX.sub;
    const { sampleRate } = ctx;
    const buffer = ctx.createBuffer(1, Math.floor(sub.durationS * sampleRate), sampleRate);
    const samples = buffer.getChannelData(0);
    const gain = battleGain(sub.gainDb);
    let phase = 0;
    for (let i = 0; i < samples.length; i++) {
        const t = i / sampleRate;
        const hz = sub.endHz + (sub.startHz - sub.endHz) * Math.exp(-t / sub.sweepTauS);
        phase += 2 * Math.PI * hz / sampleRate;
        const edge = Math.min(1, t / sub.fadeInS, (samples.length - 1 - i) / sampleRate / sub.fadeOutS);
        samples[i] = gain * Math.sin(phase) * edge * Math.exp(-t / sub.decayTauS);
    }
    return buffer;
}

function duckDbAt(age: number, depth: number): number {
    const shape = AUDIO_MIX.duck;
    if (age < shape.attackS) return depth * age / shape.attackS;
    if (age < shape.holdUntilS) return depth;
    if (age >= shape.endS) return 0;
    return depth * Math.exp(-(age - shape.holdUntilS) / shape.releaseTauS);
}

function scheduleDuck(gain: AudioParam, depth: number, now: number, previous: number): void {
    const shape = AUDIO_MIX.duck;
    const age = now - previous;
    const current = dbGain(duckDbAt(age, depth));
    gain.cancelScheduledValues(now);
    // Replace the interrupted release ramp with one ending at the current gain.
    if (age < shape.endS) gain.exponentialRampToValueAtTime(current, now);
    else gain.setValueAtTime(1, now);
    gain.exponentialRampToValueAtTime(dbGain(depth), now + shape.attackS);
    gain.setValueAtTime(dbGain(depth), now + shape.holdUntilS);
    for (let t = shape.holdUntilS + shape.stepS; t < shape.endS - shape.stepS / 2; t += shape.stepS) {
        gain.exponentialRampToValueAtTime(dbGain(duckDbAt(t, depth)), now + t);
    }
    gain.exponentialRampToValueAtTime(1, now + shape.endS);
}

/** Shared DSP buses. The engine's player-controlled volumes sit downstream of them. */
export class AudioMix {
    readonly musicInput: GainNode;
    /** 環境音走音效音量，大招落地時跟著戰鬥音讓位 */
    readonly ambienceInput: GainNode;
    private readonly tierInputs = new Map<AudioTier, AudioNode>();
    private readonly battleDucks: GainNode[] = [];
    private readonly output: AudioNode;
    private readonly subInput: AudioNode;
    private convolver?: ConvolverNode;
    private wetOutput?: GainNode;
    private reverbProfile?: ReverbProfile;
    private pendingImpulse?: AudioBuffer;
    private swapMarker?: AudioBufferSourceNode;
    private readonly impulses = new Map<ReverbProfile, AudioBuffer>();
    private subBuffer?: AudioBuffer;
    private subSource?: AudioBufferSourceNode;
    private lastLead = -Infinity;

    constructor(
        private readonly ctx: BaseAudioContext,
        private readonly master: GainNode,
        music: GainNode,
        sfx: GainNode,
        ui: GainNode,
    ) {
        this.output = this.createLimiter() ?? master;
        if (this.output !== master) {
            master.connect(this.output);
            // 限幅器自動補的增益扣回去，音量才和沒有限幅時一樣
            const { thresholdDb, ratio, makeupPower } = AUDIO_MIX.limiter;
            const trim = ctx.createGain();
            trim.gain.value = dbGain(makeupPower * thresholdDb * (1 - 1 / ratio));
            this.output.connect(trim);
            trim.connect(ctx.destination);
        } else master.connect(ctx.destination);

        this.musicInput = ctx.createGain();
        this.musicInput.connect(music);
        this.ambienceInput = ctx.createGain();
        this.ambienceInput.connect(sfx);
        this.battleDucks.push(this.ambienceInput);
        const canFilter = typeof ctx.createBiquadFilter === 'function';
        this.subInput = canFilter ? highpass(ctx, AUDIO_TIERS.LEAD.highpassHz) : sfx;
        if (this.subInput !== sfx) this.subInput.connect(sfx);
        const wetInput = this.createReverb(sfx);
        for (const tier of Object.keys(AUDIO_TIERS) as AudioTier[]) {
            const { bus, highpassHz, duck, reverbSend } = AUDIO_TIERS[tier];
            const dry = bus === 'ui' ? ui : sfx;
            const filter = highpassHz > 0 && canFilter ? highpass(ctx, highpassHz) : undefined;
            const duckGain = duck ? ctx.createGain() : undefined;
            if (duckGain) this.battleDucks.push(duckGain);
            const output = duckGain ?? filter;
            if (filter && duckGain) filter.connect(duckGain);
            output?.connect(dry);
            if (wetInput && reverbSend > 0 && output) {
                const send = ctx.createGain();
                send.gain.value = reverbSend;
                output.connect(send);
                send.connect(wetInput);
            }
            this.tierInputs.set(tier, filter ?? duckGain ?? dry);
        }
    }

    input(tier: AudioTier): AudioNode | undefined {
        return this.tierInputs.get(tier);
    }

    isSecondaryLead(now: number): boolean {
        return now < this.lastLead + AUDIO_MIX.leadGapS;
    }

    playLead(now: number, subImpact = true): void {
        const { battleDb, musicDb } = AUDIO_MIX.duck;
        for (const duck of this.battleDucks) scheduleDuck(duck.gain, battleDb, now, this.lastLead);
        scheduleDuck(this.musicInput.gain, musicDb, now, this.lastLead);
        this.lastLead = now;
        if (!subImpact) return;

        const source = this.ctx.createBufferSource();
        source.buffer = this.subBuffer ??= createSub(this.ctx);
        source.connect(this.subInput);
        source.onended = () => {
            source.disconnect();
            if (this.subSource === source) this.subSource = undefined;
        };
        source.start(now);
        this.subSource = source;
    }

    setScene(sceneId?: string): void {
        const convolver = this.convolver;
        const wet = this.wetOutput;
        if (!convolver || !wet) return;
        const profile = (sceneId && Object.hasOwn(AUDIO_REVERB_BY_SCENE, sceneId)
            ? AUDIO_REVERB_BY_SCENE[sceneId] : undefined) ?? AUDIO_REVERB_DEFAULT;
        if (profile === this.reverbProfile) return;
        this.reverbProfile = profile;
        const impulse = this.impulses.get(profile) ?? createImpulse(this.ctx, profile);
        this.impulses.set(profile, impulse);
        const now = this.ctx.currentTime;
        if (!convolver.buffer || now === 0) {
            convolver.buffer = impulse;
            return;
        }

        this.pendingImpulse = impulse;
        if (this.swapMarker) return;
        const swapAt = now + AUDIO_MIX.reverb.swapFadeS;
        wet.gain.cancelScheduledValues(now);
        wet.gain.setValueAtTime(wet.gain.value, now);
        wet.gain.linearRampToValueAtTime(0, swapAt);
        // A silent one-frame source runs the swap on the context clock, even after a suspension.
        const marker = this.ctx.createBufferSource();
        marker.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        marker.connect(wet);
        marker.onended = () => {
            marker.disconnect();
            this.swapMarker = undefined;
            convolver.buffer = this.pendingImpulse ?? impulse;
            this.pendingImpulse = undefined;
            const at = this.ctx.currentTime;
            wet.gain.setValueAtTime(0, at);
            wet.gain.linearRampToValueAtTime(1, at + AUDIO_MIX.reverb.swapFadeS);
        };
        this.swapMarker = marker;
        marker.start(swapAt);
    }

    destroy(): void {
        for (const source of [this.subSource, this.swapMarker]) {
            if (!source) continue;
            source.onended = null;
            source.stop();
            source.disconnect();
        }
        this.master.disconnect();
        if (this.output !== this.master) this.output.disconnect();
        this.impulses.clear();
    }

    private createLimiter(): DynamicsCompressorNode | undefined {
        try {
            const node = this.ctx.createDynamicsCompressor?.();
            if (!node) return;
            const { thresholdDb, ratio, kneeDb, attackS, releaseS } = AUDIO_MIX.limiter;
            node.threshold.value = thresholdDb;
            node.ratio.value = ratio;
            node.knee.value = kneeDb;
            node.attack.value = attackS;
            node.release.value = releaseS;
            return node;
        } catch {
            return undefined;
        }
    }

    private createReverb(sfx: GainNode): AudioNode | undefined {
        try {
            const node = this.ctx.createConvolver?.();
            if (!node) return;
            node.normalize = false;
            const wet = this.ctx.createGain();
            node.connect(wet);
            wet.connect(sfx);
            this.convolver = node;
            this.wetOutput = wet;
            if (typeof this.ctx.createBiquadFilter !== 'function') return node;
            const input = highpass(this.ctx, AUDIO_MIX.reverb.sendHighpassHz);
            input.connect(node);
            return input;
        } catch {
            return undefined;
        }
    }
}
