// 3D 的畫面加料（鏡頭拉近、移軸、飄落、網點）12-09 起預設開。拿像素判斷或取樣的 3D 工具要量的是地形與色調本身，
// 所以網址接上這串把加料關掉；色調曲線（tonecurve）不關，它是出貨畫面的一部分。
// 鍵和關的值的正本是 constants/displayOptions.ts（camClose、tiltShift、ambientFall、halftone），
// tests/DisplayOptions.test.ts 檢查兩邊一致。
export const R3D_EXTRAS_OFF_KEYS = ['cam', 'tilt', 'fall', 'dots'];
export const R3D_EXTRAS_OFF = R3D_EXTRAS_OFF_KEYS.map((k) => `${k}=0`).join('&');
