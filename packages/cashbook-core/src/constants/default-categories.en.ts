import type { CategorySubGroup } from '../types';

/**
 * 영어로 시작한 커플의 기본 카테고리 문구 (docs/10-i18n.md 「기본 카테고리」).
 * 한국어 원본(DEFAULT_CATEGORIES)과 `subGroup` + `sortOrder` 로 짝을 맞춘다 — 아이콘·색·순서는 원본을 그대로 쓴다.
 * 원본에 카테고리를 추가하면 여기에도 같은 위치로 추가한다(빠지면 한국어 이름이 그대로 깔린다).
 */
export type DefaultCategoryText = {
  name: string;
  description: string;
  examples: string[];
};

export const DEFAULT_CATEGORY_TEXT_EN: Record<CategorySubGroup, DefaultCategoryText[]> = {
  regular_income: [
    {
      name: 'Salary',
      description: 'Pay that comes in every month',
      examples: ['salary', 'paycheck'],
    },
    {
      name: 'Bonus',
      description: 'Quarterly, half-year, year-end or holiday bonuses',
      examples: ['quarterly bonus', 'holiday bonus', 'year-end bonus'],
    },
  ],
  irregular_income: [
    {
      name: 'Incentive',
      description: 'Performance incentives, unused leave payouts',
      examples: ['performance bonus', 'leave payout'],
    },
    {
      name: 'Side income',
      description: 'Freelance, contract or teaching income outside your main job',
      examples: ['freelance', 'contract work', 'tutoring'],
    },
    {
      name: 'Resale',
      description: 'Money from selling used items',
      examples: ['marketplace', 'eBay'],
    },
  ],
  fixed_expense: [
    {
      name: 'Rent',
      description: 'Rent, mortgage and other housing costs',
      examples: ['rent', 'mortgage'],
    },
    {
      name: 'Loans & fees',
      description: 'Loan interest, card annual fees and similar',
      examples: ['loan interest', 'credit interest', 'card annual fee'],
    },
    {
      name: 'Insurance',
      description: 'Health, car, life and other regular premiums',
      examples: ['health insurance', 'car insurance', 'life insurance'],
    },
    {
      name: 'Utilities',
      description: 'Electricity, water, gas, internet and building fees',
      examples: ['electricity', 'water', 'gas', 'internet', 'maintenance fee'],
    },
    {
      name: 'Family events',
      description: 'Regular spending for holidays and family occasions',
      examples: ['holiday gifts', 'weddings', 'funerals'],
    },
  ],
  variable_common: [
    {
      name: 'Food',
      description: 'Groceries, dining out and delivery together',
      examples: ['groceries', 'dining out', 'delivery', 'supermarket', 'Costco'],
    },
    {
      name: 'Household',
      description: 'Household goods and supplies',
      examples: ['toilet paper', 'detergent', 'essentials'],
    },
    {
      name: 'Fashion',
      description: 'Clothes, shoes and accessories (shared)',
      examples: ['clothes', 'shoes', 'accessories'],
    },
    {
      name: 'Dates',
      description: 'Meals, cafes and outings together',
      examples: ['cafe', 'dessert', 'movie'],
    },
    {
      name: 'Health',
      description: 'Gym, workout gear and supplements (shared)',
      examples: ['gym', 'supplements'],
    },
    {
      name: 'Travel',
      description: 'Trip costs (stays, transport, tickets)',
      examples: ['hotel', 'flights', 'tickets'],
    },
    {
      name: 'Leisure',
      description: 'Movies, shows and exhibitions together',
      examples: ['concert', 'exhibition'],
    },
  ],
  variable_personal: [
    {
      name: 'Personal food',
      description: 'Your own lunch, snacks and meals alone',
      examples: ['lunch', 'snacks', 'convenience store'],
    },
    {
      name: 'Social',
      description: 'Work dinners and gatherings with coworkers',
      examples: ['team dinner', 'work gathering'],
    },
    {
      name: 'Friends',
      description: 'Plans with friends and their occasions',
      examples: ['hanging out', 'gifts for friends'],
    },
    {
      name: 'Medical',
      description: 'Your own doctor visits and medicine',
      examples: ['clinic', 'pharmacy'],
    },
    {
      name: 'Transport',
      description: 'Commuting and taxis',
      examples: ['subway', 'bus', 'taxi', 'gas'],
    },
    {
      name: 'Family',
      description: 'Allowances and gifts for parents and in-laws',
      examples: ['parents allowance', 'family gifts'],
    },
    {
      name: 'Learning',
      description: 'Books, online courses and certifications',
      examples: ['books', 'online course', 'certification'],
    },
    {
      name: 'Shopping',
      description: 'Personal spending',
      examples: ['shopping', 'hobby supplies'],
    },
    {
      name: 'Personal leisure',
      description: 'Personal hobbies, games and subscriptions',
      examples: ['games', 'hobbies', 'subscriptions'],
    },
  ],
  saving: [
    {
      name: 'Savings',
      description: 'Money put into savings accounts and deposits',
      examples: ['savings account', 'deposit', 'emergency fund'],
    },
    {
      name: 'Investments',
      description: 'Stocks, ETFs and pension contributions you buy',
      examples: ['stocks', 'ETF', 'pension'],
    },
  ],
};
