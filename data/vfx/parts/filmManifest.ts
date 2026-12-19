/**
 * 奧義連續圖的清單（零件 kind 'film'）。由 tools/assets/vfx-film/bake.mjs 產生，不手改；配方在同資料夾的 recipes.mjs。
 * width／height／anchorY：世界像素外框與地面中心；frames／cols／fw／fh：影格排法；
 * opacity：平均不透明度；pre／post：命中前後各播幾秒。
 */
export const VFX_FILMS = {
    "mb_u1": {"width":360,"height":354,"anchorY":246.9,"frames":24,"cols":5,"fw":288,"fh":283,"opacity":0.55,"pre":2.4,"post":0.4},
    "mb_u2": {"width":380,"height":324,"anchorY":246,"frames":24,"cols":5,"fw":288,"fh":246,"opacity":0.47,"pre":1.4,"post":0.7},
    "mb_u3": {"width":300,"height":210.2,"anchorY":158.3,"frames":24,"cols":5,"fw":288,"fh":202,"opacity":0.91,"pre":1.35,"post":0.95},
    "mb_u4": {"width":300,"height":292.7,"anchorY":245.1,"frames":24,"cols":5,"fw":288,"fh":281,"opacity":0.49,"pre":0.8,"post":1.4},
    "mr_u1": {"width":400,"height":408.5,"anchorY":310.6,"frames":24,"cols":5,"fw":282,"fh":288,"opacity":0.71,"pre":1.3,"post":1},
    "mr_u3": {"width":310,"height":263.9,"anchorY":185.8,"frames":24,"cols":5,"fw":288,"fh":245,"opacity":0.65,"pre":1.3,"post":1},
    "mr_u4": {"width":440,"height":369.6,"anchorY":294.8,"frames":24,"cols":5,"fw":288,"fh":242,"opacity":0.71,"pre":1,"post":1},
    "mr_u5": {"width":260,"height":252.9,"anchorY":196.2,"frames":24,"cols":5,"fw":288,"fh":280,"opacity":0.76,"pre":1.1,"post":0.9},
    "rb_u1": {"width":280,"height":251.2,"anchorY":185,"frames":24,"cols":5,"fw":288,"fh":258,"opacity":0.76,"pre":0.6,"post":1.1},
    "rb_u2": {"width":460,"height":351.5,"anchorY":266.6,"frames":24,"cols":5,"fw":288,"fh":220,"opacity":0.67,"pre":1,"post":1},
    "rb_u3": {"width":200,"height":206.8,"anchorY":182.5,"frames":24,"cols":5,"fw":279,"fh":288,"opacity":0.65,"pre":0.5,"post":0.8},
    "rb_u4": {"width":360,"height":292.7,"anchorY":210.7,"frames":24,"cols":5,"fw":288,"fh":234,"opacity":0.57,"pre":1.3,"post":0.9},
    "rb_u5": {"width":420,"height":211.6,"anchorY":169.3,"frames":24,"cols":4,"fw":288,"fh":145,"opacity":0.56,"pre":1,"post":0.8},
    "rr_u2": {"width":440,"height":322.2,"anchorY":240.8,"frames":24,"cols":5,"fw":288,"fh":211,"opacity":0.72,"pre":0.2,"post":1.2},
    "rr_u3": {"width":480,"height":354.2,"anchorY":275,"frames":24,"cols":5,"fw":288,"fh":213,"opacity":0.72,"pre":0.8,"post":1.1},
    "rr_u5": {"width":300,"height":278.9,"anchorY":201.1,"frames":24,"cols":5,"fw":288,"fh":268,"opacity":0.7,"pre":1,"post":1.1},
    "sb_u1": {"width":230,"height":179,"anchorY":155.1,"frames":24,"cols":5,"fw":288,"fh":224,"opacity":0.78,"pre":1.2,"post":1},
    "sb_u2": {"width":260,"height":369.6,"anchorY":325.8,"frames":24,"cols":6,"fw":203,"fh":288,"opacity":0.58,"pre":0.6,"post":1},
    "sb_u3": {"width":360,"height":344.9,"anchorY":249.6,"frames":24,"cols":5,"fw":288,"fh":276,"opacity":0.5,"pre":1.2,"post":0.8},
    "sb_u4": {"width":420,"height":312.7,"anchorY":217.8,"frames":24,"cols":5,"fw":288,"fh":214,"opacity":0.6,"pre":1.2,"post":1},
    "sb_u5": {"width":460,"height":353.3,"anchorY":320.1,"frames":24,"cols":5,"fw":288,"fh":221,"opacity":0.37,"pre":0.9,"post":1.3},
    "sr_u1": {"width":360,"height":282,"anchorY":193.8,"frames":24,"cols":5,"fw":288,"fh":226,"opacity":0.84,"pre":1.3,"post":0.9},
    "sr_u2": {"width":360,"height":347.7,"anchorY":250.8,"frames":24,"cols":5,"fw":288,"fh":278,"opacity":0.49,"pre":1.3,"post":0.8},
    "sr_u3": {"width":170,"height":223.1,"anchorY":194.8,"frames":24,"cols":6,"fw":219,"fh":288,"opacity":0.77,"pre":1.1,"post":1},
    "sr_u4": {"width":420,"height":346.2,"anchorY":270.7,"frames":24,"cols":5,"fw":288,"fh":237,"opacity":0.78,"pre":1.5,"post":1},
    "sr_u5": {"width":280,"height":194,"anchorY":167.7,"frames":24,"cols":5,"fw":288,"fh":200,"opacity":0.65,"pre":1.1,"post":0.9},
    "tb_u2": {"width":400,"height":430.4,"anchorY":323.2,"frames":24,"cols":6,"fw":268,"fh":288,"opacity":0.6,"pre":1.3,"post":0.9},
    "tb_u3": {"width":330,"height":320.9,"anchorY":264.7,"frames":24,"cols":5,"fw":288,"fh":280,"opacity":0.59,"pre":1.6,"post":0.8},
    "tb_u4": {"width":260,"height":514.2,"anchorY":448.2,"frames":24,"cols":7,"fw":146,"fh":288,"opacity":0.83,"pre":1.2,"post":0.7},
    "tb_u5": {"width":300,"height":253.1,"anchorY":178.1,"frames":24,"cols":5,"fw":288,"fh":243,"opacity":0.37,"pre":1.3,"post":0.9},
    "tr_u1": {"width":240,"height":212.3,"anchorY":162.2,"frames":24,"cols":5,"fw":288,"fh":255,"opacity":0.66,"pre":0.15,"post":0.8},
    "tr_u2": {"width":320,"height":280.9,"anchorY":224.7,"frames":24,"cols":5,"fw":288,"fh":253,"opacity":0.75,"pre":0.2,"post":1.1},
    "tr_u3": {"width":170,"height":168.6,"anchorY":143.1,"frames":24,"cols":5,"fw":288,"fh":286,"opacity":0.71,"pre":1.1,"post":1},
    "tr_u4": {"width":440,"height":323,"anchorY":218.4,"frames":24,"cols":5,"fw":288,"fh":211,"opacity":0.86,"pre":1.3,"post":0.8},
    "tr_u5": {"width":300,"height":292.6,"anchorY":248.4,"frames":24,"cols":5,"fw":288,"fh":281,"opacity":0.68,"pre":1,"post":1},
    "wb_u1": {"width":400,"height":272.4,"anchorY":231.5,"frames":24,"cols":5,"fw":288,"fh":196,"opacity":0.59,"pre":0.5,"post":0.9},
    "wb_u2": {"width":420,"height":468.6,"anchorY":350.6,"frames":24,"cols":6,"fw":258,"fh":288,"opacity":0.48,"pre":1.4,"post":0.7},
    "wb_u3": {"width":200,"height":224,"anchorY":173.6,"frames":24,"cols":6,"fw":257,"fh":288,"opacity":0.6,"pre":1.2,"post":0.8},
    "wb_u4": {"width":360,"height":302.6,"anchorY":187.8,"frames":24,"cols":5,"fw":288,"fh":242,"opacity":0.81,"pre":0.6,"post":1.2},
    "wr_u1": {"width":260,"height":560.3,"anchorY":446,"frames":24,"cols":8,"fw":134,"fh":288,"opacity":0.64,"pre":0.5,"post":1.1},
    "wr_u2": {"width":300,"height":400.8,"anchorY":346.9,"frames":24,"cols":6,"fw":216,"fh":288,"opacity":0.78,"pre":0.7,"post":1.5},
    "wr_u3": {"width":240,"height":158.9,"anchorY":150.9,"frames":24,"cols":4,"fw":288,"fh":191,"opacity":0.81,"pre":1.2,"post":1},
    "wr_u4": {"width":360,"height":416.7,"anchorY":321.7,"frames":24,"cols":6,"fw":249,"fh":288,"opacity":0.65,"pre":1,"post":1.2},
    "wr_u5": {"width":340,"height":267.6,"anchorY":227.2,"frames":24,"cols":5,"fw":288,"fh":227,"opacity":0.75,"pre":0.15,"post":1.1}
} as const;

export type VFXFilmId = keyof typeof VFX_FILMS;
