import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

export function Icon({
  icon,
  size = 16,
  className,
  label,
}: {
  icon: IconSvgElement;
  size?: 12 | 14 | 16 | 18 | 20 | 24;
  className?: string;
  label?: string;
}) {
  return (
    <HugeiconsIcon
      icon={icon}
      size={size}
      strokeWidth={1.5}
      color="currentColor"
      className={className}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}

export {
  Add01Icon,
  Alert02Icon,
  Analytics01Icon,
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  DashboardSquare01Icon,
  Database01Icon,
  GitForkIcon,
  GithubIcon,
  Invoice01Icon,
  Layers01Icon,
  Link01Icon,
  LinkSquare02Icon,
  Loading03Icon,
  Menu01Icon,
  Moon02Icon,
  RefreshIcon,
  SecurityCheckIcon,
  Shield01Icon,
  SidebarLeft01Icon,
  SidebarLeftIcon,
  StopCircleIcon,
  Sun03Icon,
  Tick02Icon,
  WorkflowSquare01Icon,
} from "@hugeicons/core-free-icons";
