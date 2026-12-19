// The queries the workout screens issue. Every table is owner-only under RLS
// (0017_workouts.sql), so none of these filter by user - the database already
// returns nothing but the signed-in person's own rows.

import { supabase } from '../supabase'
import type { HopRow } from './hops'
import { groupLog, type LogDay } from './log'
import type { DayRecord } from './schedule'
import { withoutEmpty, type ExerciseLog, type WorkoutSession, type WorkoutSettings } from './today'

export type SettingsInput = Omit<WorkoutSettings, 'user_id'>

export async function fetchWorkoutSettings(): Promise<WorkoutSettings | null> {
  const { data, error } = await supabase.from('workout_settings').select('*').limit(1)
  if (error) throw error
  return ((data ?? [])[0] as WorkoutSettings | undefined) ?? null
}

export async function saveWorkoutSettings(userId: string, input: SettingsInput): Promise<WorkoutSettings> {
  const { data, error } = await supabase
    .from('workout_settings')
    .upsert({ ...input, user_id: userId, updated_at: new Date().toISOString() })
    .select()
    .single()
  if (error) throw error
  return data as WorkoutSettings
}

export async function fetchClimbs(from: string, to: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('workout_climbs')
    .select('climbed_on')
    .gte('climbed_on', from)
    .lte('climbed_on', to)
  if (error) throw error
  return (data ?? []).map((row: { climbed_on: string }) => row.climbed_on)
}

export async function setClimb(userId: string, date: string, climbing: boolean): Promise<void> {
  const { error } = climbing
    ? await supabase.from('workout_climbs').upsert({ user_id: userId, climbed_on: date })
    : await supabase.from('workout_climbs').delete().eq('climbed_on', date)
  if (error) throw error
}

export interface LoggedSession {
  session: WorkoutSession
  logs: ExerciseLog[]
}

export async function fetchSession(date: string): Promise<LoggedSession | null> {
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('session_on', date).limit(1)
  if (error) throw error
  const session = (data ?? [])[0] as WorkoutSession | undefined
  if (!session) return null
  const logs = await supabase
    .from('workout_exercise_logs')
    .select('exercise_id, sets_done, load_kg, reps_in_reserve')
    .eq('session_id', session.id)
  if (logs.error) throw logs.error
  return { session, logs: (logs.data ?? []) as ExerciseLog[] }
}

/** What was logged on each day from `from` up to, not including, `before`. */
export async function fetchDayRecords(from: string, before: string): Promise<DayRecord[]> {
  if (from >= before) return []
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('session_on, status')
    .gte('session_on', from)
    .lt('session_on', before)
  if (error) throw error
  return (data ?? []).map((row: { session_on: string; status: DayRecord['status'] }) => ({
    date: row.session_on,
    status: row.status,
  }))
}

export type SessionInput = Omit<WorkoutSession, 'id'>

/**
 * Records the day's session - once per day, so a second save replaces the
 * first (a partial session finished later, a skip turned into a workout) -
 * and replaces its exercise rows with `logs`.
 */
export async function saveSession(userId: string, input: SessionInput, logs: ExerciseLog[]): Promise<WorkoutSession> {
  const { data, error } = await supabase
    .from('workout_sessions')
    .upsert({ ...withoutEmpty(input), user_id: userId }, { onConflict: 'user_id,session_on' })
    .select()
    .single()
  if (error) throw error
  const session = data as WorkoutSession

  const cleared = await supabase.from('workout_exercise_logs').delete().eq('session_id', session.id)
  if (cleared.error) throw cleared.error
  if (logs.length > 0) {
    const inserted = await supabase
      .from('workout_exercise_logs')
      .insert(logs.map((log) => ({ ...log, session_id: session.id, user_id: userId })))
    if (inserted.error) throw inserted.error
  }
  return session
}

/** The person's own demo videos, by exercise. */
export async function fetchVideoLinks(): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('workout_video_links').select('exercise_id, url')
  if (error) throw error
  return Object.fromEntries((data ?? []).map((row: { exercise_id: string; url: string }) => [row.exercise_id, row.url]))
}

export async function setVideoLink(userId: string, exerciseId: string, url: string): Promise<void> {
  const { error } = await supabase
    .from('workout_video_links')
    .upsert({ user_id: userId, exercise_id: exerciseId, url: url.trim() }, { onConflict: 'user_id,exercise_id' })
  if (error) throw error
}

export async function removeVideoLink(exerciseId: string): Promise<void> {
  const { error } = await supabase.from('workout_video_links').delete().eq('exercise_id', exerciseId)
  if (error) throw error
}

/** The time picked for `date` only (a snooze, or another time), in minutes since midnight. */
export async function fetchReminderOverride(date: string): Promise<number | null> {
  const { data, error } = await supabase.from('workout_reminder_overrides').select('remind_at').eq('local_date', date)
  if (error) throw error
  const row = (data ?? [])[0] as { remind_at: number } | undefined
  return row?.remind_at ?? null
}

