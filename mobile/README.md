# ConVo Neighborhood phone app (Android + iPhone)

The CVN portal as a real phone app, built with **Expo** (React Native). It shows the live portal,
so everything built on the portal (workstations, messages, video calls, 📎 Present, the Library…)
appears in the app automatically. No app update is needed for portal changes.

- Android package / iPhone bundle ID: `com.convoneighborhood.portal`
- App link scheme: `cvnapp://` (used to finish Google sign-in inside the app)
- Camera + microphone for video calls; photos for Present and chat files.

## One-time setup (no coding needed)

1. **Expo account (free):** sign up at https://expo.dev/signup.
2. **Create the project:** on expo.dev → Projects → Create a project named `cvn-portal`.
   Copy its **Project ID** and give it to Claude (it goes in `app.json` → `extra.eas.projectId`).
3. **Connect GitHub:** in the project → Settings → GitHub → connect the
   `ConVoneighborhood/ConVo-Neighborhood` repo and set **Base directory** to `mobile`.
4. **Build:** in the project → Builds → New build → choose **Android · preview**.
   In about 15 minutes you get a link to install the test app (APK) on any Android phone.
5. **Store accounts (when ready to publish):**
   Google Play Console ($25 once) and Apple Developer ($99/year).
   Then build with the **production** profile and use **Submit** to send it to the stores.

## For developers

```bash
cd mobile
npm install
npx expo start          # try it in the Expo Go app
npx eas build -p android --profile preview
npx eas build -p ios --profile production
npx eas submit -p android
```
