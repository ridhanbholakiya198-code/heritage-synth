"""Adds the permissions Heritage Synth needs to the generated Android manifest."""
import sys

path = "android/app/src/main/AndroidManifest.xml"
text = open(path).read()
wanted = [
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
]
missing = [w for w in wanted if w.split('"')[1] not in text]
if missing:
    block = "\n    ".join(missing) + "\n    "
    if "<application" not in text:
        sys.exit("AndroidManifest.xml has no <application> tag")
    text = text.replace("<application", block + "<application", 1)
    open(path, "w").write(text)
print("manifest permissions ok:", ", ".join(w.split('"')[1] for w in wanted))