/** Moves `date`'s reminder to `remindAt`. A new time can go out even if an earlier one did. */
export async function setReminderOverride(userId: string, date: string, remindAt: number): Promise<void> {
  const { error } = await supabase.from('workout_reminder_overrides').upsert({
    user_id: userId,
    local_date: date,
    remind_at: remindAt,
    sent_at: null,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** Back to the usual reminder times for `date`. */
export async function clearReminderOverride(date: string): Promise<void> {
  const { error } = await supabase.from('workout_reminder_overrides').delete().eq('local_date', date)
  if (error) throw error
}

/** Every logged day from `from` to `to` (both included), newest first, with its exercises. */
export async function fetchLog(from: string, to: string): Promise<LogDay[]> {
  const { data, error } = await supabase
    .from('workout_sessions')
    .select('*')
    .gte('session_on', from)
    .lte('session_on', to)
  if (error) throw error
  const sessions = (data ?? []) as WorkoutSession[]
  if (sessions.length === 0) return []
  const logs = await supabase
    .from('workout_exercise_logs')
    .select('session_id, exercise_id, sets_done, load_kg, reps_in_reserve')
    .in(
      'session_id',
      sessions.map((session) => session.id),
    )
  if (logs.error) throw logs.error
  return groupLog(sessions, (logs.data ?? []) as (ExerciseLog & { session_id: string })[])
}

/** A morning knee answer (0006_morning_checks.sql). */
export interface MorningRow {
  check_on: string
  pain: number
  more_swelling: boolean
}

/** The morning answers from `from` to `to`, oldest first. */
export async function fetchMornings(from: string, to: string): Promise<MorningRow[]> {
  const { data, error } = await supabase
    .from('workout_morning_checks')
    .select('check_on, pain, more_swelling')
    .gte('check_on', from)
    .lte('check_on', to)
    .order('check_on', { ascending: true })
  if (error) throw error
  return (data ?? []) as MorningRow[]
}

/** Saves today's morning answer; a second answer the same day replaces the first. */
export async function saveMorning(userId: string, date: string, pain: number, moreSwelling: boolean): Promise<MorningRow> {
  const { data, error } = await supabase
    .from('workout_morning_checks')
    .upsert({ user_id: userId, check_on: date, pain, more_swelling: moreSwelling }, { onConflict: 'user_id,check_on' })
    .select('check_on, pain, more_swelling')
    .single()
  if (error) throw error
  return data as MorningRow
}

/** The hop test results since `from`, oldest first (0007_hop_tests.sql). */
export async function fetchHops(from: string): Promise<HopRow[]> {
  const { data, error } = await supabase
    .from('workout_hop_tests')
    .select('tested_on, test, left1, left2, right1, right2')
    .gte('tested_on', from)
    .order('tested_on', { ascending: true })
  if (error) throw error
  return ((data ?? []) as HopRow[]).map((row) => ({
    ...row,
    left1: Number(row.left1),
    left2: row.left2 === null ? null : Number(row.left2),
    right1: Number(row.right1),
    right2: row.right2 === null ? null : Number(row.right2),
  }))
}

/** Saves one test's result; a second result for the same test that day replaces the first. */
export async function saveHop(userId: string, row: HopRow): Promise<HopRow> {
  const { data, error } = await supabase
    .from('workout_hop_tests')
    .upsert({ user_id: userId, ...row }, { onConflict: 'user_id,tested_on,test' })
    .select('tested_on, test, left1, left2, right1, right2')
    .single()
  if (error) throw error
  return data as HopRow
}

/** An end-of-day knee check on a ski day (0008_ski_week.sql). */
export interface SkiDayRow {
  ski_on: string
  pain: number
  new_swelling: boolean
  gave_way: boolean
  note: string | null
}

/** The ski days' checks from `from` to `to`, oldest first. */
export async function fetchSkiDays(from: string, to: string): Promise<SkiDayRow[]> {
  const { data, error } = await supabase
    .from('workout_ski_days')
    .select('ski_on, pain, new_swelling, gave_way, note')
    .gte('ski_on', from)
    .lte('ski_on', to)
    .order('ski_on', { ascending: true })
  if (error) throw error
  return (data ?? []) as SkiDayRow[]
}

/** Saves a ski day's check; a second one the same day replaces the first. */
export async function saveSkiDay(userId: string, row: SkiDayRow): Promise<SkiDayRow> {
  const { data, error } = await supabase
    .from('workout_ski_days')
    .upsert({ user_id: userId, ...row }, { onConflict: 'user_id,ski_on' })
    .select('ski_on, pain, new_swelling, gave_way, note')
    .single()
  if (error) throw error
  return data as SkiDayRow
}
