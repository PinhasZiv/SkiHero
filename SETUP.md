# התקנה

<div dir="rtl">

## 1. הערכים ב-`src/config.ts`

שלושה ערכים ציבוריים מעצם טבעם (הם נשלחים לכל דפדפן), וכולם כבר ממולאים:

- `SUPABASE_URL` — כתובת פרויקט ה-Supabase של SkiHero.
- `SUPABASE_ANON_KEY` — המפתח ה-publishable של הפרויקט.
- `VAPID_PUBLIC_KEY` — החצי הציבורי של מפתח ההתראות. הזוג נוצר פעם אחת בתוך
  הפרויקט על ידי פונקציית `setup-keys`, והחצי הפרטי נשאר רק בטבלת
  `app_config` שבשרת. הפונקציה לא מחליפה זוג קיים, כי מפתח חדש היה מנתק כל
  מכשיר שכבר נרשם.

## צד השרת

ארבעת קובצי ה-SQL שב-`supabase/migrations` (לפי הסדר) וארבע הפונקציות שב-
`supabase/functions`: `send-reminders` (תזכורות אימון כל רבע שעה, מוגן בסוד
ה-cron שהמסד יוצר בעצמו), `snooze-reminder` (כפתור "נודניק" שבהתראה, מוגן
בחתימה שבהתראה עצמה ולכן בלי בדיקת JWT), `send-test` (התראת בדיקה למשתמש
המחובר) ו-`setup-keys`.

## 2. כניסה עם Google

1. ב-[Google Cloud Console](https://console.cloud.google.com): פרויקט חדש,
   **OAuth consent screen** (External), ואז **Credentials** ←
   **OAuth client ID** מסוג **Web application**. תחת
   **Authorized redirect URIs** מוסיפים את כתובת ה-callback של הפרויקט:

   ```
   https://qskcwqknqwswqfnbmbxf.supabase.co/auth/v1/callback
   ```

2. ב-Supabase: **Authentication** ← **Providers** ← **Google**: מדליקים,
   ומדביקים את ה-Client ID וה-Client secret (הם נשארים ב-Supabase, לא בקוד).
3. ב-Supabase: **Authentication** ← **URL Configuration**: ה-**Site URL**
   וה-**Redirect URLs** הם כתובת האתר, כולל הקו הנטוי בסוף
   (`https://<user>.github.io/<repo>/`, ולפיתוח גם `http://localhost:5173/`).
4. ב-Google: **Audience** ← **Publish app**, אחרת רק משתמשי בדיקה יוכלו
   להיכנס.

## 3. פריסה

ה-workflow ב-`.github/workflows/deploy.yml` בונה ומפרסם ל-GitHub Pages בכל
דחיפה ל-`main`, אחרי שבדיקות היחידה וה-e2e עוברות.

## 4. בדיקה בטלפון

1. פותחים את הכתובת בכרום ונכנסים עם Google.
2. תפריט הכרום ← **הוספה למסך הבית**, ופותחים מהאייקון.
3. ממלאים את טופס ההפעלה הראשונה ← **התחלת התוכנית**.
4. **הגדרות** ← **התראות במכשיר הזה** ← **הפעלת תזכורות**, ואז **שליחת התראת
   בדיקה**.

## אם משהו לא עובד

**אחרי הכניסה עם Google מגיעים לדף לבן או ל-"requested path is invalid".**
ה-Site URL וה-Redirect URLs ב-Supabase חייבים להיות זהים לכתובת האתר, כולל
הקו הנטוי בסוף.

**מסך "צריך להשלים הגדרה".** `SUPABASE_ANON_KEY` ב-`src/config.ts` עדיין
לא ממולא, או שהפריסה האחרונה לא הסתיימה.

**אין אפשרות להפעיל התראות.** בודקים שהדפדפן התיר התראות לאתר, ושהאפליקציה פתוחה מהאייקון שבמסך הבית.

</div>
