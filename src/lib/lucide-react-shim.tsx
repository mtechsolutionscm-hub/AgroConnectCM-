// Font Awesome-backed shim replacing lucide-react imports across the app.
// Each exported icon renders an <i> element with a Font Awesome class,
// preserving the Lucide component API (className, size, ...rest).
import * as React from "react";

export type LucideIcon = React.FC<LucideProps>;

export interface LucideProps extends Omit<React.HTMLAttributes<HTMLElement>, "children"> {
  size?: number | string;
  strokeWidth?: number;
  color?: string;
  absoluteStrokeWidth?: boolean;
}

function makeIcon(faClass: string, extra?: string): LucideIcon {
  const Icon: LucideIcon = ({ size, className, style, color, strokeWidth, absoluteStrokeWidth, ...rest }) => {
    const s = typeof size === "number" ? `${size}px` : size;
    return (
      <i
        {...rest}
        aria-hidden={rest["aria-label"] ? undefined : true}
        className={[faClass, extra, className].filter(Boolean).join(" ")}
        style={{
          fontSize: s,
          width: s,
          height: s,
          color: color ?? undefined,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 1,
          ...style,
        }}
      />
    );
  };
  Icon.displayName = faClass;
  return Icon;
}

// Mapping Lucide names → Font Awesome Free solid icons
export const AlertCircle = makeIcon("fa-solid fa-circle-exclamation");
export const AlertTriangle = makeIcon("fa-solid fa-triangle-exclamation");
export const ArrowLeft = makeIcon("fa-solid fa-arrow-left");
export const ArrowRight = makeIcon("fa-solid fa-arrow-right");
export const ArrowDownLeft = makeIcon("fa-solid fa-arrow-down-long fa-rotate-by", "fa-rotate-45");
export const ArrowUpRight = makeIcon("fa-solid fa-arrow-up-right-from-square");
export const ArrowLeftRight = makeIcon("fa-solid fa-right-left");
export const Bell = makeIcon("fa-solid fa-bell");
export const PiggyBank = makeIcon("fa-solid fa-piggy-bank");
export const Briefcase = makeIcon("fa-solid fa-briefcase");
export const Building2 = makeIcon("fa-solid fa-building");
export const Calculator = makeIcon("fa-solid fa-calculator");
export const Check = makeIcon("fa-solid fa-check");
export const CheckCircle2 = makeIcon("fa-solid fa-circle-check");
export const ChevronDown = makeIcon("fa-solid fa-chevron-down");
export const ChevronDownIcon = ChevronDown;
export const ChevronLeft = makeIcon("fa-solid fa-chevron-left");
export const ChevronLeftIcon = ChevronLeft;
export const ChevronRight = makeIcon("fa-solid fa-chevron-right");
export const ChevronRightIcon = ChevronRight;
export const ChevronUp = makeIcon("fa-solid fa-chevron-up");
export const Circle = makeIcon("fa-solid fa-circle");
export const Clock = makeIcon("fa-solid fa-clock");
export const CloudRain = makeIcon("fa-solid fa-cloud-rain");
export const Copy = makeIcon("fa-solid fa-copy");
export const Database = makeIcon("fa-solid fa-database");
export const ExternalLink = makeIcon("fa-solid fa-arrow-up-right-from-square");
export const Factory = makeIcon("fa-solid fa-industry");
export const FileText = makeIcon("fa-solid fa-file-lines");

