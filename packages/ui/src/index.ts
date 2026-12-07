// 유틸리티
export { cn } from './lib/utils';

// 브랜드
export { Logo } from './Logo';
export type { LogoProps, LogoVariant } from './Logo';

// 커스텀 컴포넌트
export { Header } from './custom/Header';
export { EmptyState } from './custom/EmptyState';
export { FullScreenSpinner } from './custom/FullScreenSpinner';
export { MascotLoader } from './custom/MascotLoader';
export type { MascotLoaderProps } from './custom/MascotLoader';
export { MascotState } from './custom/MascotState';
export type { MascotStateProps } from './custom/MascotState';
export { AppSidebar } from './custom/AppSidebar';
export type {
  Space,
  SidebarNavItem,
  SidebarSection,
  SidebarLinkProps,
  AppSidebarProps,
} from './custom/AppSidebar';
export { Fab } from './custom/Fab';
export type { FabProps } from './custom/Fab';

// 커뮤니티 카드 (프레젠테이션 전용 — 도메인 타입과 디커플)
export { PostAuthor } from './custom/community/PostAuthor';
export type { PostAuthorProps } from './custom/community/PostAuthor';
export { UserPostCard } from './custom/community/UserPostCard';
export type { UserPostCardProps } from './custom/community/UserPostCard';
export { LinkPostCard } from './custom/community/LinkPostCard';
export type { LinkPostCardProps } from './custom/community/LinkPostCard';
export { CommunityPostCard } from './custom/community/CommunityPostCard';
export type { CommunityPostCardProps } from './custom/community/CommunityPostCard';
export {
  CommunityComposer,
  COMMUNITY_COMPOSER_MAX_BODY,
  COMMUNITY_COMPOSER_MAX_IMAGE_BYTES,
} from './custom/community/CommunityComposer';
export type {
  CommunityComposerProps,
  CommunityComposerSubmit,
} from './custom/community/CommunityComposer';
export { ReportMenu } from './custom/community/ReportMenu';
export type { ReportMenuProps } from './custom/community/ReportMenu';
export { ReportDialog } from './custom/community/ReportDialog';
export type { ReportDialogProps, ReportReason } from './custom/community/ReportDialog';
export { SourceForm } from './custom/community/SourceForm';
export type { SourceFormProps, SourceFormSubmit } from './custom/community/SourceForm';
export { SourceListItem } from './custom/community/SourceListItem';
export type { SourceListItemProps, SourceListItemSource } from './custom/community/SourceListItem';

// 재테크 자산 배분 (프레젠테이션 전용 — 도메인 타입과 디커플)
export { AssetAllocationEditor } from './custom/outer/AssetAllocationEditor';
export type {
  AssetAllocationEditorProps,
  AssetAllocationValue,
  AssetAllocationBucket,
} from './custom/outer/AssetAllocationEditor';
export { AssetGrowthChart } from './custom/outer/AssetGrowthChart';
export type { AssetGrowthChartProps, AssetGrowthPoint } from './custom/outer/AssetGrowthChart';

// 가계부 입력 요청 "콕 찌르기" (프레젠테이션 전용 — 도메인 타입과 디커플)
export { NudgeComposer, NUDGE_MAX_MESSAGE } from './custom/inner/NudgeComposer';
export type { NudgeComposerProps } from './custom/inner/NudgeComposer';

// 대시보드 커플 카드 — 접속 상태 + 서로를 위한 한마디 (프레젠테이션 전용)
export { CoupleStatusCard, COUPLE_MESSAGE_MAX } from './custom/inner/CoupleStatusCard';
export type { CoupleStatusCardProps, CoupleStatusPerson } from './custom/inner/CoupleStatusCard';
export { CoupleMessageComposer } from './custom/inner/CoupleMessageComposer';
export type { CoupleMessageComposerProps } from './custom/inner/CoupleMessageComposer';
export { MoneyInput } from './custom/inner/MoneyInput';
export type { MoneyInputProps } from './custom/inner/MoneyInput';
export { CurrencyPickerSheet } from './custom/inner/CurrencyPickerSheet';
export type { CurrencyPickerSheetProps } from './custom/inner/CurrencyPickerSheet';

