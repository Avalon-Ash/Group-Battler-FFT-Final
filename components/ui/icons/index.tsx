import { Crown, Droplet, Heart, Lock, Gamepad2, Contrast, Focus, Grid3x3, GripVertical, Monitor, Moon, Palette, Snowflake,
    ArrowLeft, ArrowLeftRight, ArrowRight, Box, Check, ChevronDown, ChevronRight, Crosshair, Database, Diamond, Dices, Download, Eraser, Flag, FolderOpen, GitBranch, GitFork, HeartPulse, ListOrdered, Map as MapIcon, Maximize2, Menu, Minimize2, MousePointer2, PanelsTopLeft, Pause, Play, RotateCcw, Save, ScrollText, Search, Settings, Shield, SkipBack, SlidersHorizontal, Square, Swords, Trash2, TriangleAlert, Tv, Volume2, WandSparkles, X, Zap,
} from 'lucide-react';

/** 全專案透過鍵名使用圖示；鍵名不可改，換圖只改右邊。 */
export const Icons = {
    // --- TOOLS ---
    Select: MousePointer2,
    Deploy: Flag,
    Obstacle: Box,
    Delete: Trash2,
    Clear: Eraser,
    Settings,

    // --- ROLES ---
    RoleTank: Shield,
    RoleWarrior: Swords,
    RoleRanger: Crosshair,
    RoleMage: WandSparkles,
    RoleSupport: HeartPulse,

    // --- PLAYBACK ---
    Play,
    Pause,
    Stop: Square,
    Restart: RotateCcw,
    /** 主畫面入口在「模擬／PLAY」之間切換 */
    Swap: ArrowLeftRight,
    Rewind: SkipBack,
    Dice: Dices,
    Crown,
    Droplet,
    Heart,
    Lock,
    TV: Tv,

    // --- SYSTEM ---
    Close: X,
    Menu,
    /** 拖曳把手 */
    Grip: GripVertical,
    Expand: Maximize2,
    Minimize: Minimize2,
    /** 視窗版面 */
    Layout: PanelsTopLeft,
    Log: ScrollText,
    Database,
    Save,
    /** 匯出紀錄；存回放用 Save，兩個會並排出現 */
    Export: Download,
    Open: FolderOpen,
    Warning: TriangleAlert,

    // --- 展開箭頭、行為樹節點與其他介面圖示 ---
    ChevronDown,
    ChevronRight,
    Crosshair,
    BtSelector: GitFork,
    BtSequence: ListOrdered,
    BtCondition: Diamond,
    BtAction: Zap,
    Check,
    Search,
    Volume: Volume2,
    Map: MapIcon,
    Tree: GitBranch,
    Control: Gamepad2,
    // --- 畫面選項（constants/displayOptions.ts 的 icon 欄） ---
    Display: Monitor,
    LowLight: Moon,
    TiltShift: Focus,
    Particles: Snowflake,
    Halftone: Grid3x3,
    HueCurve: Contrast,
    FxTone: Palette,
    Options: SlidersHorizontal,
    DirectionLeft: ArrowLeft,
    DirectionRight: ArrowRight,
};
