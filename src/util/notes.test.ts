import { describe, expect, it } from 'vitest';
import migrationSql from '../../supabase/migrations/20261203000100_create_notes.sql?raw';
import { dateTimeLabel } from './dates';

describe('메모', () => {
  it('등록 시각을 로컬 시간 기준 "YYYY.MM.DD (요일) HH:MM"으로 보여 준다', () => {
    const local = new Date(2026, 11, 3, 9, 5, 42); // 2026-12-03 목요일 09:05
    expect(dateTimeLabel(local.toISOString())).toBe('2026.12.03 (목) 09:05');
    expect(dateTimeLabel('not a date')).toBe('');
  });

  it('DB 본문 길이 제약이 화면의 최대 글자 수(2000)와 같다', () => {
    expect(migrationSql).toMatch(/char_length\(body\) between 1 and 2000/);
  });

  it('가족 구성원·방(place) 열 없이 본문·위치·등록 시각만 둔다', () => {
    expect(migrationSql).not.toMatch(/\bplace\b\s+text/);
    expect(migrationSql).toMatch(/created_at\s+timestamptz not null default now\(\)/);
    expect(migrationSql).toMatch(/\(lat is null\) = \(lng is null\)/);
    expect(migrationSql).toMatch(/lat between -90 and 90 and lng between -180 and 180/);
  });

  it('브라우저는 등록 시각을 직접 넣거나 고칠 수 없다', () => {
    expect(migrationSql).toMatch(/grant insert \(body, lat, lng\) on public\.notes to authenticated/);
    expect(migrationSql).toMatch(/grant update \(body, lat, lng\) on public\.notes to authenticated/);
  });
});
