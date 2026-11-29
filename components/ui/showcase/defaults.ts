
import { MATRIX_RAIN_COLORS } from '../../../constants';
import { MatrixConfig } from './types';

const DEFAULT_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" +
                      "αβγδεζηθικλμνξοπρστυφχψωΩΔΣΦΨ" + // Greek
                      "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン" + // Katakana
                      "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん" + // Hiragana
                      "戰機龍魔神界虚無光影雷風火土水氷剣盾弓矢兵将王帝聖邪鬼神愛憎生死"; // Kanji

export const DEFAULT_MATRIX_CONFIG: MatrixConfig = {
    enabled: false,
    direction: 'DOWN',
    speed: 1.0,
    fontSize: 16,
    spacing: 0,
    trailLength: 20,
    depthVariance: 0.5,   // Moderate depth by default
    streamGap: 0.2,       // Small gap by default
    volatility: 0.05,
    charSet: DEFAULT_CHARS,
    textColor: MATRIX_RAIN_COLORS.TEXT,
    headColor: MATRIX_RAIN_COLORS.HEAD,
    bgColor: MATRIX_RAIN_COLORS.BACKGROUND,
    bgOpacity: 0.5,
    textOpacity: 1.0
};
