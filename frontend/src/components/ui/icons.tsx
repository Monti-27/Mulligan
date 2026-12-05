import { useId } from "react";
import { LOGO } from "@/components/brand/logo-paths";
import {
  ArrowDown01Icon,
  ArrowDownRight01Icon,
  ArrowRight02Icon,
  ArrowUpRight01Icon,
  Award01Icon,
  Book02Icon,
  Cancel01Icon,
  ChartLineData02Icon,
  Clock01Icon,
  Coins01Icon,
  Copy01Icon,
  DashboardSquare01Icon,
  DropletIcon,
  HelpCircleIcon,
  InformationCircleIcon,
  Layers01Icon,
  Loading03Icon,
  Logout01Icon,
  MinusSignIcon,
  MaximizeScreenIcon,
  MinimizeScreenIcon,
  PercentCircleIcon,
  PieChartIcon,
  ChartCandlestickIcon,
  Search01Icon,
  Share08Icon,
  SidebarLeftIcon,
  Tick02Icon,
  Wallet01Icon,
  Activity01Icon,
  ArrowDataTransferHorizontalIcon,
  ChartUpIcon,
  ChartDownIcon,
  Invoice03Icon,
  Shield01Icon,
  Calendar03Icon,
  Home01Icon,
  ArrowLeft01Icon,
  FlashIcon,
  NewTwitterIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import type { ComponentProps } from "react";

/**
 * Hugeicons (stroke rounded), the outline set the references use. Each export keeps the
 * lucide-style API (className, strokeWidth, aria-*) so call sites stay one line.
 */
export type IconProps = Omit<ComponentProps<"svg">, "ref"> & { strokeWidth?: number; size?: number };
export type AppIcon = (props: IconProps) => React.JSX.Element;

function make(icon: IconSvgElement): AppIcon {
  function Icon({ strokeWidth = 1.6, size = 24, className, ...rest }: IconProps) {
    return <HugeiconsIcon icon={icon} size={size} strokeWidth={strokeWidth} className={className} {...(rest as object)} />;
  }
  return Icon;
}

export const ArrowDownRight = make(ArrowDownRight01Icon);
export const ArrowUpRight = make(ArrowUpRight01Icon);
export const ArrowRight = make(ArrowRight02Icon);
export const ChevronDown = make(ArrowDown01Icon);
export const BookOpen = make(Book02Icon);
export const ChartCandlestick = make(ChartCandlestickIcon);
export const ChartLine = make(ChartLineData02Icon);
export const Check = make(Tick02Icon);
export const Copy = make(Copy01Icon);
export const Droplet = make(DropletIcon);
export const Info = make(InformationCircleIcon);
export const Layers = make(Layers01Icon);
export const LoaderCircle = make(Loading03Icon);
export const LogOut = make(Logout01Icon);
export const Maximize = make(MaximizeScreenIcon);
export const Minimize = make(MinimizeScreenIcon);
export const Minus = make(MinusSignIcon);
export const Share2 = make(Share08Icon);
export const Trophy = make(Award01Icon);
/**
 * The mulligan action icon: the brand symbol in its small cut (first arch as an outline, second
 * solid), sized like the rest of the set. Takes the same className as any other icon.
 */
export function MulliganIcon({ className, ...props }: ComponentProps<"svg"> & { strokeWidth?: number }) {
  const id = useId();
  const { strokeWidth: _unused, ...rest } = props;
  void _unused;
  return (
    <svg viewBox="0 -24 192 192" fill="none" className={className} {...rest}>
      <clipPath id={id}>
        <path d={LOGO.archFirst} />
      </clipPath>
      <path d={LOGO.archFirst} stroke="currentColor" strokeWidth="36" clipPath={`url(#${id})`} />
      <path d={LOGO.archSecond} fill="currentColor" />
    </svg>
  );
}
export const X = make(Cancel01Icon);
/** The X (Twitter) logo. */
export const XLogo = make(NewTwitterIcon);
export const Dashboard = make(DashboardSquare01Icon);
export const Help = make(HelpCircleIcon);
export const Search = make(Search01Icon);
export const Sidebar = make(SidebarLeftIcon);
export const Wallet = make(Wallet01Icon);
export const Clock = make(Clock01Icon);
export const Coins = make(Coins01Icon);
export const Percent = make(PercentCircleIcon);
export const Pie = make(PieChartIcon);
export const Activity = make(Activity01Icon);
export const Transfer = make(ArrowDataTransferHorizontalIcon);
export const TrendUp = make(ChartUpIcon);
export const TrendDown = make(ChartDownIcon);
export const Invoice = make(Invoice03Icon);
export const Shield = make(Shield01Icon);
export const Calendar = make(Calendar03Icon);
export const Flash = make(FlashIcon);
export const Home = make(Home01Icon);
export const ChevronLeft = make(ArrowLeft01Icon);