// AI 설정 — 가계부 프롬프트 맞춤화 (프레젠테이션 전용 — 도메인 디커플)
// A. 지출 분석 / B. 현금흐름 예측 / C. 거래 파싱 — 세 기능 섹션
export { AnalyzeSpendingPreferences } from './custom/settings/AnalyzeSpendingPreferences';
export type { AnalyzeSpendingPreferencesProps } from './custom/settings/AnalyzeSpendingPreferences';
export { CashflowPredictionPreferences } from './custom/settings/CashflowPredictionPreferences';
export type { CashflowPredictionPreferencesProps } from './custom/settings/CashflowPredictionPreferences';
export { ParseEntriesPreferences } from './custom/settings/ParseEntriesPreferences';
export type { ParseEntriesPreferencesProps } from './custom/settings/ParseEntriesPreferences';
// 의견 보내기 — 피드백·버그 제보 폼 (docs/pages/07-feedback.md)
export {
  FeedbackForm,
  FEEDBACK_MIN_CONTENT,
  FEEDBACK_MAX_CONTENT,
  FEEDBACK_MAX_SCREENSHOT_BYTES,
  FEEDBACK_MAX_SCREENSHOTS,
} from './custom/settings/FeedbackForm';
export type { FeedbackFormProps, FeedbackFormSubmit } from './custom/settings/FeedbackForm';
export {
  FeedbackTypeSelector,
  FEEDBACK_TYPE_OPTIONS,
} from './custom/settings/FeedbackTypeSelector';
export {
  FeedbackResponseNotice,
  FEEDBACK_RESPONSE_NOTICE_IMAGE,
} from './custom/settings/FeedbackResponseNotice';
export type { FeedbackResponseNoticeProps } from './custom/settings/FeedbackResponseNotice';
export type {
  FeedbackType,
  FeedbackTypeSelectorProps,
} from './custom/settings/FeedbackTypeSelector';
export { ProfileAvatarUploader } from './custom/settings/ProfileAvatarUploader';
export type { ProfileAvatarUploaderProps } from './custom/settings/ProfileAvatarUploader';
// 계정 관리 — 이메일·로그인 수단 카드 (docs/04-auth-flow.md 「계정 관리 페이지」)
export { AccountInfoCard } from './custom/settings/AccountInfoCard';
export type {
  AccountInfoCardProps,
  AccountSignInProvider,
} from './custom/settings/AccountInfoCard';
export {
  AI_TONE_VALUES,
  AI_FOCUS_VALUES,
  AI_LENGTH_VALUES,
  AI_PREDICTION_STANCE_VALUES,
  MAX_CATEGORY_RULES,
  MAX_RULE_MATCH_LEN,
  MAX_TRANSFER_KEYWORDS,
  MAX_TRANSFER_KEYWORD_LEN,
  DEFAULT_ANALYZE_SPENDING,
  DEFAULT_CASHFLOW_PREDICTION,
  DEFAULT_PARSE_ENTRIES,
  DEFAULT_AI_PREFERENCES,
} from './custom/settings/aiPreferences';
export type {
  AiTone,
  AiFocus,
  AiLength,
  PredictionStance,
  AnalyzeSpendingPrefs,
  CashflowPredictionPrefs,
  ParseEntriesPrefs,
  CategoryRule,
  AiPreferences,
  AiPreferenceOption,
} from './custom/settings/aiPreferences';

// 가계부 결산 차트 (프레젠테이션 전용 — 도메인 타입과 디커플)
export { BudgetVsActualChart } from './custom/inner/BudgetVsActualChart';
export type {
  BudgetVsActualChartProps,
  BudgetVsActualPoint,
} from './custom/inner/BudgetVsActualChart';
export { IncomeExpensePieChart } from './custom/inner/IncomeExpensePieChart';
export type { IncomeExpensePieChartProps, PieSlice } from './custom/inner/IncomeExpensePieChart';
export { DailyCumulativeChart } from './custom/inner/DailyCumulativeChart';
export type {
  DailyCumulativeChartProps,
  DailyCumulativePoint,
} from './custom/inner/DailyCumulativeChart';

// shadcn 컴포넌트
export { Button, buttonVariants } from './components/button';
export type { ButtonProps } from './components/button';
export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from './components/input-otp';
export { Skeleton } from './components/skeleton';
export { Avatar, AvatarImage, AvatarFallback } from './components/avatar';
export { Tabs, TabsList, TabsTrigger, TabsContent } from './components/tabs';
export { Badge, badgeVariants } from './components/badge';
export type { BadgeProps } from './components/badge';
export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
} from './components/sheet';
export { Input } from './components/input';
export { Textarea } from './components/textarea';
export { Separator } from './components/separator';
export { Label } from './components/label';
export { Progress } from './components/progress';
export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
} from './components/select';
export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from './components/dropdown-menu';
export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from './components/dialog';
export {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  useFormField,
} from './components/form';
export { Popover, PopoverTrigger, PopoverContent } from './components/popover';
export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from './components/tooltip';
export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
} from './components/command';
export { Toaster } from './components/sonner';
export { RadioGroup, RadioGroupItem } from './components/radio-group';
export { Checkbox } from './components/checkbox';
export { Slider } from './components/slider';
export { Collapsible, CollapsibleTrigger, CollapsibleContent } from './components/collapsible';
export { Switch } from './components/switch';
export {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartLegend,
  ChartLegendContent,
  ChartStyle,
} from './components/chart';
export type { ChartConfig } from './components/chart';

// ── 온보딩 (docs/pages/01-onboarding.md) ──
export { OnboardingChoiceCard } from './custom/onboarding/OnboardingChoiceCard';
export type { OnboardingChoiceCardProps } from './custom/onboarding/OnboardingChoiceCard';
export { InviteCodePanel } from './custom/onboarding/InviteCodePanel';
export type { InviteCodePanelProps } from './custom/onboarding/InviteCodePanel';
export { InviteCodeHint } from './custom/onboarding/InviteCodeHint';
export type { InviteCodeHintProps, InviteCodeHintStatus } from './custom/onboarding/InviteCodeHint';
export { CoupleConnectedState } from './custom/onboarding/CoupleConnectedState';
export type { CoupleConnectedStateProps } from './custom/onboarding/CoupleConnectedState';
