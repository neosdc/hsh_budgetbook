export type TxType = 'expense' | 'income';

/** public.transactions 한 행 */
export interface Tx {
  id: string;
  type: TxType;
  /** 원 단위 양의 정수 */
  amount: number;
  /** YYYY-MM-DD */
  occurred_on: string;
  category: string;
  memo: string;
  /** 위치·사람(집 안 위치 이름 또는 가족 이름). 비어 있으면 정하지 않음. src/util/places.ts 참고 */
  place: string;
  /** 기록한 곳의 GPS 위도(WGS84). 넣지 않았으면 null이고, lng와 함께 비거나 함께 채워진다. */
  lat: number | null;
  /** 기록한 곳의 GPS 경도(WGS84) */
  lng: number | null;
  created_at: string;
}

/** 등록/수정 입력값 (user_id는 DB 기본값 auth.uid()로 채워진다) */
export interface TxInput {
  type: TxType;
  amount: number;
  occurred_on: string;
  category: string;
  memo: string;
  place: string;
  /** 생략하면 DB 기본값 null. 수정할 때 위치를 지우려면 null을 넘긴다. 반복 내역 자동 생성분은 생략한다. */
  lat?: number | null;
  lng?: number | null;
}

/** 사용자 정의 분류 한 행 (public.categories) */
export interface Category {
  id: string;
  type: TxType;
  name: string;
  sort_order: number;
}

/** 반복 내역 규칙 한 행 (public.recurring_rules). 매달 day_of_month일에 내역을 만든다. */
export interface RecurringRule {
  id: string;
  type: TxType;
  amount: number;
  category: string;
  memo: string;
  day_of_month: number;
  /** 만들어지는 내역에 그대로 들어가는 위치·사람 */
  place: string;
  start_date: string;
  end_date: string | null;
  /** 마지막으로 처리한 회차의 달(YYYY-MM-01) */
  generated_through: string | null;
}

/** 반복 내역 등록/수정 입력값 */
export type RecurringInput = Omit<RecurringRule, 'id' | 'generated_through'>;

/** 월 예산 한 행 (public.budgets). category가 빈 문자열이면 전체 지출 예산이다. */
export interface Budget {
  id: string;
  category: string;
  amount: number;
}

/** 처음 쓰는 계정에 채워 주는 기본 분류. 분류 목록을 불러오지 못할 때의 대체 목록이기도 하다. */
export const DEFAULT_CATEGORIES: Record<TxType, readonly string[]> = {
  expense: ['식비', '카페·간식', '교통', '주거·통신', '쇼핑', '의료·건강', '문화·여가', '교육', '경조사', '기타'],
  income: ['급여', '부수입', '용돈', '기타'],
};

/** 텍스트 메모 한 행 (public.notes). 수입·지출 내역과는 별개다. */
export interface Note {
  id: string;
  /** 메모 본문(1~2000자, 줄바꿈 포함) */
  body: string;
  /** 등록한 곳의 GPS 위도(WGS84). 넣지 않았으면 null이고, lng와 함께 비거나 함께 채워진다. */
  lat: number | null;
  /** 등록한 곳의 GPS 경도(WGS84) */
  lng: number | null;
  /** 등록 시각(ISO 8601, DB가 저장할 때 채움). 메모를 고쳐도 바뀌지 않는다. */
  created_at: string;
}

/** 메모 등록/수정 입력값. 등록 시각과 user_id는 DB 기본값으로 채워진다. */
export type NoteInput = Pick<Note, 'body' | 'lat' | 'lng'>;
