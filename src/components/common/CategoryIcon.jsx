import {
  Cpu,
  Smartphone,
  Laptop,
  Shirt,
  User,
  Sparkles,
  Home,
  Droplets,
  Watch,
  Footprints,
  Zap,
  LayoutGrid,
  Tag,
  ShoppingBag,
  Headphones,
  Camera,
  Tv,
  Gamepad2,
} from 'lucide-react';

const ICON_MAP = {
  Cpu,
  Smartphone,
  Laptop,
  Shirt,
  User,
  Sparkles,
  Home,
  Droplets,
  Watch,
  Footprints,
  Zap,
  LayoutGrid,
  Tag,
  ShoppingBag,
  Headphones,
  Camera,
  Tv,
  Gamepad2,
};

export default function CategoryIcon({ name, size = 22 }) {
  const Icon = ICON_MAP[name] || LayoutGrid;
  return <Icon size={size} strokeWidth={1.75} />;
}
