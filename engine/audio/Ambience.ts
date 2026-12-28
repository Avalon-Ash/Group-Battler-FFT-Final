import { AUDIO_AMBIENCE, AUDIO_ENGINE_PARAM } from '../../constants';
import { battleGain, dbGain } from './cueLevel';

interface Bed { file: string; source: AudioBufferSourceNode; gain: GainNode }

/** 地圖的環境音：一張圖一條循環，換圖時交叉淡化。解碼後的資料只留正在播的那一條（drop 丟掉其他的）。 */
export class Ambience {
    private wanted?: string;
    private bed?: Bed;

    constructor(
        private readonly ctx: BaseAudioContext,
        private readonly output: AudioNode,
        private readonly load: (file: string) => Promise<AudioBuffer | null>,
        private readonly drop: (file: string) => void,
    ) {}

    async set(file: string | undefined): Promise<void> {
        if (file === this.wanted) return;
        this.wanted = file;
        const buffer = file ? await this.load(file) : null;
        if (this.wanted !== file) {
            if (file && file !== this.bed?.file) this.drop(file);
            return;
        }
        this.fadeOut();
        if (!file) return;
        if (!buffer) {
            this.wanted = undefined;    // 沒載到：下次進這張圖再試
            return;
        }
        const now = this.ctx.currentTime;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(AUDIO_ENGINE_PARAM.SILENT_GAIN, now);
        gain.gain.linearRampToValueAtTime(battleGain(AUDIO_AMBIENCE.levelDb) / dbGain(AUDIO_AMBIENCE.fileDb), now + AUDIO_AMBIENCE.fadeS);
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        gain.connect(this.output);
        source.start(now);
        this.bed = { file, source, gain };
    }

    destroy(): void {
        this.wanted = undefined;
        this.bed?.source.stop();
        this.bed?.source.disconnect();
        this.bed = undefined;
    }

    private fadeOut(): void {
        const bed = this.bed;
        if (!bed) return;
        this.bed = undefined;
        const now = this.ctx.currentTime;
        bed.gain.gain.cancelScheduledValues(now);
        bed.gain.gain.setValueAtTime(bed.gain.gain.value, now);
        bed.gain.gain.linearRampToValueAtTime(AUDIO_ENGINE_PARAM.SILENT_GAIN, now + AUDIO_AMBIENCE.fadeS);
        bed.source.onended = () => {
            bed.source.disconnect();
            bed.gain.disconnect();
            bed.source.buffer = null;
            if (this.wanted !== bed.file) this.drop(bed.file);
        };
        bed.source.stop(now + AUDIO_AMBIENCE.fadeS);
    }
}
