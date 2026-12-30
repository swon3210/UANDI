// Types
export type {
  CashbookEntry,
  NewCashbookEntry,
  CashbookEntryType,
  EntryCategorySource,
  CashbookCategory,
  CategoryGroup,
  CategorySubGroup,
  RecurringSchedule,
  RecurringScheduleKind,
  CashbookPrediction,
  PredictionStatus,
  PredictionSource,
  EntrySplitGroup,
  EntrySplitPart,
} from './types';

// Services
export {
  getMonthlyEntries,
  getEntriesInRange,
  getLatestEntryDate,
  addEntry,
  addEntries,
  addEntriesReturningIds,
  getEntry,
  updateEntry,
  deleteEntry,
  countEntriesByCategory,
  bulkUpdateEntriesCategory,
  splitEntry,
  validateSplitParts,
} from './services/cashbook';
export type { SplitEntryErrorCode } from './services/cashbook';
export {
  getCategories,
  addCategory,
  updateCategory,
  deleteCategory,
  initDefaultCategories,
  CashbookCategoryError,
} from './services/cashbook-categories';
export type { CashbookCategoryErrorCode } from './services/cashbook-categories';
export {
  getPredictionsInRange,
  getActivePredictions,
  addPrediction,
  updatePrediction,
  deletePrediction,
  getPredictionByRecurrenceKey,
} from './services/predictions';

// Constants
export type { DefaultCategory } from './constants/default-categories';
export {
  CATEGORY_COLOR_PALETTE,
  FALLBACK_CATEGORY_COLOR,
  categoryColorKey,
  buildCategoryColorMap,
  getCategoryColor,
  shadeColor,
  distinctColors,
} from './constants/category-colors';
export {
  DEFAULT_CATEGORIES,
  getDefaultCategories,
  SUB_GROUP_LABELS,
  SUB_GROUP_SHORT_LABELS,
  GROUP_LABELS,
  SUB_GROUPS_BY_GROUP,
  RECURRENCE_SUBGROUPS,
  recurrenceSubGroupFor,
  COLOR_PRESETS,
} from './constants/default-categories';

// Utils
export { formatCurrency, formatAmount, toWonAmount } from './utils/currency';
export {
  CURRENCIES,
  DEFAULT_CURRENCY,
  isCurrencyCode,
  currencyExponent,
  currencySymbol,
  currencyName,
  roundMinor,
  toMinorUnits,
  fromMinorUnits,
  formatMoney,
  formatSignedMoney,
  formatMoneyCompact,
  type CurrencyCode,
  type MoneyLocale,
  type MoneyFormatOptions,
} from './utils/money';
export { savingCategoryNames, isSavingEntry, sumEntryFlows, type EntryFlows } from './utils/saving';
export {
  hasInvalidRecurrence,
  planInvalidRecurrenceCleanup,
  type RecurrenceCleanupCategory,
} from './utils/recurrence-cleanup';
export {
  occurrenceDateInMonth,
  shouldFireOn,
  formatRecurrence,
  KO_RECURRENCE_LABELS,
  type RecurrenceLabels,
  WEEK_LABELS,
  WEEKDAY_LABELS,
} from './utils/recurrence';
export {
  DEFAULT_MONTH_START,
  MAX_MONTH_START_DAY,
  parseMonthStart,
  isCalendarMonthStart,
  monthPeriodRange,
  monthPeriodOf,
  type MonthStart,
  type MonthRule,
  type MonthPeriod,
} from './utils/month-period';
