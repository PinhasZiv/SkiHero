// The Hebrew dictionary, and the shape every other dictionary must match.
//
// Wording note: this avoids gendered second-person phrasing - neutral noun
// forms ("שמירה", not "שמור") are both neutral and the accepted style for
// Hebrew interfaces.
//
// No `as const` on purpose: the Strings type is derived from this object, and
// literal types here would force the English dictionary to contain these
// exact strings. Without it, English is only required to match the shape.

import type { PhysioSummary } from '../workouts/insights'

export const he = {
  // The product name stays in Latin letters in Hebrew too.
  appName: 'SkiHero',

  nav: {
    workouts: 'אימון',
    settings: 'הגדרות',
  },

  common: {
    cancel: 'ביטול',
    save: 'שמירה',
    saving: 'שומר...',
    working: 'רגע...',
    loading: 'טוען...',
    tryAgain: 'ניסיון נוסף',
    somethingWrong: 'משהו השתבש',
    crashBody: 'אפשר לטעון את האפליקציה מחדש. שום נתון לא אבד.',
    reload: 'טעינה מחדש',
    staleBanner: 'אין חיבור. מוצגים הנתונים האחרונים שנטענו.',
    undo: 'ביטול',
    close: 'סגירה',
    delete: 'מחיקה',
    edit: 'עריכה',
  },

  signIn: {
    tagline: 'תוכנית אימונים אישית לקראת הסקי: האימון של היום, בדיקת ברך אחרי כל אימון, ותזכורות.',
    button: 'כניסה עם Google',
    opening: 'פותח את Google...',
    privacy: 'חשבון Google משמש רק כדי לזהות אותך. שום דבר אחר לא נשמר ולא נשלח.',
  },

  settings: {
    title: 'הגדרות',
    back: 'חזרה',
    groups: { training: 'האימון', general: 'כללי' } as Record<'training' | 'general', string>,
    rows: {
      program: 'התוכנית',
      reminders: 'תזכורות',
      knee: 'ברך וקפיצות',
      language: 'שפה',
      account: 'חשבון',
    } as Record<'program' | 'reminders' | 'knee' | 'language' | 'account', string>,
    programOn: 'פעילה',
    programOff: 'כבויה',
    kneeCleared: 'יש אישור לקפיצות',
    kneeNotCleared: 'בלי קפיצות',
    notSetUp: 'התוכנית עוד לא הוגדרה. אפשר להגדיר אותה במסך האימון.',
    reminderTime: 'שעת התזכורת הקבועה',
    reminderToday: 'את התזכורת של היום בלבד אפשר להזיז ממסך האימון, או בכפתור "נודניק" שבהתראה עצמה.',
    notifications: 'התראות במכשיר הזה',
    turnOn: 'הפעלת תזכורות',
    turnOff: 'כיבוי במכשיר הזה',
    sendTest: 'שליחת התראת בדיקה',
    enabled: 'התזכורות הופעלו במכשיר הזה.',
    disabled: 'התזכורות כובו במכשיר הזה.',
    blockedToast: 'הדפדפן חוסם התראות לאתר הזה. צריך לאשר אותן בהגדרות האתר ולחזור לכאן.',
    installHint:
      'ההתראות אמינות יותר כשהאפליקציה מותקנת: תפריט הדפדפן ← "הוספה למסך הבית".',
    timezone: (tz: string) => `אזור הזמן שלך: ${tz}`,
    account: 'חשבון',
    signOut: 'התנתקות',
    pushState: {
      subscribed: 'פעיל. המכשיר הזה יקבל תזכורות לאימון.',
      prompt: 'כבוי. אפשר להפעיל כדי לקבל כאן תזכורות לאימון.',
      denied:
        'חסום. הדפדפן מסרב לשלוח התראות לאתר הזה - צריך לאשר אותן בהגדרות האתר ואז לחזור.',
      unsupported: 'הדפדפן הזה לא תומך בהתראות. באנדרואיד כדאי Chrome, Edge או Firefox.',
      unconfigured: 'האפליקציה נבנתה בלי מפתח התראות, ולכן אי אפשר לשלוח אותן. ראה SETUP.md.',
    },
    language: 'שפה',
    languageBody: 'משנה את הממשק ואת נוסח ההתראות שנשלחות אליך.',
    test: {
      noServer: 'לא הצלחתי להגיע לשרת. האם הפונקציה send-test הועלתה?',
      notSignedIn: 'החיבור שלך פג. כדאי להתנתק ולהתחבר מחדש, ואז לנסות שוב.',
      notConfigured: 'ההגדרות בשרת חסרות. יש להריץ את סקריפט ההתקנה מול מסד הנתונים.',
      serverError: 'השרת החזיר שגיאה. אפשר לנסות שוב בעוד רגע.',
      noSubscription: 'המכשיר הזה עדיין לא רשום. צריך קודם להפעיל תזכורות.',
      rejected: 'שירות ההתראות דחה את הבקשה. כדאי לבדוק שהמפתחות תואמים.',
      sent: (delivered: number, total: number) =>
        `נשלחה ל-${delivered} מתוך ${total} ${total === 1 ? 'מכשיר' : 'מכשירים'}.`,
    },
  },

  workouts: {
    title: 'אימון',
    phase: (n: number) => `שלב ${n}`,
    daysToGoal: (n: number) => (n === 1 ? 'מחר תאריך היעד' : `עוד ${n} ימים לתאריך היעד`),
    kindName: { A: 'אימון כוח A', B: 'אימון כוח B', C: 'אימון כוח C', D: 'איזון וגמישות' } as Record<'A' | 'B' | 'C' | 'D', string>,
    sections: { warmUp: 'חימום', flexion: 'כיפוף הברך', main: 'האימון' } as Record<'warmUp' | 'flexion' | 'main', string>,
    restDay: 'היום יום מנוחה',
    restDayBody: 'מנוחה היא חלק מהתוכנית. הברך מתחזקת בין האימונים.',
    nextWorkout: (kind: string, when: string) => `האימון הבא: ${kind}, ${when}`,
    before: (date: string) => `התוכנית מתחילה ב-${date}`,
    after: 'הגיע זמן הסקי. בהצלחה!',
    climbedToday: 'יש לי טיפוס היום',
    climbingNote: 'ביום טיפוס, בבוקר או בערב, האימון הוא איזון וגמישות בלי כוח. אפשר לעשות אותו לפני הטיפוס או אחריו.',
    climbAfterLogged: 'האימון של היום כבר נרשם, אז הטיפוס משנה רק את שאר השבוע.',
    awayFromGym: 'אני לא בחדר כושר היום',
    awayFromGymNote: 'תרגילים שצריכים ציוד של חדר כושר מוחלפים בחלופה שאפשר לעשות בבית.',
    atHomeTag: 'חלופה לבית',
    details: 'פרטים',
    detailsAria: (name: string) => `פרטים על ${name}`,
    tickAria: (name: string, dose: string) => `${name}, ${dose}`,
    progress: (done: number, total: number) => `${done} מתוך ${total} תרגילים`,
    finish: 'סיום ובדיקת ברך',
    skip: 'דילוג על האימון היום',
    tickFirst: 'צריך לסמן לפחות תרגיל אחד לפני הסיום.',
    status: { done: 'האימון של היום נרשם. כל הכבוד!', partial: 'נרשם אימון חלקי להיום.', skipped: 'נרשם דילוג על האימון היום.' } as Record<'done' | 'partial' | 'skipped', string>,
    saved: 'האימון נרשם',
    skippedToast: 'הדילוג נרשם',
    views: { today: 'היום', date: 'לפי תאריך', log: 'יומן', program: 'כל התוכנית' } as Record<'today' | 'date' | 'log' | 'program', string>,
    viewsLabel: 'מה להציג',
    dayView: {
      pick: 'תאריך',
      phaseEstimated: (n: number) => `שלב ${n}, לפי לוח הזמנים של התוכנית`,
      laterWeek: 'זה התכנון לפי מה שידוע היום. טיפוס או אימון שיפוספס עד אז יכולים לשנות אותו.',
      restDay: 'יום מנוחה',
      climbing: 'יום טיפוס, ולכן אימון איזון וגמישות.',
      notLogged: 'לא נרשם אימון ביום הזה.',
      logged: { done: 'נרשם אימון מלא ביום הזה.', partial: 'נרשם אימון חלקי ביום הזה.', skipped: 'נרשם דילוג ביום הזה.' } as Record<'done' | 'partial' | 'skipped', string>,
      before: (date: string) => `התוכנית מתחילה רק ב-${date}.`,
      after: 'התאריך הזה הוא בתאריך היעד או אחריו, והתוכנית כבר מסתיימת.',
    },
    overview: {
      everySession: 'בכל אימון, לפני התרגילים של היום',
      current: 'השלב הנוכחי',
      dates: (from: string, to: string) => `לפי לוח הזמנים: ${from} עד ${to}`,
      calendarNote: 'המעבר לשלב הבא תלוי בהתקדמות שלך ובבדיקה של הברך, אז התאריכים הם לפי התכנון.',
      week: (strength: number, balance: number) =>
        balance > 0 ? `${strength} אימוני כוח ו-${balance} אימוני איזון בשבוע` : `${strength} אימוני כוח קלים בשבוע, בלי קפיצות`,
      typicalWeek: 'שבוע רגיל',
      rest: 'מנוחה',
      jumpsNote: 'עד שיש אישור לקפיצות, מופיעים כאן תרגילים בלי קפיצות.',
    },
    setup: {
      title: 'מתחילים להתאמן לסקי',
      lede: 'כמה פרטים, ואפשר להתחיל: מתי התוכנית מתחילה, תאריך היעד, ובאילו ימים אפשר להתאמן.',
      paused: 'התוכנית כבויה כרגע. שמירה מפעילה אותה מחדש.',
      start: 'התחלת התוכנית',
    },
    loadFailed: 'לא הצלחתי לטעון את תוכנית האימון.',
    stopTitle: 'הברך שלחה סימן אזהרה',
    stopBody: 'כאב מעל 3, נפיחות חדשה או ברך שבורחת הם סיבה לעצור. כדאי לא להמשיך להתאמן ולפנות לפיזיותרפיסט לפני האימון הבא.',
    checkIn: {
      title: 'איך הברך אחרי האימון?',
      pain: 'כאב בברך (0 עד 10)',
      painValue: (n: number) => `כאב: ${n}`,
      swelling: 'נפיחות חדשה',
      gaveWay: 'הברך ברחה או התחלפה',
      note: 'הערה (לא חובה)',
      save: 'שמירה',
    },
    exercise: {
      dose: 'מינון',
      how: 'איך עושים',
      cues: 'לשים לב',
      limit: 'הגבלה לברך',
      perSide: 'כל רגל בתורה, מתחילים בשמאל.',
      drawing: (name: string) => `איור מונפש של ${name}`,
      drawingWithLimit: (name: string, degrees: number) => `איור מונפש של ${name}. הברך מתכופפת עד ${degrees} מעלות לכל היותר`,
      limitMark: 'הקו המקווקו מסמן כמה הברך יכולה להתכופף לכל היותר.',
      pauseDrawing: 'עצירת האיור',
      playDrawing: 'הפעלת האיור',
      video: 'סרטון',
      watch: 'לצפייה בסרטון שלך',
      watchDemo: 'לצפייה בסרטון הדגמה',
      demoNote: 'סרטון הדגמה ציבורי מיוטיוב. אם הפיזיותרפיסט שלח לך סרטון, אפשר להוסיף אותו והוא יוצג במקום.',
      addOwn: 'הוספת סרטון משלך',
      noVideo: 'אין עדיין סרטון לתרגיל הזה. אפשר להדביק כאן קישור לסרטון שקיבלת.',
      atHome: 'בלי חדר כושר',
      atGym: 'בחדר כושר',
      instead: (name: string) => `במקום: ${name}`,
      videoLink: 'קישור לסרטון',
      saveLink: 'שמירת הקישור',
      changeLink: 'שינוי הקישור',
      removeLink: 'הסרת הקישור',
      badLink: 'הקישור צריך להתחיל ב-https://',
      linkSaved: 'הקישור נשמר',
      timerTitle: 'טיימר',
      setOf: (set: number, sets: number) => `סט ${set} מתוך ${sets}`,
      startHold: (seconds: number) => `התחלת החזקה של ${seconds} שניות`,
      startRest: 'התחלת מנוחה',
      holding: 'מחזיקים',
      resting: 'מנוחה',
      stop: 'עצירה',
      allSets: 'כל הסטים נגמרו. כל הכבוד!',
      restart: 'מההתחלה',
      timeLeft: (seconds: number) => `נשארו ${seconds} שניות`,
      weightTitle: 'משקל',
      weightLabel: 'משקל בק״ג',
      rirLabel: 'כמה חזרות טובות עוד יכולת לעשות בסט האחרון?',
      rirNone: 'לא נבחר',
      lastTime: (load: number, date: string) => `בפעם הקודמת: ${load} ק״ג (${date})`,
      suggest: (load: number, more: boolean) =>
        more ? `הצעה להיום: ${load} ק״ג, כי בפעם הקודמת נשארו לפחות 2 חזרות.` : `הצעה להיום: שוב ${load} ק״ג.`,
      saveWeight: 'שמירת המשקל',
      weightSaved: 'המשקל נשמר. הוא יירשם עם האימון כשמסיימים.',
      badWeight: 'המשקל צריך להיות מספר בין 0 ל-500.',
      close: 'סגירה',
    },
    log: {
      empty: 'עוד לא נרשם אף אימון. אחרי אימון ובדיקת ברך, היום יופיע כאן.',
      totals: (done: number, partial: number, skipped: number) => `${done} מלאים · ${partial} חלקיים · ${skipped} דילוגים`,
      range: 'החודשיים האחרונים',
      pain: (n: number) => `כאב ${n}`,
      knee: 'בדיקת ברך',
      kneeLine: (pain: number, swelling: boolean, gaveWay: boolean) =>
        `כאב ${pain} מתוך 10 · ${swelling ? 'נפיחות חדשה' : 'בלי נפיחות חדשה'} · ${gaveWay ? 'הברך ברחה' : 'הברך יציבה'}`,
      warning: 'סימן אזהרה',
      note: (text: string) => `הערה: ${text}`,
      exercises: (n: number) => `תרגילים שנעשו (${n})`,
      sets: (n: number) => (n === 1 ? '' : `${n} סטים`),
      load: (kg: number) => `${kg} ק״ג`,
      noExercises: 'לא סומנו תרגילים.',
      skippedDay: 'דילוג, בלי בדיקת ברך.',
      loadFailed: 'לא הצלחתי לטעון את היומן.',
      trendTitle: 'כאב בברך באימונים',
      trendAria: (count: number, warnings: number) =>
        `גרף כאב הברך של ${count} בדיקות ברך מהחודשיים האחרונים${warnings > 0 ? `, ${warnings} מהן עם סימן אזהרה` : ''}`,
      trendLegend: 'כל עמודה היא בדיקת ברך אחת, מ-0 עד 10. עמודה כתומה היא יום עם סימן אזהרה. הקו המקווקו הוא כאב 3.',
      trendEmpty: 'הגרף יופיע אחרי שתי בדיקות ברך לפחות.',
      readyTitle: 'נראה שהשלב הנוכחי עובר טוב',
      readyBody: (sessions: number) =>
        `${sessions} אימונים בשבועיים האחרונים, כאב של 2 לכל היותר ובלי סימני אזהרה. אפשר לעבור על רשימת הבדיקות של המעבר לשלב הבא בלשונית התוכנית. ההחלטה שלך ושל הפיזיותרפיסט.`,
      notYetTitle: 'לקראת השלב הבא',
      notYetBody: (sessions: number, need: number, daysInPhase: number, needDays: number) =>
        `${sessions} מתוך ${need} אימונים בשבועיים האחרונים · יום ${daysInPhase} בשלב (לפחות ${needDays}). צריך גם כאב של 2 לכל היותר ובלי סימני אזהרה.`,
      share: 'שיתוף סיכום לפיזיותרפיסט',
      copied: 'הסיכום הועתק. אפשר להדביק אותו בהודעה לפיזיותרפיסט.',
      shareFailed: 'לא הצלחתי להעתיק את הסיכום.',
      summaryTitle: 'סיכום אימוני שיקום הברך',
      summaryText: (s: PhysioSummary, date: (iso: string) => string) =>
        [
          `סיכום אימוני שיקום הברך, ${date(s.from)} עד ${date(s.to)} (שלב ${s.phase})`,
          `אימונים: ${s.done} מלאים, ${s.partial} חלקיים, ${s.skipped} דילוגים`,
          s.checks > 0
            ? `כאב אחרי אימון: ממוצע ${s.avgPain} מתוך 10, הכי גבוה ${s.maxPain} (${s.checks} בדיקות)`
            : 'לא נרשמו בדיקות ברך',
          `נפיחות חדשה: ${s.swellingDays} ימים · בריחה של הברך: ${s.gaveWayDays} ימים`,
          s.warningDays.length > 0 ? `ימים עם סימן אזהרה: ${s.warningDays.map(date).join(', ')}` : 'בלי ימים עם סימן אזהרה',
          ...(s.loads.length > 0 ? ['משקלים אחרונים:', ...s.loads.map((l) => `- ${l.name}: ${l.load} ק״ג (${date(l.date)})`)] : []),
          ...(s.notes.length > 0 ? ['הערות:', ...s.notes.map((n) => `- ${date(n.date)}: ${n.text}`)] : []),
        ].join('\n'),
    },
    closed: {
      reopen: 'פתיחה מחדש לעריכה',
      keep: 'סגירה בלי שינוי',
    },
    reminder: {
      today: (times: string) => `תזכורות היום: ${times}`,
      moved: (time: string, evening: boolean) =>
        evening ? `התזכורת של היום הועברה ל-${time}, ועוד אחת ב-20:00 אם האימון לא יסומן.` : `התזכורת של היום הועברה ל-${time}.`,
      change: 'שינוי להיום',
      title: 'שינוי התזכורת להיום',
      body: 'השינוי רק להיום ומחליף את התזכורות של היום. אם האימון לא יסומן, תגיע עוד תזכורת ב-20:00 כשיש לפחות שעתיים עד אז. מחר הכול חוזר לשעות הרגילות.',
      later: (minutes: number, time: string) =>
        `${minutes === 30 ? 'בעוד חצי שעה' : minutes === 60 ? 'בעוד שעה' : minutes === 120 ? 'בעוד שעתיים' : `בעוד ${minutes} דקות`} (${time})`,
      other: 'שעה אחרת היום',
      save: 'שמירת השעה',
      reset: 'חזרה לשעות הרגילות',
      saved: (time: string) => `התזכורת תגיע ב-${time}`,
      resetDone: 'התזכורות של היום חזרו לשעות הרגילות',
      past: 'השעה הזאת כבר עברה. צריך לבחור שעה מאוחרת יותר היום.',
      noTime: 'צריך לבחור שעה.',
      tooLate: 'כבר מאוחר מדי להזיז את התזכורת היום.',
    },
    settings: {
      intro: 'תוכנית הכנה לסקי: חמישה אימונים קצרים בשבוע עד תאריך היעד. רק לך יש גישה לנתונים.',
      enabled: 'התוכנית פעילה (מסך האימון והתזכורות)',
      start: 'תחילת התוכנית',
      goal: 'תאריך יעד לסיום',
      days: 'ימים שאפשר להתאמן בהם',
      jumps: 'הרופא או הפיזיותרפיסט אישרו קפיצות',
      jumpsHint: 'עד שיש אישור, בשלבים 3 ו-4 מופיעים תרגילים בלי קפיצות.',
      reminder: 'שעת תזכורת לאימון',
      reminderHint: 'בימי אימון תגיע התראה ב-9:15 וגם בשעה הזאת, ועוד אחת ב-20:00 אם האימון עוד לא סומן. אם השעה קרובה ל-9:15, תגיע רק ההתראה בשעה שבחרת. ההתראות של האפליקציה צריכות להיות מופעלות במסך ההתראות.',
      noReminder: 'בימי אימון תגיע התראה ב-9:15, ועוד אחת ב-20:00 אם האימון עוד לא סומן. אפשר להוסיף שעה משלך.',
      save: 'שמירה',
      saved: 'ההגדרות נשמרו',
      problems: {
        goalMissing: 'צריך לבחור תאריך יעד.',
        goalBeforeStart: 'תאריך היעד צריך להיות אחרי תחילת התוכנית.',
        noDays: 'צריך לבחור לפחות יום אימון אחד.',
      } as Record<'goalMissing' | 'goalBeforeStart' | 'noDays', string>,
    },
  },

  setup: {
    title: 'צריך להשלים הגדרה',
    lede: 'לבנייה הזאת אין עדיין כתובת Supabase ומפתח, ולכן אי אפשר להתחבר.',
    body: 'צריך למלא את הערכים בקובץ src/config.ts. כל השלבים מפורטים ב-SETUP.md.',
  },
}

/**
 * The shape every language has to provide. Derived from the Hebrew dictionary
 * rather than written out by hand, so adding a string to one language makes
 * the other fail to compile until it is translated.
 */
export type Strings = typeof he
