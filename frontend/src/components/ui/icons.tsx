import type { CSSProperties, MouseEventHandler } from 'react';
import {
  AppWindow,
  ArrowClockwise,
  ArrowLeft,
  ArrowSquareOut,
  Bell,
  Check,
  CheckCircle,
  Clock,
  Cloud,
  Code,
  Copy,
  Database,
  DownloadSimple,
  Eye,
  FileText,
  FloppyDisk,
  Folder,
  Funnel,
  Gauge,
  GearSix,
  Info,
  Link,
  ListDashes,
  Lock,
  MagnifyingGlass,
  EnvelopeSimple,
  PauseCircle,
  PencilSimple,
  PlayCircle,
  Plus,
  RocketLaunch,
  ShareNetwork,
  ShieldCheck,
  SidebarSimple,
  SignOut,
  SquaresFour,
  StopCircle,
  Tag,
  Trash,
  TrendUp,
  User,
  Wrench,
  X,
  XCircle,
} from '@phosphor-icons/react';
import type { Icon as PhosphorIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/utils';

type IconProps = {
  className?: string;
  style?: CSSProperties;
  onClick?: MouseEventHandler<SVGSVGElement>;
  spin?: boolean;
};

function icon(Component: PhosphorIcon, extraClassName?: string, weight: 'regular' | 'bold' | 'fill' = 'bold') {
  return function Icon({ className, style, onClick, spin }: IconProps) {
    const size = typeof style?.fontSize === 'number' ? style.fontSize : undefined;
    return (
      <Component
        className={cn('inline-block h-3.5 w-3.5 align-[-0.125em]', extraClassName, spin && 'animate-spin', className)}
        size={size}
        weight={weight}
        style={style}
        onClick={onClick}
      />
    );
  };
}

export const AimOutlined = icon(Link);
export const AppstoreOutlined = icon(SquaresFour);
export const ArrowLeftOutlined = icon(ArrowLeft);
export const AuditOutlined = icon(ShieldCheck);
export const BellOutlined = icon(Bell);
export const CheckCircleOutlined = icon(CheckCircle);
export const CheckOutlined = icon(Check);
export const ClockCircleOutlined = icon(Clock);
export const CloseCircleOutlined = icon(XCircle);
export const CloseOutlined = icon(X);
export const CloudOutlined = icon(Cloud);
export const CloudServerOutlined = icon(Cloud);
export const CodeOutlined = icon(Code);
export const CopyOutlined = icon(Copy);
export const DashboardOutlined = icon(Gauge);
export const DatabaseOutlined = icon(Database);
export const DeleteOutlined = icon(Trash);
export const DownloadOutlined = icon(DownloadSimple);
export const EditOutlined = icon(PencilSimple);
export const ExportOutlined = icon(ArrowSquareOut);
export const EyeOutlined = icon(Eye);
export const FileTextOutlined = icon(FileText);
export const FilterOutlined = icon(Funnel);
export const FolderOutlined = icon(Folder);
export const HistoryOutlined = icon(Clock);
export const InfoCircleOutlined = icon(Info);
export const LineChartOutlined = icon(TrendUp);
export const LinkOutlined = icon(Link);
export const LoadingOutlined = icon(ArrowClockwise, 'animate-spin');
export const LockOutlined = icon(Lock);
export const LogoutOutlined = icon(SignOut);
export const MailOutlined = icon(EnvelopeSimple);
export const MenuFoldOutlined = icon(SidebarSimple);
export const MenuUnfoldOutlined = icon(SidebarSimple);
export const MoreOutlined = icon(ListDashes);
export const NotificationOutlined = icon(Bell);
export const PauseCircleOutlined = icon(PauseCircle);
export const PlayCircleOutlined = icon(PlayCircle);
export const PlusOutlined = icon(Plus);
export const ReloadOutlined = icon(ArrowClockwise);
export const RocketOutlined = icon(RocketLaunch);
export const SafetyOutlined = icon(ShieldCheck);
export const SaveOutlined = icon(FloppyDisk);
export const SearchOutlined = icon(MagnifyingGlass);
export const SettingOutlined = icon(GearSix);
export const ShareAltOutlined = icon(ShareNetwork);
export const ShrinkOutlined = icon(ListDashes);
export const StopOutlined = icon(StopCircle);
export const SyncOutlined = icon(ArrowClockwise);
export const TagOutlined = icon(Tag);
export const ToolOutlined = icon(Wrench);
export const UserOutlined = icon(User);
export const WarningOutlined = icon(Info);
export const AppWindowOutlined = icon(AppWindow);
