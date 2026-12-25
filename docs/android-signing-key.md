# The key of the Android app

Android only installs a new version of an app over the old one when both are signed with the same key. With another key you have to remove the app first, and then all your data in the app is gone. That is why the workflow `.github/workflows/android.yml` signs the APK with one fixed key that only you have. You make it once.

## 1. Making the key

Do this on a computer that only you use, without back-ups that others can read: the key belongs to you alone.

First check that Java is there: type `keytool -help` in a terminal (Windows: PowerShell, Mac: Terminal). If you get "not found", install Temurin JDK 21 from adoptium.net and open the terminal again.

On a computer with Java (Android Studio already has it), in a folder outside the repo and outside a cloud folder (so not in OneDrive, Google Drive, Dropbox or iCloud Drive, which copy everything to a server by themselves):

```bash
keytool -genkeypair -v -keystore ascend.keystore -alias ascend -keyalg RSA -keysize 4096 -validity 10000
```

`keytool` asks for a password (twice) and a few details. At name and place you may enter something neutral; those details end up in the key and anyone with the APK can read them. Use the same for the second password (of the key itself), or write both down.

## 2. The four secrets in GitHub

Turn the file into text:

```bash
base64 -w 0 ascend.keystore > ascend.keystore.txt
```

(On a Mac: `base64 -i ascend.keystore -o ascend.keystore.txt`.)

On Windows, in PowerShell in the same folder:

```bash
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\ascend.keystore")) | Set-Content ascend.keystore.txt
```

Do not use `certutil` on Windows: it adds header and footer lines and then the build fails.

The key is not among the ordinary secrets of the repo but in an environment, so that only the step that signs from main can reach it. In GitHub go to the repo, Settings, Environments, New environment, and call it `android-release1`. At Deployment branches choose "Selected branches" and add `main`. There, under Environment secrets, make four secrets:

1. `ANDROID_KEYSTORE_BASE64`: the whole content of `ascend.keystore.txt`.
2. `ANDROID_KEYSTORE_PASSWORD`: the password of the file.
3. `ANDROID_KEY_ALIAS`: `ascend` (the name after `-alias`).
4. `ANDROID_KEY_PASSWORD`: the password of the key.

Then throw `ascend.keystore.txt` away. Tell the coordinator the secrets are in place; never paste a password or the key into a chat. Never put the key and the passwords in the repo.

The next time the workflow runs from main (on a push to main that changes something native, or by hand through Actions, Android app, Run workflow) it builds the APK without a key, then signs it in a separate step and puts it on GitHub as release `apk-<number>`. Without the four secrets it only builds a trial APK as an artefact, without a release, and says so in the run.

The version number goes up by itself: it is the native level (`android/native-level.txt`) times a fixed offset of 100000, plus the hours since the start of 2026 (`scripts/android-number.mjs`), so that Android sees every new APK as an update. It does not use the number of the run, because that starts again at 1 for a workflow with another file name.

## 3. Keeping the key

Keep `ascend.keystore` and the passwords in two safe places, for example in your password manager and on a USB stick. If you lose the key, no new APK can go over the installed app anymore: you then have to remove the app and install it again. In that case first make a back-up in the app (Instellingen, Gegevens en back-up) and restore it afterwards.

## 4. If the key has leaked

If you think someone else has the key or the passwords, they can make an APK that Android accepts as an update of your app. Then do this:

1. Remove the four secrets from the environment `android-release1`, so that nothing is signed with them anymore.
2. Make a back-up in the app (Instellingen, Gegevens en back-up) and keep it on your phone or computer.
3. Make a new key as in step 1 and set the four secrets again.
4. Let the workflow run, remove the old app, install the new APK and restore your back-up.
5. After that, never install an APK from anywhere but the releases of your own repo.
