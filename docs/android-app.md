# The Android app

The same code as the web app, with notifications that also arrive when the screen is off. Why it exists and
how each function differs from the browser: `ascend-admin/docs/decisions/2026-11-01-android-app.md`.

## Install

1. Open the [releases](https://github.com/suromirp/ASCEND/releases) on your phone and tap `ascend.apk` in the latest one.
2. Allow your browser or file manager to install apps when Android asks. On a Samsung, turn off Auto Blocker first
   (Settings, Security and privacy, Auto Blocker).
3. Open the app. The welcome steps ask for notifications and the exact alarm. A step you skip with Niet nu is
   still there under Instellingen, Gegevens en back-up, Toestemmingen.

Never remove the installed app to update it: that deletes your data. A new APK installs over the old one because
both are signed with the same key (`docs/android-signing-key.md`).

## Bring your data

The app and the website each have their own storage. If you used the website before, make a backup there
(Instellingen, Gegevens en back-up) and restore it in the app; the welcome steps have a button for it. Use one of
the two after that, or you end up with two logbooks.

By default ASCEND makes a backup every Sunday evening. The app keeps the last 8 in Documenten/ASCEND on your phone.

## Updates

The app updates itself: when it opens, and when you come back to it (at most once an hour, or five
minutes after a look that failed), it checks for a newer
version. It uses that at the next start or at a quiet moment, never during a training. A new APK is
only needed when the app needs something new from your phone, and then the app says so.

That is also when GitHub makes a new release: when `android/`, `capacitor.config.ts` or a native package changed
(`scripts/android-needed.mjs`), or by hand (Actions, Android app, Run workflow). So the web part inside the APK can be
older than the site. After a first install, open the app with internet, wait a minute, close it and open it again
before you restore a backup.

## Without internet

Instellingen, De app, Zonder internet keeps the routes of the Netherlands (about 107 MB) and the map around a place on the phone
(`docs/architecture/routes-on-the-phone.md`). It is optional and starts only after a tap.

## Test build

Every Android build, also on a pull request that changes something native, makes a test APK (Actions, the run of the Android workflow, Artifacts, `ascend-proef-apk`). It is
called ASCEND proef and sits next to the real app with its own data.

## Build it yourself

Run `npm run android:sync` and open the `android/` folder in Android Studio.