export const GraduationCap = makeIcon("fa-solid fa-graduation-cap");
export const GripVertical = makeIcon("fa-solid fa-grip-vertical");
export const HandCoins = makeIcon("fa-solid fa-hand-holding-dollar");
export const History = makeIcon("fa-solid fa-clock-rotate-left");
export const ImageIcon = makeIcon("fa-solid fa-image");
export const Image = ImageIcon;
export const KeyRound = makeIcon("fa-solid fa-key");
export const CreditCard = makeIcon("fa-solid fa-credit-card");
export const Banknote = makeIcon("fa-solid fa-money-bill-wave");
export const CalendarClock = makeIcon("fa-solid fa-calendar-days");
export const CalendarDays = makeIcon("fa-solid fa-calendar-days");
export const Newspaper = makeIcon("fa-solid fa-newspaper");
export const Download = makeIcon("fa-solid fa-download");
export const Share2 = makeIcon("fa-solid fa-share-nodes");
export const LayoutDashboard = makeIcon("fa-solid fa-table-columns");
export const Layers = makeIcon("fa-solid fa-layer-group");
export const Leaf = makeIcon("fa-solid fa-leaf");
export const Loader2 = makeIcon("fa-solid fa-spinner", "fa-spin");
export const LogIn = makeIcon("fa-solid fa-right-to-bracket");
export const LogOut = makeIcon("fa-solid fa-right-from-bracket");
export const MapPin = makeIcon("fa-solid fa-location-dot");
export const Minus = makeIcon("fa-solid fa-minus");
export const MoreHorizontal = makeIcon("fa-solid fa-ellipsis");
export const Navigation = makeIcon("fa-solid fa-location-arrow");
export const Package = makeIcon("fa-solid fa-box");
export const Bot = makeIcon("fa-solid fa-robot");
export const CloudSun = makeIcon("fa-solid fa-cloud-sun");
export const PanelLeft = makeIcon("fa-solid fa-bars");
export const PanelLeftClose = makeIcon("fa-solid fa-angles-left");
export const PanelLeftOpen = makeIcon("fa-solid fa-angles-right");
export const Pencil = makeIcon("fa-solid fa-pen");
export const Percent = makeIcon("fa-solid fa-percent");
export const Plus = makeIcon("fa-solid fa-plus");
export const PlayCircle = makeIcon("fa-solid fa-circle-play");
export const Printer = makeIcon("fa-solid fa-print");
export const Paperclip = makeIcon("fa-solid fa-paperclip");
export const Mic = makeIcon("fa-solid fa-microphone");
export const Square = makeIcon("fa-solid fa-stop");
export const QrCode = makeIcon("fa-solid fa-qrcode");
export const Radio = makeIcon("fa-solid fa-tower-broadcast");
export const RefreshCw = makeIcon("fa-solid fa-arrows-rotate");
export const Repeat = makeIcon("fa-solid fa-repeat");
export const Save = makeIcon("fa-solid fa-floppy-disk");
export const Search = makeIcon("fa-solid fa-magnifying-glass");
export const Send = makeIcon("fa-solid fa-paper-plane");
export const Settings2 = makeIcon("fa-solid fa-sliders");
export const Shield = makeIcon("fa-solid fa-shield");
export const ShieldAlert = makeIcon("fa-solid fa-shield-halved");
export const ShieldCheck = makeIcon("fa-solid fa-shield-halved");
export const ShoppingBasket = makeIcon("fa-solid fa-basket-shopping");
export const ShoppingCart = makeIcon("fa-solid fa-cart-shopping");
export const UserMinus = makeIcon("fa-solid fa-user-minus");
export const UserPlus = makeIcon("fa-solid fa-user-plus");
export const UserCog = makeIcon("fa-solid fa-user-gear");
export const UserCheck = makeIcon("fa-solid fa-user-check");
export const LifeBuoy = makeIcon("fa-solid fa-life-ring");
export const MessageCircle = makeIcon("fa-solid fa-message");
export const Mail = makeIcon("fa-solid fa-envelope");
export const Phone = makeIcon("fa-solid fa-phone");
export const Smartphone = makeIcon("fa-solid fa-mobile-screen");
export const Sparkles = makeIcon("fa-solid fa-wand-magic-sparkles");
export const Sprout = makeIcon("fa-solid fa-seedling");
export const Star = makeIcon("fa-solid fa-star");
export const Trash2 = makeIcon("fa-solid fa-trash");
export const TrendingDown = makeIcon("fa-solid fa-arrow-trend-down");
export const TrendingUp = makeIcon("fa-solid fa-arrow-trend-up");
export const Truck = makeIcon("fa-solid fa-truck");
export const Upload = makeIcon("fa-solid fa-upload");
export const User = makeIcon("fa-solid fa-user");
export const Users = makeIcon("fa-solid fa-users");
export const Wallet = makeIcon("fa-solid fa-wallet");
export const X = makeIcon("fa-solid fa-xmark");
export const XCircle = makeIcon("fa-solid fa-circle-xmark");
export const Zap = makeIcon("fa-solid fa-bolt");
export const RotateCcw = makeIcon("fa-solid fa-rotate-left");
export const Eye = makeIcon("fa-solid fa-eye");
export const Link2 = makeIcon("fa-solid fa-link");
export const MapPinned = makeIcon("fa-solid fa-map-location-dot");
export const Headphones = makeIcon("fa-solid fa-headphones");
export const Settings = makeIcon("fa-solid fa-gear");
export const Scale = makeIcon("fa-solid fa-scale-balanced");
export const Beef = makeIcon("fa-solid fa-cow");
export const Menu = makeIcon("fa-solid fa-bars");
export const Store = makeIcon("fa-solid fa-store");
export const ClipboardCheck = makeIcon("fa-solid fa-clipboard-check");
export const Landmark = makeIcon("fa-solid fa-landmark");
export const Building = makeIcon("fa-solid fa-building-columns");
export const Power = makeIcon("fa-solid fa-power-off");
export const UserIcon = makeIcon("fa-solid fa-user");

export const Tractor = makeIcon("fa-solid fa-tractor");
export const Wrench = makeIcon("fa-solid fa-screwdriver-wrench");
export const Heart = makeIcon("fa-solid fa-heart");
