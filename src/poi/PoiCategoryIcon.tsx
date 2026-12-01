import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Armchair,
  Banknote,
  BatteryCharging,
  BedDouble,
  Beer,
  Binoculars,
  Bird,
  Book,
  BookOpen,
  Box,
  Building2,
  Bus,
  Camera,
  Car,
  CarFront,
  CircleDashed,
  CircleDot,
  Coffee,
  Coins,
  Compass,
  Cone,
  Container,
  Cpu,
  CreditCard,
  Crosshair,
  Crown,
  Disc,
  Drama,
  Dribbble,
  Droplets,
  Dumbbell,
  FileText,
  Fish,
  Flag,
  FlagTriangleRight,
  Flame,
  FlaskConical,
  Flower2,
  Fuel,
  Gamepad2,
  Gauge,
  Gem,
  HelpCircle,
  KeyRound,
  Landmark,
  Layers,
  Lock,
  MapPin,
  Mountain,
  Music,
  Orbit,
  Package,
  PaintBucket,
  Palette,
  PenTool,
  Plane,
  Radio,
  Refrigerator,
  RockingChair,
  Route,
  Sandwich,
  Scale,
  Scissors,
  ShieldAlert,
  Shirt,
  ShoppingBag,
  Signpost,
  Skull,
  Sparkles,
  SprayCan,
  Store,
  Swords,
  Tag,
  Target,
  Timer,
  TrainFront,
  TreePalm,
  Trophy,
  Truck,
  Tv,
  Utensils,
  Vault,
  Wallet,
  Warehouse,
  Watch,
  Waves,
  Wind,
  Wine,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  'alert-triangle': AlertTriangle,
  anchor: Anchor,
  armchair: Armchair,
  banknote: Banknote,
  'battery-charging': BatteryCharging,
  'bed-double': BedDouble,
  beer: Beer,
  binoculars: Binoculars,
  bird: Bird,
  book: Book,
  'book-open': BookOpen,
  box: Box,
  'building-2': Building2,
  bus: Bus,
  camera: Camera,
  car: Car,
  'car-front': CarFront,
  'circle-dashed': CircleDashed,
  'circle-dot': CircleDot,
  coffee: Coffee,
  coins: Coins,
  compass: Compass,
  cone: Cone,
  container: Container,
  cpu: Cpu,
  'credit-card': CreditCard,
  crosshair: Crosshair,
  crown: Crown,
  disc: Disc,
  drama: Drama,
  dribbble: Dribbble,
  droplets: Droplets,
  dumbbell: Dumbbell,
  'file-text': FileText,
  fish: Fish,
  flag: Flag,
  'flag-triangle-right': FlagTriangleRight,
  flame: Flame,
  'flask-conical': FlaskConical,
  'flower-2': Flower2,
  fuel: Fuel,
  'gamepad-2': Gamepad2,
  gauge: Gauge,
  gem: Gem,
  'help-circle': HelpCircle,
  'key-round': KeyRound,
  landmark: Landmark,
  layers: Layers,
  lock: Lock,
  'map-pin': MapPin,
  mountain: Mountain,
  music: Music,
  orbit: Orbit,
  package: Package,
  'paint-bucket': PaintBucket,
  palette: Palette,
  'pen-tool': PenTool,
  plane: Plane,
  radio: Radio,
  refrigerator: Refrigerator,
  'rocking-chair': RockingChair,
  route: Route,
  sandwich: Sandwich,
  scale: Scale,
  scissors: Scissors,
  'shield-alert': ShieldAlert,
  shirt: Shirt,
  'shopping-bag': ShoppingBag,
  signpost: Signpost,
  skull: Skull,
  sparkles: Sparkles,
  'spray-can': SprayCan,
  store: Store,
  swords: Swords,
  tag: Tag,
  target: Target,
  timer: Timer,
  'train-front': TrainFront,
  'tree-palm': TreePalm,
  trophy: Trophy,
  truck: Truck,
  tv: Tv,
  utensils: Utensils,
  vault: Vault,
  wallet: Wallet,
  warehouse: Warehouse,
  watch: Watch,
  waves: Waves,
  wind: Wind,
  wine: Wine,
  wrench: Wrench,
  zap: Zap,
};

export function isFullColorPoiIcon(iconImage?: string): boolean {
  if (!iconImage) return false;
  const lower = iconImage.toLowerCase();
  return lower.includes('/mapgenie-icons/') || lower.endsWith('.webp');
}

export interface PoiCategoryIconProps {
  icon: string;
  iconImage?: string;
  className?: string;
  strokeWidth?: number;
}

export function PoiCategoryIcon({
  icon,
  iconImage,
  className = 'h-4 w-4',
  strokeWidth = 1.85,
}: PoiCategoryIconProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [iconImage]);

  if (iconImage && !imgError) {
    return (
      <img
        src={iconImage}
        alt=""
        aria-hidden="true"
        draggable={false}
        onError={() => setImgError(true)}
        className={`${className} object-contain select-none`}
      />
    );
  }

  const IconComponent = ICON_MAP[icon] ?? HelpCircle;
  return (
    <IconComponent
      className={className}
      strokeWidth={strokeWidth}
      aria-hidden="true"
    />
  );
}
